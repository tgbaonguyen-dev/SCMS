using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Exceptions;

namespace SCMS.Business.Common.AI;

/// <summary>
/// Calls Google Gemini Interactions API (gemini-3.5-flash-lite) with File Search grounding
/// over the center's official sports coaching PDF manuals.
/// Includes single-key concurrency pacing and 1x automatic retry on HTTP 429 / 503.
/// </summary>
public class GeminiAiClient : IAiClient
{
    private const string _interactionsEndpoint = "https://generativelanguage.googleapis.com/v1beta/interactions";
    private const string _apiRevision = "2026-05-20";

    private static readonly JsonSerializerOptions _jsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly GeminiOptions _options;
    private readonly ILogger<GeminiAiClient> _logger;
    private readonly HttpClient _httpClient;

    // Ensures only 1 Gemini call runs at a time on the shared API key (prevents burst 429 errors).
    private readonly SemaphoreSlim _callLock = new(1, 1);
    private DateTime _lastCallUtc = DateTime.MinValue;

    public GeminiAiClient(
        GeminiOptions options,
        ILogger<GeminiAiClient> logger,
        HttpClient? httpClient = null)
    {
        _options = options;
        _logger = logger;
        _httpClient = httpClient ?? new HttpClient();

        int timeoutSeconds = _options.TimeoutSeconds > 0 ? _options.TimeoutSeconds : 60;
        _httpClient.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
    }

    public async Task<IReadOnlyList<AiExerciseSuggestion>> GenerateExercisesAsync(
        AiExerciseRequest request,
        CancellationToken ct = default)
    {
        // Step 1: Map Vietnamese sport name -> metadata code + English label for accurate PDF search.
        var (sportCode, englishSportName) = SportManualMapper.Resolve(request.SportName);
        string metadataFilter = SportManualMapper.BuildMetadataFilter(sportCode);

        // Step 2: Build the system instruction and anonymized user prompt.
        string systemInstruction = BuildSystemInstruction();
        string userPrompt = BuildUserPrompt(request, englishSportName);

        // Step 3: Build the Interactions API JSON request body.
        Dictionary<string, object> payload = BuildRequestPayload(
            systemInstruction,
            userPrompt,
            metadataFilter);

        string jsonBody = JsonSerializer.Serialize(payload);

        // Step 4: Send POST request with pacing lock + 1 automatic retry if Google returns HTTP 429.
        string responseText = await SendWithPacingAndRetryAsync(jsonBody, sportCode, metadataFilter, ct);

        // Step 5: Read text from the model_output step and parse the JSON exercises array.
        return ParseExercisesFromResponse(responseText);
    }

    private async Task<string> SendWithPacingAndRetryAsync(
        string jsonBody,
        string sportCode,
        string metadataFilter,
        CancellationToken ct)
    {
        await _callLock.WaitAsync(ct);
        try
        {
            // Keep a minimum gap between consecutive calls to avoid tripping Google's burst RPM limit.
            if (_options.MinDelayBetweenCallsSeconds > 0 && _lastCallUtc != DateTime.MinValue)
            {
                TimeSpan elapsed = DateTime.UtcNow - _lastCallUtc;
                TimeSpan minGap = TimeSpan.FromSeconds(_options.MinDelayBetweenCallsSeconds);
                if (elapsed < minGap)
                {
                    await Task.Delay(minGap - elapsed, ct);
                }
            }

            // Try up to 2 times (initial attempt + 1 gentle retry on HTTP 429).
            for (int attempt = 1; attempt <= 2; attempt++)
            {
                using var httpRequest = new HttpRequestMessage(HttpMethod.Post, _interactionsEndpoint);
                httpRequest.Headers.Add("x-goog-api-key", _options.ApiKey);
                httpRequest.Headers.Add("Api-Revision", _apiRevision);
                httpRequest.Content = new StringContent(jsonBody, Encoding.UTF8, "application/json");

                _logger.LogInformation(
                    "Calling Gemini API ({Model}) attempt {Attempt} for sport {SportCode} with filter: {Filter}",
                    _options.Model,
                    attempt,
                    sportCode,
                    metadataFilter);

                _lastCallUtc = DateTime.UtcNow;
                HttpResponseMessage response;
                try
                {
                    response = await _httpClient.SendAsync(httpRequest, ct);
                }
                catch (TaskCanceledException) when (!ct.IsCancellationRequested)
                {
                    _logger.LogWarning("Gemini API timed out on attempt {Attempt} after {TimeoutSeconds}s.", attempt, _options.TimeoutSeconds);
                    throw new ServiceUnavailableException(
                        "Dịch vụ AI phản hồi quá thời gian quy định. Lượt này không bị trừ vào hạn mức ngày, vui lòng thử lại sau.");
                }

                using (response)
                {
                    string responseText = await response.Content.ReadAsStringAsync(ct);

                    if (response.IsSuccessStatusCode)
                    {
                        return responseText;
                    }

                    string truncatedBody = responseText.Length > 500 ? responseText[..500] : responseText;
                    bool isRateLimited = response.StatusCode == HttpStatusCode.TooManyRequests;
                    bool isUnavailable = response.StatusCode == HttpStatusCode.ServiceUnavailable;
                    if (isRateLimited || isUnavailable)
                    {
                        if (attempt == 1)
                        {
                            // Wait for Retry-After (or the configured spacing, 5s by default) and retry once.
                            int retryDelaySec = ResolveRetryDelaySeconds(response);
                            _logger.LogWarning(
                                "Gemini API returned HTTP {StatusCode}. Waiting {Delay}s before 1 retry. Body: {Body}",
                                (int)response.StatusCode,
                                retryDelaySec,
                                truncatedBody);
                            if (retryDelaySec > 0)
                            {
                                await Task.Delay(TimeSpan.FromSeconds(retryDelaySec), ct);
                            }
                            continue;
                        }

                        _logger.LogWarning(
                            "Gemini API returned HTTP {StatusCode} again after retry. Body: {Body}",
                            (int)response.StatusCode,
                            truncatedBody);
                        if (isRateLimited)
                        {
                            throw new RateLimitException(
                                "Dịch vụ AI Google đang chạm giới hạn tạm thời (429). Lượt này không bị trừ hạn mức, vui lòng thử lại sau 1 phút.");
                        }

                        throw new ServiceUnavailableException(
                            "Dịch vụ AI đang quá tải, vui lòng thử lại sau ít phút. Lượt này không bị trừ vào hạn mức ngày.");
                    }

                    _logger.LogWarning(
                        "Gemini API returned HTTP {StatusCode}: {Body}",
                        (int)response.StatusCode,
                        truncatedBody);
                    throw new ServiceUnavailableException(
                        "Không thể kết nối dịch vụ AI lúc này. Lượt này không bị trừ vào hạn mức ngày, vui lòng thử lại sau.");
                }
            }

            throw new RateLimitException("Dịch vụ AI đang bận, vui lòng thử lại sau ít phút.");
        }
        finally
        {
            _callLock.Release();
        }
    }

    private int ResolveRetryDelaySeconds(HttpResponseMessage response)
    {
        if (response.Headers.RetryAfter?.Delta is TimeSpan delta)
        {
            int sec = (int)Math.Ceiling(delta.TotalSeconds);
            return Math.Clamp(sec, 1, 10);
        }

        // Fall back to configured spacing (0 in fast unit tests, 5s in normal runtime).
        return _options.MinDelayBetweenCallsSeconds > 0 ? Math.Min(_options.MinDelayBetweenCallsSeconds, 10) : 0;
    }

    private Dictionary<string, object> BuildRequestPayload(
        string systemInstruction,
        string userPrompt,
        string metadataFilter)
    {
        string thinkingLevel = string.IsNullOrWhiteSpace(_options.ThinkingLevel) ? "minimal" : _options.ThinkingLevel.Trim();
        int maxOutputTokens = _options.MaxOutputTokens > 0 ? _options.MaxOutputTokens : 2048;

        var payload = new Dictionary<string, object>
        {
            ["model"] = string.IsNullOrWhiteSpace(_options.Model) ? "gemini-3.5-flash-lite" : _options.Model.Trim(),
            ["system_instruction"] = systemInstruction,
            ["input"] = userPrompt,
            ["store"] = false,
            ["generation_config"] = new Dictionary<string, object>
            {
                ["thinking_level"] = thinkingLevel,
                ["max_output_tokens"] = maxOutputTokens
            },
            ["response_format"] = BuildResponseFormatSchema()
        };

        // Only attach File Search tool when a FileSearchStoreName is configured.
        if (!string.IsNullOrWhiteSpace(_options.FileSearchStoreName))
        {
            payload["tools"] = new object[]
            {
                new Dictionary<string, object>
                {
                    ["type"] = "file_search",
                    ["file_search_store_names"] = new[] { _options.FileSearchStoreName.Trim() },
                    ["metadata_filter"] = metadataFilter
                }
            };
        }

        return payload;
    }

    private static string BuildSystemInstruction()
    {
        return string.Join("\n",
        [
            "You are a sports training assistant helping certified coaches design safe, structured workout plans.",
            "All reference coaching manuals in the file_search store are written in English.",
            "IMPORTANT LANGUAGE RULE: Always formulate your file_search queries in English using standard sports terminology, then synthesize and write the final JSON output strictly in natural Vietnamese (you may keep original English technical terms in parentheses for clarity).",
            "SAFETY & GROUNDING RULES:",
            "1. Ground exercises in the attached official coaching manuals and general U.S. HHS physical activity guidelines.",
            "2. Structure the session logically: warm-up (khởi động), main technical drills (kỹ thuật trọng tâm), conditioning/accessory (bổ trợ), and cool-down (giãn cơ).",
            "3. Match intensity strictly to the target level (BASIC, INTERMEDIATE, ADVANCED), age group, and time of day (morning needs gradual joint activation; evening needs calmer cool-down).",
            "4. For every exercise, fill sourceReference with the exact manual name and section, targetAudience with who it fits, and suitabilityReason explaining why the load/drill fits this audience.",
            "5. Avoid repeating exercises listed under 'Recently suggested exercises' so each plan stays fresh and varied.",
            "6. Return the exact requested number of practical exercises (default 5; follow any explicit count in the coach note) in the required JSON schema."
        ]);
    }

    /// <summary>
    /// Builds the anonymized user prompt. Never contains names, phone, email, health declaration or vitals (FR-5.7).
    /// </summary>
    public static string BuildUserPrompt(AiExerciseRequest request, string englishSportName)
    {
        var lines = new List<string>
        {
            $"Sport: {englishSportName} ({request.SportName})",
            $"Target level: {request.Level}",
            $"Age group (anonymized): {request.AgeGroup}",
            $"Session time slot: {request.TimeSlot}",
            $"Session focus: {request.SessionFocus}",
            $"Requested exercise count: {request.ExerciseCount}"
        };

        if (request.RecentExerciseNames.Count > 0)
        {
            lines.Add("Recently suggested exercises for this class (do NOT repeat these exact drills): " +
                string.Join(", ", request.RecentExerciseNames.Take(15)));
        }

        if (!string.IsNullOrWhiteSpace(request.LearningOutcomes))
        {
            lines.Add($"Course learning outcomes: {request.LearningOutcomes.Trim()}");
        }

        if (!string.IsNullOrWhiteSpace(request.CourseSyllabus))
        {
            lines.Add($"Course syllabus: {request.CourseSyllabus.Trim()}");
        }

        if (!string.IsNullOrWhiteSpace(request.TrainingGoal))
        {
            lines.Add($"Member training goal (anonymized): {request.TrainingGoal.Trim()}");
        }

        // UC49 rule: recent training history of the member (MEMBER scope).
        if (request.RecentSessions.Count > 0)
        {
            lines.Add("Recent training history of this member in the class (oldest first):");
            foreach (AiSessionHistoryItem item in request.RecentSessions)
            {
                lines.Add(FormatHistoryLine(item));
            }
        }

        // UC49 rule: aggregate of the last held sessions (CLASS scope).
        if (request.ClassSummary != null && request.ClassSummary.SessionsConsidered > 0)
        {
            lines.Add(FormatClassSummaryLine(request.ClassSummary));
        }

        // UC50 rule: latest body measurement, only present when the member gave aiConsent.
        if (request.LatestBodyMetrics != null)
        {
            string? bodyLine = FormatBodyMetricsLine(request.LatestBodyMetrics);
            if (bodyLine != null)
            {
                lines.Add(bodyLine);
            }
        }

        if (!string.IsNullOrWhiteSpace(request.ExtraPrompt))
        {
            lines.Add($"Coach additional note: {request.ExtraPrompt.Trim()}");
        }

        lines.Add("Search the official coaching manuals in English and return a safe Vietnamese workout suggestion list.");
        return string.Join("\n", lines);
    }

    private static string FormatHistoryLine(AiSessionHistoryItem item)
    {
        string attendance = string.IsNullOrWhiteSpace(item.AttendanceStatus) ? "not recorded" : item.AttendanceStatus;
        string completion = item.CompletionLevel.HasValue
            ? item.CompletionLevel.Value.ToString(CultureInfo.InvariantCulture) + "/5"
            : "not recorded";

        string line = $"- Session {item.SeqNo}: attendance {attendance}, completion level {completion}";
        if (!string.IsNullOrWhiteSpace(item.Note))
        {
            line += $", coach note: {item.Note}";
        }

        return line;
    }

    private static string FormatClassSummaryLine(AiClassTrainingSummary summary)
    {
        string rate = summary.AttendanceRatePercent.HasValue
            ? summary.AttendanceRatePercent.Value.ToString(CultureInfo.InvariantCulture) + "%"
            : "not recorded";
        string average = summary.AverageCompletionLevel.HasValue
            ? summary.AverageCompletionLevel.Value.ToString(CultureInfo.InvariantCulture) + "/5"
            : "not recorded";

        return $"Class summary of the last {summary.SessionsConsidered} sessions: attendance rate {rate}, average completion level {average}";
    }

    private static string? FormatBodyMetricsLine(AiBodyMetrics metrics)
    {
        var parts = new List<string>();
        AddMetric(parts, "weight", metrics.WeightKg, "kg");
        AddMetric(parts, "height", metrics.HeightCm, "cm");
        AddMetric(parts, "BMI", metrics.Bmi, string.Empty);
        AddMetric(parts, "body fat", metrics.BodyFatPct, "%");
        AddMetric(parts, "skeletal muscle", metrics.SkeletalMuscleKg, "kg");
        AddMetric(parts, "waist", metrics.WaistCm, "cm");

        if (parts.Count == 0)
        {
            return null;
        }

        return "Latest body measurement: " + string.Join(", ", parts);
    }

    private static void AddMetric(List<string> parts, string name, decimal? value, string unit)
    {
        if (!value.HasValue)
        {
            return;
        }

        string text = value.Value.ToString(CultureInfo.InvariantCulture);
        parts.Add(string.IsNullOrEmpty(unit) ? $"{name} {text}" : $"{name} {text} {unit}");
    }

    private static object BuildResponseFormatSchema()
    {
        return new
        {
            type = "text",
            mime_type = "application/json",
            schema = new
            {
                type = "object",
                properties = new
                {
                    exercises = new
                    {
                        type = "array",
                        items = new
                        {
                            type = "object",
                            properties = new
                            {
                                name = new { type = "string", description = "Tên bài tập bằng tiếng Việt (tối đa 150 ký tự)." },
                                setsReps = new { type = "string", description = "Số hiệp, số lần hoặc thời lượng (ví dụ: 4 hiệp x 10 lần hoặc 10 phút)." },
                                difficulty = new { type = "string", description = "Mức độ: Dễ, Trung bình hoặc Khó." },
                                notes = new { type = "string", description = "Hướng dẫn kỹ thuật ngắn gọn và lưu ý an toàn." },
                                sourceReference = new { type = "string", description = "Tên giáo trình và mục tham khảo (ví dụ: FIVB Coaches Manual Level I - Passing Drills)." },
                                targetAudience = new { type = "string", description = "Đối tượng phù hợp (ví dụ: Cơ bản · Trung niên 36-55t · Ca tối)." },
                                suitabilityReason = new { type = "string", description = "Giải thích ngắn vì sao bài tập và cường độ phù hợp với trình độ, độ tuổi và khung giờ này." }
                            },
                            required = new[] { "name", "setsReps", "difficulty", "notes", "sourceReference", "targetAudience", "suitabilityReason" }
                        }
                    }
                },
                required = new[] { "exercises" }
            }
        };
    }

    /// <summary>
    /// Extracts the JSON exercise list from the Gemini Interactions API response ("steps" format).
    /// </summary>
    public static IReadOnlyList<AiExerciseSuggestion> ParseExercisesFromResponse(string responseJson)
    {
        using JsonDocument doc = JsonDocument.Parse(responseJson);
        JsonElement root = doc.RootElement;

        string? outputText = ExtractModelOutputText(root);
        if (string.IsNullOrWhiteSpace(outputText))
        {
            throw new InvalidOperationException("Gemini API không trả về nội dung văn bản.");
        }

        GeminiExercisesEnvelope? envelope = JsonSerializer.Deserialize<GeminiExercisesEnvelope>(outputText, _jsonOptions);
        if (envelope?.Exercises == null || envelope.Exercises.Count == 0)
        {
            throw new InvalidOperationException("Kết quả AI không chứa danh sách bài tập hợp lệ.");
        }

        return envelope.Exercises;
    }

    private static string? ExtractModelOutputText(JsonElement root)
    {
        if (!root.TryGetProperty("steps", out JsonElement steps) || steps.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        // Walk steps from the end to find the final model_output step.
        var parts = new List<string>();
        foreach (JsonElement step in steps.EnumerateArray())
        {
            if (!step.TryGetProperty("type", out JsonElement typeEl)
                || typeEl.GetString() != "model_output")
            {
                continue;
            }

            if (!step.TryGetProperty("content", out JsonElement content)
                || content.ValueKind != JsonValueKind.Array)
            {
                continue;
            }

            parts.Clear();
            foreach (JsonElement block in content.EnumerateArray())
            {
                if (block.TryGetProperty("type", out JsonElement blockType)
                    && blockType.GetString() == "text"
                    && block.TryGetProperty("text", out JsonElement textEl))
                {
                    string? chunk = textEl.GetString();
                    if (!string.IsNullOrEmpty(chunk))
                    {
                        parts.Add(chunk);
                    }
                }
            }
        }

        return parts.Count > 0 ? string.Concat(parts) : null;
    }

    private sealed class GeminiExercisesEnvelope
    {
        public List<AiExerciseSuggestion> Exercises { get; set; } = [];
    }
}

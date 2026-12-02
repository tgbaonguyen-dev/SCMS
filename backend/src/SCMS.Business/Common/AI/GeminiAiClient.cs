using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace SCMS.Business.Common.AI;

/// <summary>
/// Calls Google Gemini Interactions API (gemini-4-hydrogen) with File Search grounding
/// over the center's official sports coaching PDF manuals.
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

        // Step 4: Send POST request to Gemini Interactions API.
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, _interactionsEndpoint);
        httpRequest.Headers.Add("x-goog-api-key", _options.ApiKey);
        httpRequest.Headers.Add("Api-Revision", _apiRevision);
        httpRequest.Content = new StringContent(jsonBody, Encoding.UTF8, "application/json");

        _logger.LogInformation(
            "Calling Gemini API ({Model}) for sport {SportCode} with filter: {Filter}",
            _options.Model,
            sportCode,
            metadataFilter);

        using HttpResponseMessage response = await _httpClient.SendAsync(httpRequest, ct);
        string responseText = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning(
                "Gemini API returned HTTP {StatusCode}: {Body}",
                (int)response.StatusCode,
                responseText.Length > 500 ? responseText[..500] : responseText);
            throw new InvalidOperationException($"Gemini API lỗi HTTP {(int)response.StatusCode}.");
        }

        // Step 5: Read text from the model_output step and parse the JSON exercises array.
        return ParseExercisesFromResponse(responseText);
    }

    private Dictionary<string, object> BuildRequestPayload(
        string systemInstruction,
        string userPrompt,
        string metadataFilter)
    {
        var payload = new Dictionary<string, object>
        {
            ["model"] = string.IsNullOrWhiteSpace(_options.Model) ? "gemini-4-hydrogen" : _options.Model.Trim(),
            ["system_instruction"] = systemInstruction,
            ["input"] = userPrompt,
            ["store"] = false,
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
            "3. Match intensity strictly to the course level (BASIC, INTERMEDIATE, ADVANCED). Never give medical diagnoses or unsafe loads.",
            "4. For every exercise, fill sourceReference with the exact manual name and topic/section you drew from.",
            "5. Return 4 to 6 concise, practical exercises in the required JSON schema."
        ]);
    }

    private static string BuildUserPrompt(AiExerciseRequest request, string englishSportName)
    {
        var lines = new List<string>
        {
            $"Sport: {englishSportName} ({request.SportName})",
            $"Course level: {request.Level}"
        };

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

        if (!string.IsNullOrWhiteSpace(request.ExtraPrompt))
        {
            lines.Add($"Coach additional note: {request.ExtraPrompt.Trim()}");
        }

        lines.Add("Search the official coaching manuals in English and return a safe Vietnamese workout suggestion list.");
        return string.Join("\n", lines);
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
                                sourceReference = new { type = "string", description = "Tên giáo trình và mục tham khảo (ví dụ: FIVB Coaches Manual Level I - Passing Drills)." }
                            },
                            required = new[] { "name", "setsReps", "difficulty", "notes", "sourceReference" }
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

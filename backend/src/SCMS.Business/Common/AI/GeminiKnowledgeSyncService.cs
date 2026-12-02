using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace SCMS.Business.Common.AI;

/// <summary>
/// Pure C# uploader that reads manifest.json and uploads all official sports coaching PDFs
/// into a Google Gemini File Search Store (zero Python, zero extra NuGet packages).
/// Run via:
///   dotnet run --project backend/src/SCMS.Api -- --sync-knowledge
///   dotnet run --project backend/src/SCMS.Api -- --list-knowledge
/// </summary>
public class GeminiKnowledgeSyncService
{
    private const string _apiBase = "https://generativelanguage.googleapis.com/v1beta";
    private const string _uploadBase = "https://generativelanguage.googleapis.com/upload/v1beta/files";

    private static readonly JsonSerializerOptions _jsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly GeminiOptions _options;
    private readonly HttpClient _httpClient;

    public GeminiKnowledgeSyncService(GeminiOptions options, HttpClient? httpClient = null)
    {
        _options = options;
        _httpClient = httpClient ?? new HttpClient();
        _httpClient.Timeout = TimeSpan.FromMinutes(5);
    }

    public async Task<string> SyncFromManifestAsync(
        string manifestPath,
        Action<string>? onProgress = null,
        CancellationToken ct = default)
    {
        EnsureApiKey();

        string fullManifestPath = Path.GetFullPath(manifestPath);
        if (!File.Exists(fullManifestPath))
        {
            throw new FileNotFoundException($"Không tìm thấy file manifest.json tại: {fullManifestPath}");
        }

        string manifestJson = await File.ReadAllTextAsync(fullManifestPath, ct);
        KnowledgeManifest? manifest = JsonSerializer.Deserialize<KnowledgeManifest>(manifestJson, _jsonOptions);
        if (manifest?.Documents == null || manifest.Documents.Count == 0)
        {
            throw new InvalidOperationException("File manifest.json không có tài liệu nào.");
        }

        // Step 1: Reuse existing File Search Store if configured, otherwise create a new fast text-embedding store.
        string storeName = _options.FileSearchStoreName.Trim();
        var existingTitles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        if (string.IsNullOrWhiteSpace(storeName))
        {
            onProgress?.Invoke("Đang tạo Gemini File Search Store mới (text embedding mặc định — nhanh cho PDF nhiều trang)...");
            storeName = await CreateStoreAsync(ct);
            onProgress?.Invoke($"Đã tạo Store: {storeName}");
        }
        else
        {
            onProgress?.Invoke($"Dùng lại File Search Store sẵn có: {storeName}");
            IReadOnlyList<KnowledgeDocumentStatus> existingDocs = await ListStoreDocumentsAsync(storeName, ct);
            foreach (KnowledgeDocumentStatus d in existingDocs)
            {
                if (!string.IsNullOrWhiteSpace(d.DisplayName))
                {
                    existingTitles.Add(d.DisplayName.Trim());
                }
            }
        }

        string folder = Path.GetDirectoryName(fullManifestPath)!;
        int total = manifest.Documents.Count;

        // Step 2: Upload each PDF to Files API with live progress, then import into File Search Store.
        for (int i = 0; i < total; i++)
        {
            KnowledgeDocumentEntry doc = manifest.Documents[i];
            int current = i + 1;
            int overallPercent = current * 100 / total;

            if (existingTitles.Contains(doc.Title.Trim()))
            {
                onProgress?.Invoke($"[{current}/{total}] Đã có sẵn trong Store, bỏ qua: {doc.Title} (Tổng: {overallPercent}%)");
                continue;
            }

            string pdfPath = Path.Combine(folder, doc.File);
            if (!File.Exists(pdfPath))
            {
                onProgress?.Invoke($"[{current}/{total}] Bỏ qua vì thiếu file: {doc.File}");
                continue;
            }

            double sizeMb = new FileInfo(pdfPath).Length / (1024.0 * 1024.0);
            onProgress?.Invoke($"[{current}/{total}] File: {doc.File} ({sizeMb:F2} MB, sport={doc.SportCode})");

            onProgress?.Invoke("  (1/3) Khởi tạo phiên upload lên Gemini Files API...");
            string uploadedFileName = await UploadPdfToFilesApiAsync(pdfPath, doc.Title, onProgress, ct);

            onProgress?.Invoke($"  (3/3) Đã nhận file ({uploadedFileName}), đang import & chờ Google index...");
            string operationName = await ImportFileToStoreAsync(storeName, uploadedFileName, doc, ct);
            bool finished = await WaitForOperationAsync(operationName, onProgress, ct);

            if (finished)
            {
                onProgress?.Invoke($"  -> [OK] Hoàn tất {current}/{total} ({overallPercent}%): {doc.Title}");
            }
            else
            {
                onProgress?.Invoke($"  -> [BG] Google đang index ngầm {doc.Title} ({current}/{total} - {overallPercent}%), chuyển file tiếp...");
            }
        }

        return storeName;
    }

    public async Task PrintKnowledgeSummaryAsync(Action<string> writeLine, CancellationToken ct = default)
    {
        EnsureApiKey();

        using var storesReq = new HttpRequestMessage(HttpMethod.Get, $"{_apiBase}/fileSearchStores");
        storesReq.Headers.Add("x-goog-api-key", _options.ApiKey);

        using HttpResponseMessage storesResp = await _httpClient.SendAsync(storesReq, ct);
        string storesText = await storesResp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(storesResp, storesText, "Lấy danh sách File Search Store");

        using JsonDocument doc = JsonDocument.Parse(storesText);
        if (!doc.RootElement.TryGetProperty("fileSearchStores", out JsonElement stores)
            || stores.ValueKind != JsonValueKind.Array
            || stores.GetArrayLength() == 0)
        {
            writeLine("Chưa có File Search Store nào trên API key này.");
            return;
        }

        foreach (JsonElement store in stores.EnumerateArray())
        {
            string name = store.TryGetProperty("name", out JsonElement n) ? n.GetString() ?? "" : "";
            string display = store.TryGetProperty("displayName", out JsonElement d) ? d.GetString() ?? "" : "";
            writeLine($"Store: {name} ({display})");

            IReadOnlyList<KnowledgeDocumentStatus> docs = await ListStoreDocumentsAsync(name, ct);
            if (docs.Count == 0)
            {
                writeLine("  (chưa có tài liệu nào)");
            }
            else
            {
                foreach (KnowledgeDocumentStatus item in docs)
                {
                    writeLine($"  - [{item.State}] {item.DisplayName} (sport={item.SportCode})");
                }
            }
        }
    }

    private async Task<IReadOnlyList<KnowledgeDocumentStatus>> ListStoreDocumentsAsync(string storeName, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, $"{_apiBase}/{storeName}/documents?pageSize=20");
        req.Headers.Add("x-goog-api-key", _options.ApiKey);

        using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
        string text = await resp.Content.ReadAsStringAsync(ct);
        if (!resp.IsSuccessStatusCode)
        {
            return [];
        }

        var list = new List<KnowledgeDocumentStatus>();
        using JsonDocument doc = JsonDocument.Parse(text);
        if (!doc.RootElement.TryGetProperty("documents", out JsonElement docs) || docs.ValueKind != JsonValueKind.Array)
        {
            return list;
        }

        foreach (JsonElement item in docs.EnumerateArray())
        {
            string displayName = item.TryGetProperty("displayName", out JsonElement dn) ? dn.GetString() ?? "" : "";
            string state = item.TryGetProperty("state", out JsonElement st) ? st.GetString() ?? "UNKNOWN" : "UNKNOWN";
            string sportCode = "?";

            if (item.TryGetProperty("customMetadata", out JsonElement meta) && meta.ValueKind == JsonValueKind.Array)
            {
                foreach (JsonElement entry in meta.EnumerateArray())
                {
                    if (entry.TryGetProperty("key", out JsonElement k) && k.GetString() == "sport"
                        && entry.TryGetProperty("stringValue", out JsonElement sv))
                    {
                        sportCode = sv.GetString() ?? "?";
                    }
                }
            }

            list.Add(new KnowledgeDocumentStatus(displayName, state, sportCode));
        }

        return list;
    }

    private void EnsureApiKey()
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            throw new InvalidOperationException(
                "Chưa cấu hình Gemini:ApiKey. Hãy dán key vào User Secrets (secrets.json) trước khi đồng bộ.");
        }
    }

    private async Task<string> CreateStoreAsync(CancellationToken ct)
    {
        // Omit embedding_model so Google uses fast default text embedding (gemini-embedding-001)
        // instead of slow multimodal page-image embedding on 100+ page PDFs.
        var body = new
        {
            displayName = "kinetra-sports-manuals"
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, $"{_apiBase}/fileSearchStores");
        req.Headers.Add("x-goog-api-key", _options.ApiKey);
        req.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");

        using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
        string text = await resp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(resp, text, "Tạo File Search Store");

        using JsonDocument doc = JsonDocument.Parse(text);
        return doc.RootElement.GetProperty("name").GetString()
            ?? throw new InvalidOperationException("Gemini không trả về tên File Search Store.");
    }

    private async Task<string> UploadPdfToFilesApiAsync(
        string pdfPath,
        string displayName,
        Action<string>? onProgress,
        CancellationToken ct)
    {
        byte[] fileBytes = await File.ReadAllBytesAsync(pdfPath, ct);

        // 2a. Start resumable upload session to get the upload URL.
        using var startReq = new HttpRequestMessage(HttpMethod.Post, _uploadBase);
        startReq.Headers.Add("x-goog-api-key", _options.ApiKey);
        startReq.Headers.Add("X-Goog-Upload-Protocol", "resumable");
        startReq.Headers.Add("X-Goog-Upload-Command", "start");
        startReq.Headers.Add("X-Goog-Upload-Header-Content-Length", fileBytes.Length.ToString());
        startReq.Headers.Add("X-Goog-Upload-Header-Content-Type", "application/pdf");

        var metaBody = new { file = new { display_name = displayName } };
        startReq.Content = new StringContent(JsonSerializer.Serialize(metaBody), Encoding.UTF8, "application/json");

        using HttpResponseMessage startResp = await _httpClient.SendAsync(startReq, ct);
        string startText = await startResp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(startResp, startText, $"Khởi tạo upload {Path.GetFileName(pdfPath)}");

        if (!startResp.Headers.TryGetValues("x-goog-upload-url", out IEnumerable<string>? urls))
        {
            throw new InvalidOperationException("Gemini không trả về header x-goog-upload-url.");
        }

        string uploadUrl = urls.First();

        // 2b. Stream the raw PDF bytes with live upload progress percentage.
        onProgress?.Invoke("  (2/3) Đang gửi dữ liệu PDF lên Google...");
        using var uploadReq = new HttpRequestMessage(HttpMethod.Post, uploadUrl);
        uploadReq.Headers.Add("X-Goog-Upload-Offset", "0");
        uploadReq.Headers.Add("X-Goog-Upload-Command", "upload, finalize");
        uploadReq.Content = new ProgressByteContent(fileBytes, "application/pdf", onProgress);

        using HttpResponseMessage uploadResp = await _httpClient.SendAsync(uploadReq, ct);
        string uploadText = await uploadResp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(uploadResp, uploadText, $"Gửi dữ liệu PDF {Path.GetFileName(pdfPath)}");

        using JsonDocument doc = JsonDocument.Parse(uploadText);
        return doc.RootElement.GetProperty("file").GetProperty("name").GetString()
            ?? throw new InvalidOperationException("Gemini không trả về file.name sau khi upload.");
    }

    private async Task<string> ImportFileToStoreAsync(
        string storeName,
        string uploadedFileName,
        KnowledgeDocumentEntry doc,
        CancellationToken ct)
    {
        var importBody = new
        {
            fileName = uploadedFileName,
            customMetadata = new[]
            {
                new { key = "sport", stringValue = doc.SportCode },
                new { key = "organization", stringValue = doc.Organization }
            }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, $"{_apiBase}/{storeName}:importFile");
        req.Headers.Add("x-goog-api-key", _options.ApiKey);
        req.Content = new StringContent(JsonSerializer.Serialize(importBody), Encoding.UTF8, "application/json");

        using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
        string text = await resp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(resp, text, $"Import {doc.File} vào File Search Store");

        using JsonDocument parsed = JsonDocument.Parse(text);
        if (parsed.RootElement.TryGetProperty("done", out JsonElement doneEl) && doneEl.GetBoolean())
        {
            return string.Empty;
        }

        return parsed.RootElement.GetProperty("name").GetString() ?? string.Empty;
    }

    private async Task<bool> WaitForOperationAsync(
        string operationName,
        Action<string>? onProgress,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(operationName))
        {
            return true;
        }

        // Wait up to 90 seconds per file (poll every 3s), showing a progress line every 6s.
        // If Google is still indexing a huge PDF on Free Tier, return false so the next file can proceed.
        for (int attempt = 1; attempt <= 30; attempt++)
        {
            await Task.Delay(TimeSpan.FromSeconds(3), ct);

            using var req = new HttpRequestMessage(HttpMethod.Get, $"{_apiBase}/{operationName}");
            req.Headers.Add("x-goog-api-key", _options.ApiKey);

            using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
            string text = await resp.Content.ReadAsStringAsync(ct);
            EnsureSuccess(resp, text, "Kiểm tra trạng thái index");

            using JsonDocument parsed = JsonDocument.Parse(text);
            if (parsed.RootElement.TryGetProperty("error", out JsonElement errorEl))
            {
                throw new InvalidOperationException($"Lỗi index PDF trên Gemini: {errorEl}");
            }

            if (parsed.RootElement.TryGetProperty("done", out JsonElement doneEl) && doneEl.GetBoolean())
            {
                return true;
            }

            if (attempt % 2 == 0)
            {
                onProgress?.Invoke($"        ... đang index ({attempt * 3}s / 90s)...");
            }
        }

        return false;
    }

    private static void EnsureSuccess(HttpResponseMessage resp, string body, string stepName)
    {
        if (!resp.IsSuccessStatusCode)
        {
            string snippet = body.Length > 400 ? body[..400] : body;
            throw new InvalidOperationException($"{stepName} thất bại (HTTP {(int)resp.StatusCode}): {snippet}");
        }
    }

    /// <summary>
    /// Simple HttpContent that sends bytes in 256 KB chunks and reports upload progress every 25%.
    /// </summary>
    private sealed class ProgressByteContent : HttpContent
    {
        private const int _chunkSize = 256 * 1024;
        private readonly byte[] _data;
        private readonly Action<string>? _onProgress;

        public ProgressByteContent(byte[] data, string mediaType, Action<string>? onProgress)
        {
            _data = data;
            _onProgress = onProgress;
            Headers.ContentType = new MediaTypeHeaderValue(mediaType);
        }

        protected override async Task SerializeToStreamAsync(Stream stream, TransportContext? context)
        {
            int total = _data.Length;
            int sent = 0;
            int nextThreshold = 25;

            while (sent < total)
            {
                int count = Math.Min(_chunkSize, total - sent);
                await stream.WriteAsync(_data.AsMemory(sent, count));
                sent += count;

                int pct = total == 0 ? 100 : (int)((long)sent * 100 / total);
                if (pct >= nextThreshold || sent == total)
                {
                    double sentMb = sent / (1024.0 * 1024.0);
                    double totalMb = total / (1024.0 * 1024.0);
                    _onProgress?.Invoke($"        upload: {pct,3}% ({sentMb:F2} / {totalMb:F2} MB)");
                    while (nextThreshold <= pct)
                    {
                        nextThreshold += 25;
                    }
                }
            }
        }

        protected override bool TryComputeLength(out long length)
        {
            length = _data.Length;
            return true;
        }
    }

    private sealed record KnowledgeDocumentStatus(string DisplayName, string State, string SportCode);

    private sealed class KnowledgeManifest
    {
        public List<KnowledgeDocumentEntry> Documents { get; set; } = [];
    }

    private sealed class KnowledgeDocumentEntry
    {
        public string SportCode { get; set; } = "GENERAL";
        public string Organization { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public string File { get; set; } = string.Empty;
    }
}

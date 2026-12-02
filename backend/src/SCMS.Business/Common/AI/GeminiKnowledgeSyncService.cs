using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace SCMS.Business.Common.AI;

/// <summary>
/// Pure C# uploader that reads manifest.json and uploads all official sports coaching PDFs
/// into a Google Gemini File Search Store (zero Python, zero extra NuGet packages).
/// Run via: dotnet run --project backend/src/SCMS.Api -- --sync-knowledge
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
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            throw new InvalidOperationException(
                "Chưa cấu hình Gemini:ApiKey. Hãy dán key vào User Secrets (secrets.json) trước khi đồng bộ.");
        }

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

        // Step 1: Reuse existing File Search Store if configured, otherwise create a new one.
        string storeName = _options.FileSearchStoreName.Trim();
        if (string.IsNullOrWhiteSpace(storeName))
        {
            onProgress?.Invoke("Đang tạo Gemini File Search Store mới (models/gemini-embedding-2)...");
            storeName = await CreateStoreAsync(ct);
            onProgress?.Invoke($"Đã tạo Store: {storeName}");
        }
        else
        {
            onProgress?.Invoke($"Dùng lại File Search Store sẵn có: {storeName}");
        }

        string folder = Path.GetDirectoryName(fullManifestPath)!;

        // Step 2: Upload each PDF to Files API, then import into File Search Store with metadata.
        for (int i = 0; i < manifest.Documents.Count; i++)
        {
            KnowledgeDocumentEntry doc = manifest.Documents[i];
            string pdfPath = Path.Combine(folder, doc.File);
            if (!File.Exists(pdfPath))
            {
                onProgress?.Invoke($"[{i + 1}/{manifest.Documents.Count}] Bỏ qua vì thiếu file: {doc.File}");
                continue;
            }

            onProgress?.Invoke($"[{i + 1}/{manifest.Documents.Count}] Đang tải lên {doc.File} (sport={doc.SportCode})...");

            string uploadedFileName = await UploadPdfToFilesApiAsync(pdfPath, doc.Title, ct);
            string operationName = await ImportFileToStoreAsync(storeName, uploadedFileName, doc, ct);
            await WaitForOperationAsync(operationName, ct);

            onProgress?.Invoke($"  -> Hoàn tất index: {doc.Title}");
        }

        return storeName;
    }

    private async Task<string> CreateStoreAsync(CancellationToken ct)
    {
        var body = new
        {
            displayName = "kinetra-sports-manuals",
            embeddingModel = "models/gemini-embedding-2"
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

    private async Task<string> UploadPdfToFilesApiAsync(string pdfPath, string displayName, CancellationToken ct)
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

        // 2b. Send the raw PDF bytes to finalize the upload.
        using var uploadReq = new HttpRequestMessage(HttpMethod.Post, uploadUrl);
        uploadReq.Headers.Add("X-Goog-Upload-Offset", "0");
        uploadReq.Headers.Add("X-Goog-Upload-Command", "upload, finalize");
        var byteContent = new ByteArrayContent(fileBytes);
        byteContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        uploadReq.Content = byteContent;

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

    private async Task WaitForOperationAsync(string operationName, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(operationName))
        {
            return;
        }

        // Poll up to 100 times (max ~5 minutes per large PDF).
        for (int attempt = 0; attempt < 100; attempt++)
        {
            await Task.Delay(TimeSpan.FromSeconds(3), ct);

            using var req = new HttpRequestMessage(HttpMethod.Get, $"{_apiBase}/{operationName}");
            req.Headers.Add("x-goog-api-key", _options.ApiKey);

            using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
            string text = await resp.Content.ReadAsStringAsync(ct);
            EnsureSuccess(resp, text, "Kiểm tra trạng thái index");

            using JsonDocument parsed = JsonDocument.Parse(text);
            if (parsed.RootElement.TryGetProperty("done", out JsonElement doneEl) && doneEl.GetBoolean())
            {
                if (parsed.RootElement.TryGetProperty("error", out JsonElement errorEl))
                {
                    throw new InvalidOperationException($"Lỗi index PDF trên Gemini: {errorEl}");
                }

                return;
            }
        }

        throw new TimeoutException($"Quá thời gian chờ Gemini index operation: {operationName}");
    }

    private static void EnsureSuccess(HttpResponseMessage resp, string body, string stepName)
    {
        if (!resp.IsSuccessStatusCode)
        {
            string snippet = body.Length > 400 ? body[..400] : body;
            throw new InvalidOperationException($"{stepName} thất bại (HTTP {(int)resp.StatusCode}): {snippet}");
        }
    }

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

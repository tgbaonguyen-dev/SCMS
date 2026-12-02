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

        IReadOnlyList<KnowledgeStoreInfo> stores = await ListStoresAsync(ct);
        if (stores.Count == 0)
        {
            writeLine("Chưa có File Search Store nào trên API key này.");
            return;
        }

        foreach (KnowledgeStoreInfo store in stores)
        {
            writeLine($"Store: {store.Name} ({store.DisplayName})");

            IReadOnlyList<KnowledgeDocumentStatus> docs = await ListStoreDocumentsAsync(store.Name, ct);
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

    public async Task<IReadOnlyList<KnowledgeStoreInfo>> ListStoresAsync(CancellationToken ct = default)
    {
        EnsureApiKey();

        using var req = new HttpRequestMessage(HttpMethod.Get, $"{_apiBase}/fileSearchStores");
        req.Headers.Add("x-goog-api-key", _options.ApiKey);

        using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
        string text = await resp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(resp, text, "Lấy danh sách File Search Store");

        var list = new List<KnowledgeStoreInfo>();
        using JsonDocument doc = JsonDocument.Parse(text);
        if (!doc.RootElement.TryGetProperty("fileSearchStores", out JsonElement stores)
            || stores.ValueKind != JsonValueKind.Array)
        {
            return list;
        }

        foreach (JsonElement store in stores.EnumerateArray())
        {
            string name = store.TryGetProperty("name", out JsonElement n) ? n.GetString() ?? "" : "";
            string display = store.TryGetProperty("displayName", out JsonElement d) ? d.GetString() ?? "" : "";
            if (!string.IsNullOrWhiteSpace(name))
            {
                list.Add(new KnowledgeStoreInfo(name, display));
            }
        }

        return list;
    }

    public async Task DeleteDocumentAsync(string documentName, CancellationToken ct = default)
    {
        EnsureApiKey();

        using var req = new HttpRequestMessage(HttpMethod.Delete, $"{_apiBase}/{documentName}?force=true");
        req.Headers.Add("x-goog-api-key", _options.ApiKey);

        using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
        string text = await resp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(resp, text, $"Xóa tài liệu {documentName}");
    }

    public async Task DeleteStoreAsync(string storeName, CancellationToken ct = default)
    {
        EnsureApiKey();

        using var req = new HttpRequestMessage(HttpMethod.Delete, $"{_apiBase}/{storeName}?force=true");
        req.Headers.Add("x-goog-api-key", _options.ApiKey);

        using HttpResponseMessage resp = await _httpClient.SendAsync(req, ct);
        string text = await resp.Content.ReadAsStringAsync(ct);
        EnsureSuccess(resp, text, $"Xóa Store {storeName}");
    }

    public async Task RunInteractiveManagerAsync(
        string manifestPath,
        Func<string?> readLine,
        Action<string> writeLine,
        CancellationToken ct = default)
    {
        EnsureApiKey();

        while (true)
        {
            writeLine(string.Empty);
            writeLine("========== QUẢN LÝ GEMINI FILE SEARCH ==========");
            writeLine($"Store đang cấu hình: {(string.IsNullOrWhiteSpace(_options.FileSearchStoreName) ? "(chưa gắn)" : _options.FileSearchStoreName)}");
            writeLine("1. Xem toàn bộ Store và danh sách tài liệu");
            writeLine("2. Đồng bộ (nạp thêm) các PDF mới từ manifest.json");
            writeLine("3. Cập nhật (ghi đè) 1 giáo trình từ manifest.json");
            writeLine("4. Xóa 1 tài liệu trong Store");
            writeLine("5. Xóa 1 Store (hoặc dọn sạch TẤT CẢ Store)");
            writeLine("0. Thoát");
            writeLine("Chọn chức năng (0-5): ");

            string? choice = readLine()?.Trim();
            if (string.IsNullOrEmpty(choice) || choice == "0")
            {
                writeLine("Đã thoát trình quản lý File Search.");
                return;
            }

            try
            {
                switch (choice)
                {
                    case "1":
                        await PrintKnowledgeSummaryAsync(writeLine, ct);
                        break;
                    case "2":
                        string storeName = await SyncFromManifestAsync(manifestPath, writeLine, ct);
                        writeLine($"Lưu vào User Secrets: dotnet user-secrets set \"Gemini:FileSearchStoreName\" \"{storeName}\" --project backend/src/SCMS.Api");
                        break;
                    case "3":
                        await HandleReplaceDocumentAsync(manifestPath, readLine, writeLine, ct);
                        break;
                    case "4":
                        await HandleDeleteDocumentAsync(readLine, writeLine, ct);
                        break;
                    case "5":
                        await HandleDeleteStoreAsync(readLine, writeLine, ct);
                        break;
                    default:
                        writeLine("Lựa chọn không hợp lệ, vui lòng nhập số từ 0 đến 5.");
                        break;
                }
            }
            catch (Exception ex)
            {
                writeLine($"[LỖI] {ex.Message}");
            }
        }
    }

    private async Task HandleReplaceDocumentAsync(
        string manifestPath,
        Func<string?> readLine,
        Action<string> writeLine,
        CancellationToken ct)
    {
        string? storeName = await PickStoreAsync(readLine, writeLine, ct);
        if (storeName == null)
        {
            return;
        }

        string fullPath = Path.GetFullPath(manifestPath);
        string folder = Path.GetDirectoryName(fullPath)!;
        KnowledgeManifest? manifest = JsonSerializer.Deserialize<KnowledgeManifest>(
            await File.ReadAllTextAsync(fullPath, ct), _jsonOptions);
        if (manifest?.Documents == null || manifest.Documents.Count == 0)
        {
            writeLine("manifest.json trống.");
            return;
        }

        writeLine("Chọn giáo trình cần cập nhật (ghi đè bản cũ trên Store):");
        for (int i = 0; i < manifest.Documents.Count; i++)
        {
            KnowledgeDocumentEntry d = manifest.Documents[i];
            writeLine($"  {i + 1}. {d.Title} ({d.File}, sport={d.SportCode})");
        }

        writeLine("Nhập số thứ tự (0 để hủy): ");
        if (!int.TryParse(readLine()?.Trim(), out int idx) || idx < 1 || idx > manifest.Documents.Count)
        {
            return;
        }

        KnowledgeDocumentEntry selected = manifest.Documents[idx - 1];
        string pdfPath = Path.Combine(folder, selected.File);
        if (!File.Exists(pdfPath))
        {
            writeLine($"Không tìm thấy file PDF: {pdfPath}");
            return;
        }

        // Delete existing matching document(s) first, because File Search documents are immutable.
        IReadOnlyList<KnowledgeDocumentStatus> existing = await ListStoreDocumentsAsync(storeName, ct);
        foreach (KnowledgeDocumentStatus doc in existing)
        {
            if (string.Equals(doc.DisplayName.Trim(), selected.Title.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                writeLine($"Đang xóa bản cũ: {doc.Name}...");
                await DeleteDocumentAsync(doc.Name, ct);
            }
        }

        writeLine($"Đang tải lên bản mới: {selected.File}...");
        string uploaded = await UploadPdfToFilesApiAsync(pdfPath, selected.Title, writeLine, ct);
        string op = await ImportFileToStoreAsync(storeName, uploaded, selected, ct);
        bool done = await WaitForOperationAsync(op, writeLine, ct);
        writeLine(done ? $"[OK] Đã cập nhật xong: {selected.Title}" : $"[BG] Google đang index ngầm bản mới: {selected.Title}");
    }

    private async Task HandleDeleteDocumentAsync(
        Func<string?> readLine,
        Action<string> writeLine,
        CancellationToken ct)
    {
        string? storeName = await PickStoreAsync(readLine, writeLine, ct);
        if (storeName == null)
        {
            return;
        }

        IReadOnlyList<KnowledgeDocumentStatus> docs = await ListStoreDocumentsAsync(storeName, ct);
        if (docs.Count == 0)
        {
            writeLine("Store này chưa có tài liệu nào.");
            return;
        }

        writeLine("Danh sách tài liệu trong Store:");
        for (int i = 0; i < docs.Count; i++)
        {
            writeLine($"  {i + 1}. [{docs[i].State}] {docs[i].DisplayName} (sport={docs[i].SportCode})");
        }

        writeLine("Nhập số thứ tự tài liệu muốn xóa (0 để hủy): ");
        if (!int.TryParse(readLine()?.Trim(), out int idx) || idx < 1 || idx > docs.Count)
        {
            return;
        }

        KnowledgeDocumentStatus target = docs[idx - 1];
        writeLine($"Xác nhận xóa '{target.DisplayName}'? Gõ 'yes' để xóa: ");
        if (!string.Equals(readLine()?.Trim(), "yes", StringComparison.OrdinalIgnoreCase))
        {
            writeLine("Đã hủy.");
            return;
        }

        await DeleteDocumentAsync(target.Name, ct);
        writeLine($"[OK] Đã xóa tài liệu: {target.DisplayName}");
    }

    private async Task HandleDeleteStoreAsync(
        Func<string?> readLine,
        Action<string> writeLine,
        CancellationToken ct)
    {
        IReadOnlyList<KnowledgeStoreInfo> stores = await ListStoresAsync(ct);
        if (stores.Count == 0)
        {
            writeLine("Không có Store nào để xóa.");
            return;
        }

        writeLine("Danh sách Store hiện có:");
        for (int i = 0; i < stores.Count; i++)
        {
            writeLine($"  {i + 1}. {stores[i].Name} ({stores[i].DisplayName})");
        }

        writeLine("  ALL. Dọn sạch TẤT CẢ các Store ở trên");
        writeLine("Nhập số thứ tự Store hoặc 'ALL' (0 để hủy): ");
        string? input = readLine()?.Trim();
        if (string.IsNullOrEmpty(input) || input == "0")
        {
            return;
        }

        if (string.Equals(input, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            writeLine($"CẢNH BÁO: Sẽ xóa sạch toàn bộ {stores.Count} Store! Gõ 'yes' để xác nhận: ");
            if (!string.Equals(readLine()?.Trim(), "yes", StringComparison.OrdinalIgnoreCase))
            {
                writeLine("Đã hủy.");
                return;
            }

            foreach (KnowledgeStoreInfo s in stores)
            {
                writeLine($"Đang xóa {s.Name}...");
                await DeleteStoreAsync(s.Name, ct);
            }

            writeLine("[OK] Đã dọn sạch toàn bộ File Search Store.");
            return;
        }

        if (int.TryParse(input, out int idx) && idx >= 1 && idx <= stores.Count)
        {
            KnowledgeStoreInfo target = stores[idx - 1];
            writeLine($"Xác nhận xóa Store '{target.Name}' và mọi tài liệu bên trong? Gõ 'yes' để xóa: ");
            if (!string.Equals(readLine()?.Trim(), "yes", StringComparison.OrdinalIgnoreCase))
            {
                writeLine("Đã hủy.");
                return;
            }

            await DeleteStoreAsync(target.Name, ct);
            writeLine($"[OK] Đã xóa Store: {target.Name}");
        }
    }

    private async Task<string?> PickStoreAsync(
        Func<string?> readLine,
        Action<string> writeLine,
        CancellationToken ct)
    {
        IReadOnlyList<KnowledgeStoreInfo> stores = await ListStoresAsync(ct);
        if (stores.Count == 0)
        {
            writeLine("Chưa có Store nào.");
            return null;
        }

        if (stores.Count == 1)
        {
            return stores[0].Name;
        }

        writeLine("Chọn Store:");
        for (int i = 0; i < stores.Count; i++)
        {
            writeLine($"  {i + 1}. {stores[i].Name} ({stores[i].DisplayName})");
        }

        writeLine("Nhập số thứ tự Store (0 để hủy): ");
        if (!int.TryParse(readLine()?.Trim(), out int idx) || idx < 1 || idx > stores.Count)
        {
            return null;
        }

        return stores[idx - 1].Name;
    }

    public async Task<IReadOnlyList<KnowledgeDocumentStatus>> ListStoreDocumentsAsync(string storeName, CancellationToken ct = default)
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
            string name = item.TryGetProperty("name", out JsonElement nm) ? nm.GetString() ?? "" : "";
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

            list.Add(new KnowledgeDocumentStatus(name, displayName, state, sportCode));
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

    public sealed record KnowledgeStoreInfo(string Name, string DisplayName);

    public sealed record KnowledgeDocumentStatus(string Name, string DisplayName, string State, string SportCode);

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

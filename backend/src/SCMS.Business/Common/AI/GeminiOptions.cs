namespace SCMS.Business.Common.AI;

/// <summary>
/// Configuration for Gemini API + File Search (loaded from appsettings section "Gemini").
/// When ApiKey is empty, the app automatically falls back to MockAiClient.
/// </summary>
public class GeminiOptions
{
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>Gemini model ID (default: gemini-4-hydrogen).</summary>
    public string Model { get; set; } = "gemini-4-hydrogen";

    /// <summary>
    /// Full resource name of the Gemini File Search Store holding the 10 official PDF manuals,
    /// e.g. "fileSearchStores/kinetra-sports-manuals-xxxx".
    /// </summary>
    public string FileSearchStoreName { get; set; } = string.Empty;

    /// <summary>HTTP timeout in seconds (UC49 requires max 60 seconds).</summary>
    public int TimeoutSeconds { get; set; } = 60;
}

namespace SCMS.Business.Common.AI;

/// <summary>
/// Configuration for Gemini API + File Search (loaded from appsettings / User Secrets section "Gemini").
/// When ApiKey is empty, the app automatically falls back to MockAiClient.
/// </summary>
public class GeminiOptions
{
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>Gemini model ID (default: gemini-3.5-flash-lite).</summary>
    public string Model { get; set; } = "gemini-3.5-flash-lite";

    /// <summary>
    /// Full resource name of the Gemini File Search Store holding the 10 official PDF manuals,
    /// e.g. "fileSearchStores/kinetra-sports-manuals-xxxx".
    /// </summary>
    public string FileSearchStoreName { get; set; } = string.Empty;

    /// <summary>HTTP timeout in seconds (UC49 requires max 60 seconds).</summary>
    public int TimeoutSeconds { get; set; } = 60;

    /// <summary>Global max AI requests per minute across the whole app (protects a single Free Tier key).</summary>
    public int MaxRequestsPerMinute { get; set; } = 4;

    /// <summary>Global max AI requests per day across all coaches combined (0 = unlimited).</summary>
    public int MaxRequestsPerDay { get; set; } = 40;

    /// <summary>Minimum delay in seconds between consecutive calls to Gemini on the shared key.</summary>
    public int MinDelayBetweenCallsSeconds { get; set; } = 5;

    /// <summary>Thinking effort level for Gemini Interactions API (default: "minimal" for fast low-latency responses).</summary>
    public string ThinkingLevel { get; set; } = "minimal";

    /// <summary>Upper bound for generated tokens to keep responses fast and bounded.</summary>
    public int MaxOutputTokens { get; set; } = 2048;
}

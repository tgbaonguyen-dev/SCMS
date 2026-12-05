using System.Text.Json;

namespace SCMS.Business.Common.Json;

/// <summary>
/// Shared JSON options for PostgreSQL jsonb columns so serialized keys stay camelCase
/// and seeded or historical payloads deserialize case-insensitively.
/// </summary>
public static class ScmsJsonOptions
{
    public static readonly JsonSerializerOptions Default = new JsonSerializerOptions
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };
}

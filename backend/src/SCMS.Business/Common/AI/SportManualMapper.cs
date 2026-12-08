namespace SCMS.Business.Common.AI;

/// <summary>
/// Maps a sport name (Vietnamese or English) to the metadata code uploaded to Gemini File Search
/// and a bilingual label so Gemini searches English PDFs accurately.
/// </summary>
public static class SportManualMapper
{
    public static (string SportCode, string EnglishName) Resolve(string? sportName)
    {
        if (string.IsNullOrWhiteSpace(sportName))
        {
            return ("GENERAL", "General Fitness");
        }

        string lower = sportName.Trim().ToLowerInvariant();

        if (lower.Contains("yoga"))
        {
            return ("YOGA", "Yoga");
        }

        if (lower.Contains("bơi") || lower.Contains("boi") || lower.Contains("swim") || lower.Contains("aquatic"))
        {
            return ("SWIMMING", "Swimming");
        }

        if (lower.Contains("bóng rổ") || lower.Contains("bong ro") || lower.Contains("basketball"))
        {
            return ("BASKETBALL", "Basketball");
        }

        if (lower.Contains("bóng chuyền") || lower.Contains("bong chuyen") || lower.Contains("volleyball"))
        {
            return ("VOLLEYBALL", "Volleyball");
        }

        if (lower.Contains("bóng bàn") || lower.Contains("bong ban") || lower.Contains("table tennis") || lower.Contains("ping pong"))
        {
            return ("TABLE_TENNIS", "Table Tennis");
        }

        if (lower.Contains("tennis") || lower.Contains("quần vợt") || lower.Contains("quan vot"))
        {
            return ("TENNIS", "Tennis");
        }

        if (lower.Contains("cầu lông") || lower.Contains("cau long") || lower.Contains("badminton"))
        {
            return ("BADMINTON", "Badminton");
        }

        if (lower.Contains("gym") || lower.Contains("thể hình") || lower.Contains("the hinh")
            || lower.Contains("powerlifting") || lower.Contains("strength") || lower.Contains("fitness"))
        {
            return ("GYM_STRENGTH", "Gym Strength & Powerlifting");
        }

        return ("GENERAL", sportName.Trim());
    }

    /// <summary>
    /// Builds the AIP-160 metadata_filter restricting File Search to this sport's manual + general HHS safety manual.
    /// </summary>
    public static string BuildMetadataFilter(string sportCode)
    {
        if (string.IsNullOrWhiteSpace(sportCode) || sportCode == "GENERAL")
        {
            return "sport = \"GENERAL\"";
        }

        return $"sport = \"{sportCode}\" OR sport = \"GENERAL\"";
    }
}

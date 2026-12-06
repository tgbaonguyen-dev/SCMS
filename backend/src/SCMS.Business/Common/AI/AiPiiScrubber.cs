using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace SCMS.Business.Common.AI;

/// <summary>
/// Deterministic PII scrubber for free-text fields sent to external AI providers (NFR-4 / FR-5.7).
/// Strips explicit member tokens (name, email, phone, member code) plus common phone/email/ID patterns.
/// </summary>
public static class AiPiiScrubber
{
    private const string _mask = "[ẨN]";

    private static readonly Regex _emailRegex = new Regex(
        @"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}",
        RegexOptions.Compiled);

    private static readonly Regex _phoneRegex = new Regex(
        @"(?<!\d)(\+?84|0)[\s.\-]?\d{2,3}[\s.\-]?\d{3}[\s.\-]?\d{3,4}(?!\d)",
        RegexOptions.Compiled);

    private static readonly Regex _idNumberRegex = new Regex(
        @"(?<!\d)\d{9,12}(?!\d)",
        RegexOptions.Compiled);

    public static string? Scrub(string? text, IEnumerable<string?>? sensitiveTokens = null)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return text;
        }

        string cleaned = text;

        if (sensitiveTokens != null)
        {
            var expanded = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (string? raw in sensitiveTokens)
            {
                if (string.IsNullOrWhiteSpace(raw))
                {
                    continue;
                }

                string trimmed = raw.Trim();
                if (trimmed.Length >= 3)
                {
                    expanded.Add(trimmed);
                }

                string noDiacritics = RemoveDiacritics(trimmed);
                if (noDiacritics.Length >= 3)
                {
                    expanded.Add(noDiacritics);
                }
            }

            foreach (string token in expanded.OrderByDescending(t => t.Length))
            {
                cleaned = Regex.Replace(
                    cleaned,
                    Regex.Escape(token),
                    _mask,
                    RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            }
        }

        cleaned = _emailRegex.Replace(cleaned, _mask);
        cleaned = _phoneRegex.Replace(cleaned, _mask);
        cleaned = _idNumberRegex.Replace(cleaned, _mask);

        return cleaned;
    }

    private static string RemoveDiacritics(string input)
    {
        string normalized = input.Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(normalized.Length);
        foreach (char c in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
            {
                builder.Append(c == 'đ' ? 'd' : c == 'Đ' ? 'D' : c);
            }
        }

        return builder.ToString().Normalize(NormalizationForm.FormC);
    }
}

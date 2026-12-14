using System.Globalization;
using System.Text.Json;
using SCMS.Business.Services.Public;

namespace SCMS.Business.Services.Scheduling;

public static class OpeningHoursHelper
{
    private static readonly JsonSerializerOptions _jsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    /// <summary>
    /// Checks whether a session time range fits inside the center's opening hours for an ISO day (1 = Monday .. 7 = Sunday).
    /// Returns null if valid or if opening hours are not configured; otherwise returns a Vietnamese error message.
    /// </summary>
    public static string? ValidateSlot(
        string? openingHoursJson,
        short isoDayOfWeek,
        TimeOnly startTime,
        TimeOnly endTime)
    {
        List<OpeningHourDto>? schedule = ParseSchedule(openingHoursJson);
        if (schedule == null || schedule.Count == 0)
        {
            return null;
        }

        OpeningHourDto? dayRule = schedule.FirstOrDefault(d => d.Day == isoDayOfWeek);
        if (dayRule == null)
        {
            return null;
        }

        string dayLabel = FormatVietnameseDay(isoDayOfWeek);
        if (dayRule.Closed)
        {
            return $"Trung tâm đóng cửa vào {dayLabel}, không thể xếp lịch.";
        }

        if (!TimeOnly.TryParseExact(dayRule.Open, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out TimeOnly openTime) ||
            !TimeOnly.TryParseExact(dayRule.Close, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out TimeOnly closeTime))
        {
            return null;
        }

        if (startTime < openTime || endTime > closeTime)
        {
            return $"Khung giờ {startTime:HH:mm}-{endTime:HH:mm} nằm ngoài giờ mở cửa {dayLabel} ({openTime:HH:mm}-{closeTime:HH:mm}).";
        }

        return null;
    }

    public static string? ValidateDays(
        string? openingHoursJson,
        IEnumerable<short> daysOfWeek,
        TimeOnly startTime,
        TimeOnly endTime)
    {
        foreach (short day in daysOfWeek)
        {
            string? error = ValidateSlot(openingHoursJson, day, startTime, endTime);
            if (error != null)
            {
                return error;
            }
        }

        return null;
    }

    private static List<OpeningHourDto>? ParseSchedule(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return null;
        }

        try
        {
            return JsonSerializer.Deserialize<List<OpeningHourDto>>(json, _jsonOptions);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string FormatVietnameseDay(short isoDayOfWeek)
    {
        return isoDayOfWeek switch
        {
            1 => "Thứ 2",
            2 => "Thứ 3",
            3 => "Thứ 4",
            4 => "Thứ 5",
            5 => "Thứ 6",
            6 => "Thứ 7",
            7 => "Chủ nhật",
            _ => $"Thứ {isoDayOfWeek}"
        };
    }
}

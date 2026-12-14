using System.Globalization;
using System.Text.Json;
using SCMS.Business.Common.Exceptions;

namespace SCMS.Business.Services.Audit;

public static class SettingRules
{
    private static readonly Dictionary<string, (int Min, int Max)> _integerRanges = new()
    {
        ["auth.otp_expiry_minutes"] = (1, 30),
        ["auth.otp_max_attempts"] = (1, 10),
        ["auth.otp_resend_cooldown_seconds"] = (30, 600),
        ["auth.login_max_failed_attempts"] = (3, 10),
        ["auth.login_lockout_minutes"] = (1, 1440),
        ["membership.max_remaining_days"] = (30, 730),
        ["membership.expiry_reminder_days"] = (1, 30),
        ["payment.order_expiry_minutes"] = (5, 60),
        ["payment.reconcile_interval_minutes"] = (1, 60),
        ["class.almost_full_threshold_pct"] = (1, 50),
        ["class.session_reminder_hours"] = (1, 24),
        ["class.low_enrollment_alert_hours"] = (1, 168),
        ["class.cancel_choice_deadline_days"] = (1, 30),
        ["policy.cancel_class_min_hours"] = (0, 168),
        ["policy.modify_session_min_hours"] = (0, 72),
        ["policy.member_cancel_refund_hours"] = (0, 168),
        ["training.review_window_days"] = (1, 60),
        ["training.coach_rating_min_reviews"] = (1, 20),
        ["ai.daily_limit_per_coach"] = (1, 100),
        ["ai.daily_limit_global"] = (1, 500)
    };

    public static (int Min, int Max)? GetRange(string key)
        => _integerRanges.TryGetValue(key, out var range) ? range : null;

    public static void Validate(string key, string value)
    {
        if (_integerRanges.TryGetValue(key, out var range))
        {
            if (!int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out int number) ||
                number < range.Min || number > range.Max)
                throw Invalid(key, $"Giá trị phải là số nguyên từ {range.Min} đến {range.Max}.");
            return;
        }
        if (key == "ai.enabled" && (value == "true" || value == "false")) return;
        if (key == "training.attendance_cutoff_time" && IsTime(value)) return;
        if (key == "center.opening_hours")
        {
            ValidateOpeningHours(key, value);
            return;
        }
        throw Invalid(key, "Cấu hình hoặc định dạng giờ HH:mm không hợp lệ.");
    }

    private static bool IsTime(string? value) =>
        TimeOnly.TryParseExact(value, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    private static ValidationException Invalid(string key, string message) =>
        new(new Dictionary<string, string[]> { [key] = [message] }, message);

    private static void ValidateOpeningHours(string key, string value)
    {
        try
        {
            using var document = JsonDocument.Parse(value);
            var week = document.RootElement;
            if (week.ValueKind != JsonValueKind.Array || week.GetArrayLength() != 7)
                throw Invalid(key, "Giờ mở cửa phải có đủ 7 ngày.");
            var days = new HashSet<int>();
            foreach (var row in week.EnumerateArray())
            {
                if (row.ValueKind != JsonValueKind.Object || !row.TryGetProperty("day", out var day) ||
                    day.ValueKind != JsonValueKind.Number || !day.TryGetInt32(out int number) ||
                    number is < 1 or > 7 || !days.Add(number) || !row.TryGetProperty("closed", out var closed) ||
                    closed.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                    throw Invalid(key, "Thứ hoặc cờ nghỉ trong lịch mở cửa không hợp lệ.");
                string? open = ReadTime(row, "open", key);
                string? close = ReadTime(row, "close", key);
                if (!closed.GetBoolean() && (!IsTime(open) || !IsTime(close) || string.CompareOrdinal(close, open) <= 0))
                    throw Invalid(key, $"Ngày {number}: giờ đóng phải sau giờ mở, theo định dạng HH:mm.");
            }
        }
        catch (JsonException)
        {
            throw Invalid(key, "Giờ mở cửa phải là lịch tuần hợp lệ.");
        }
    }

    private static string? ReadTime(JsonElement row, string field, string key)
    {
        if (!row.TryGetProperty(field, out var time)) return null;
        if (time.ValueKind != JsonValueKind.String) throw Invalid(key, "Giờ phải là chuỗi HH:mm.");
        return time.GetString();
    }
}

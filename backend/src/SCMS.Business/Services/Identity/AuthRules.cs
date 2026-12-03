using System.Globalization;

namespace SCMS.Business.Services.Identity;

internal sealed record AuthRules(
    int OtpExpiryMinutes,
    int OtpMaxAttempts,
    int OtpResendCooldownSeconds,
    int LoginMaxAttempts,
    int LoginLockoutMinutes)
{
    public static AuthRules From(Dictionary<string, string> settings)
    {
        return new AuthRules(
            Read(settings, "otp_expiry_minutes", 5, int.MaxValue / 60),
            Read(settings, "otp_max_attempts", 5, short.MaxValue),
            Read(settings, "otp_resend_cooldown_seconds", 60, int.MaxValue),
            Read(settings, "login_max_failed_attempts", 5, short.MaxValue),
            Read(settings, "login_lockout_minutes", 15, int.MaxValue / 60));
    }

    private static int Read(Dictionary<string, string> settings, string key, int defaultValue, int maximum)
    {
        if (settings.TryGetValue($"auth.{key}", out string? raw) &&
            int.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out int value) &&
            value > 0 && value <= maximum)
        {
            return value;
        }

        return defaultValue;
    }
}

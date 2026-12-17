using System.Globalization;
using SCMS.Business.Common.Exceptions;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Common.Time;

/// <summary>
/// Central helper for Vietnam local time (UTC+7) and ISO 8601 day-of-week mapping
/// (1 = Monday .. 7 = Sunday, distinct from .NET System.DayOfWeek where Sunday = 0).
/// </summary>
public static class ScheduleTimeHelper
{
    public static readonly TimeSpan VietnamOffset = TimeSpan.FromHours(7);
    public static readonly DateOnly MinSupportedDate = new DateOnly(1900, 1, 1);
    public static readonly DateOnly MaxSupportedDate = new DateOnly(9998, 12, 31);

    public static string DescribeSlot(DateTime start, DateTime end, string roomName)
    {
        return $"{start + VietnamOffset:dd/MM/yyyy HH:mm}–{end + VietnamOffset:HH:mm} tại {roomName}";
    }

    public static string DescribeMove(DateTime oldStart, DateTime oldEnd, string oldRoom,
        DateTime newStart, DateTime newEnd, string newRoom)
    {
        return $"Lịch cũ: {DescribeSlot(oldStart, oldEnd, oldRoom)}. Lịch mới: {DescribeSlot(newStart, newEnd, newRoom)}.";
    }

    public static short ToIsoDayOfWeek(DateOnly date)
    {
        return date.DayOfWeek == DayOfWeek.Sunday ? (short)7 : (short)date.DayOfWeek;
    }

    public static void EnsureSupportedDate(DateOnly date)
    {
        if (date < MinSupportedDate || date > MaxSupportedDate)
        {
            throw new ValidationException("Ngày nằm ngoài phạm vi hợp lệ (từ 01/01/1900 đến 31/12/9998).");
        }
    }

    public static DateTime ToUtcFromVietnamLocal(DateOnly date, TimeOnly time)
    {
        EnsureSupportedDate(date);
        DateTime local = date.ToDateTime(time, DateTimeKind.Unspecified);
        return DateTime.SpecifyKind(local - VietnamOffset, DateTimeKind.Utc);
    }

    public static DateOnly ToVietnamDate(DateTime utcDateTime)
    {
        DateTime utc = EnsureUtc(utcDateTime);
        return DateOnly.FromDateTime(utc + VietnamOffset);
    }

    public static string FormatVietnamDateTime(DateTime utcDateTime)
    {
        DateTime vn = EnsureUtc(utcDateTime) + VietnamOffset;
        return vn.ToString("HH:mm dd/MM/yyyy", CultureInfo.InvariantCulture);
    }

    public static DateTime VietnamDayStartUtc(DateOnly date)
    {
        return ToUtcFromVietnamLocal(date, TimeOnly.MinValue);
    }

    public static DateTime VietnamDayEndExclusiveUtc(DateOnly date)
    {
        EnsureSupportedDate(date);
        return ToUtcFromVietnamLocal(date.AddDays(1), TimeOnly.MinValue);
    }

    public static DateOnly TodayVietnam()
    {
        return ToVietnamDate(DateTime.UtcNow);
    }

    /// <summary>Full years between the birth date and the given day.</summary>
    public static int CalculateAge(DateOnly dateOfBirth, DateOnly today)
    {
        int age = today.Year - dateOfBirth.Year;
        if (dateOfBirth > today.AddYears(-age))
        {
            // Birthday has not happened yet this year.
            age--;
        }

        return age;
    }

    public static DateTime EnsureUtc(DateTime dt)
    {
        return dt.Kind switch
        {
            DateTimeKind.Utc => dt,
            DateTimeKind.Local => dt.ToUniversalTime(),
            _ => DateTime.SpecifyKind(dt, DateTimeKind.Utc)
        };
    }

    public static DateTime? GetFirstActiveSessionStart(IEnumerable<Session> sessions)
    {
        return sessions.Where(s => s.Status != SessionStatuses.Cancelled)
            .Min(s => (DateTime?)s.StartsAt);
    }

    public static DateTime ReviewDeadline(Class courseClass, int days)
    {
        DateTime end = courseClass.FinishedAt ?? VietnamDayEndExclusiveUtc(courseClass.EndDate);
        return end.AddDays(days);
    }
}

using System.Globalization;
using System.Text.Json;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Data.Repositories.Audit;

namespace SCMS.Business.Services.Audit;

public sealed class AuditLogService
{
    private readonly AuditLogRepository _repository;

    public AuditLogService(AuditLogRepository repository)
    {
        _repository = repository;
    }

    public async Task<PagedResult<AuditLogDto>> SearchAsync(AuditSearchRequest filter, CancellationToken ct)
    {
        long offset = ((long)filter.Page - 1) * filter.PageSize;
        if (filter.Page < 1 || filter.PageSize is < 1 or > 200 || offset > int.MaxValue ||
            filter.Sort is not ("asc" or "desc") || filter.EntityId?.Length > 50)
            throw new ValidationException("Bộ lọc hoặc thông tin phân trang không hợp lệ.");

        DateTime? from = ParseBoundary(filter.FromDate, false);
        DateTime? until = ParseBoundary(filter.ToDate, true);
        if (from == null && until == null)
        {
            var today = ScheduleTimeHelper.TodayVietnam();
            from = ScheduleTimeHelper.VietnamDayStartUtc(today.AddDays(-6));
            until = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(today);
        }
        if (from >= until)
            throw new ValidationException("Thời điểm bắt đầu phải trước hoặc bằng thời điểm kết thúc.");

        var (rows, count) = await _repository.SearchAsync(from, until, filter.ActorId?.Trim(),
            filter.ActionGroup, filter.Action, filter.EntityType?.Trim().ToUpperInvariant(), filter.EntityId?.Trim(),
            filter.Sort == "asc", (int)offset, filter.PageSize, ct);
        var items = rows.Select(row => new AuditLogDto(row.Id, row.OccurredAt, row.ActorId, row.ActorName,
            row.ActorRole, row.ActionGroup, row.Action, row.EntityType, row.EntityId, row.EntityCode,
            $"{row.Action} · {row.EntityCode ?? row.EntityId}", row.Reason, row.IsEmergency,
            ReadJson(row.OldValues), ReadJson(row.NewValues))).ToList();
        return new PagedResult<AuditLogDto>(items, filter.Page, filter.PageSize, count);
    }

    private static JsonElement? ReadJson(string? json) =>
        json == null ? null : JsonSerializer.Deserialize<JsonElement>(json);

    private static DateTime? ParseBoundary(string? value, bool end)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        if (!DateTime.TryParseExact(value, ["yyyy-MM-dd", "yyyy-MM-dd'T'HH:mm"],
            CultureInfo.InvariantCulture, DateTimeStyles.None, out var local))
            throw new ValidationException("Ngày hoặc thời điểm lọc không hợp lệ.");
        DateTime utc = ScheduleTimeHelper.ToUtcFromVietnamLocal(DateOnly.FromDateTime(local), TimeOnly.FromDateTime(local));
        if (!end) return utc;
        return value.Length == 10 ? utc.AddDays(1) : utc.AddMinutes(1);
    }
}

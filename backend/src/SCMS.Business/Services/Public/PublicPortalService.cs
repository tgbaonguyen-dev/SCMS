using System.Text.Json;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.MembershipPlans;
using SCMS.Data.Repositories.Membership;
using SCMS.Data.Repositories.Public;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Public;

public class PublicPortalService : IPublicPortalService
{
    private static readonly JsonSerializerOptions _jsonOptions = new JsonSerializerOptions
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly IPublicPortalRepository _publicRepository;
    private readonly IMembershipPlanRepository _planRepository;
    private readonly IClassRepository _classRepository;

    public PublicPortalService(
        IPublicPortalRepository publicRepository,
        IMembershipPlanRepository planRepository,
        IClassRepository classRepository)
    {
        _publicRepository = publicRepository;
        _planRepository = planRepository;
        _classRepository = classRepository;
    }

    public async Task<PublicLandingDto> GetLandingAsync(CancellationToken ct = default)
    {
        IReadOnlyList<Sport> sports = await _publicRepository.GetFeaturedSportsAsync(ct);
        IReadOnlyList<MembershipPlan> plans = await _planRepository.GetPublicActiveAsync(ct);
        IReadOnlyList<OpeningHourDto> hours = await GetOpeningHoursAsync(ct);
        IReadOnlyDictionary<int, int> counts = await _publicRepository.CountOpenClassesBySportAsync(ct);

        return new PublicLandingDto
        {
            FeaturedSports = sports.Select(s => PublicSportDto.From(s, counts.GetValueOrDefault(s.Id))).ToList(),
            ActivePlans = plans.Select(PublicMembershipPlanDto.From).ToList(),
            OpeningHours = hours,
            OpenClassCount = counts.Values.Sum()
        };
    }

    public async Task<PagedResult<PublicClassListItemDto>> GetOpenClassesAsync(
        int? sportId,
        int? courseId,
        string? level,
        DateOnly? fromDate,
        DateOnly? toDate,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        int almostFullPct = await _classRepository.GetSettingIntAsync("class.almost_full_threshold_pct", 20, ct);

        var (items, totalCount) = await _publicRepository.GetOpenClassesPagedAsync(
            sportId, courseId, level, fromDate, toDate, safePage, safePageSize, ct);

        return new PagedResult<PublicClassListItemDto>(
            items.Select(c => PublicClassListItemDto.From(c, almostFullPct)).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }

    public async Task<PublicClassDetailDto> GetClassDetailAsync(int id, CancellationToken ct = default)
    {
        Class? cls = await _publicRepository.GetPublicClassDetailAsync(id, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học công khai với mã {id}.");
        }

        int almostFullPct = await _classRepository.GetSettingIntAsync("class.almost_full_threshold_pct", 20, ct);
        int refundHours = await _classRepository.GetSettingIntAsync("policy.member_cancel_refund_hours", 24, ct);
        return PublicClassDetailDto.From(cls, almostFullPct, refundHours);
    }

    public async Task<PagedResult<PublicCoachDto>> GetCoachesAsync(
        int? sportId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        int minReviews = await _classRepository.GetSettingIntAsync("training.coach_rating_min_reviews", 3, ct);

        var (items, totalCount) = await _publicRepository.GetPublicCoachesPagedAsync(
            sportId, safePage, safePageSize, ct);

        return new PagedResult<PublicCoachDto>(
            items.Select(x => PublicCoachDto.From(x.Coach, x.ReviewCount, x.AvgRating, minReviews)).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }

    public async Task<PublicCoachDetailDto> GetCoachDetailAsync(int id, CancellationToken ct = default)
    {
        var found = await _publicRepository.GetPublicCoachDetailAsync(id, ct);
        if (found == null)
        {
            throw new NotFoundException($"Không tìm thấy huấn luyện viên công khai với mã {id}.");
        }

        int minReviews = await _classRepository.GetSettingIntAsync("training.coach_rating_min_reviews", 3, ct);
        int almostFullPct = await _classRepository.GetSettingIntAsync("class.almost_full_threshold_pct", 20, ct);

        return new PublicCoachDetailDto
        {
            Profile = PublicCoachDto.From(found.Value.Coach, found.Value.ReviewCount, found.Value.AvgRating, minReviews),
            OpenClasses = found.Value.OpenClasses
                .Select(c => PublicClassListItemDto.From(c, almostFullPct))
                .ToList()
        };
    }

    public async Task<IReadOnlyList<OpeningHourDto>> GetOpeningHoursAsync(CancellationToken ct = default)
    {
        string? rawJson = await _publicRepository.GetSystemSettingValueAsync("center.opening_hours", ct);
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return [];
        }

        try
        {
            return JsonSerializer.Deserialize<List<OpeningHourDto>>(rawJson, _jsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }
}

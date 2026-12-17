using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Membership;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Membership.CheckIns;

public class CheckInService : ICheckInService
{
    private readonly ICheckInRepository _checkInRepository;
    private readonly IMembershipRepository _membershipRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateCheckInRequest> _createValidator;
    private readonly ILogger<CheckInService> _logger;

    public CheckInService(
        ICheckInRepository checkInRepository,
        IMembershipRepository membershipRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateCheckInRequest> createValidator,
        ILogger<CheckInService> logger)
    {
        _checkInRepository = checkInRepository;
        _membershipRepository = membershipRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createValidator = createValidator;
        _logger = logger;
    }

    public async Task<CheckInResultDto> CreateAsync(CreateCheckInRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        User? member = await _membershipRepository.GetMemberForCheckInAsync(request.MemberId, ct);
        if (member == null)
        {
            throw new NotFoundException($"Không tìm thấy học viên với mã {request.MemberId}.");
        }

        if (member.Status == AccountStatusCodes.Locked)
        {
            throw new BusinessException("Tài khoản đang bị khóa, không thể ghi nhận lượt vào.");
        }

        IReadOnlyList<SCMS.Domain.Entities.Membership> memberships = await _membershipRepository.GetByMemberAsync(
            request.MemberId, ct);

        DateOnly todayVn = ScheduleTimeHelper.TodayVietnam();
        SCMS.Domain.Entities.Membership? active = memberships.FirstOrDefault(m =>
            m.Status == MembershipStatuses.Active && m.StartDate <= todayVn && m.EndDate >= todayVn);
        SCMS.Domain.Entities.Membership? latest = active ?? memberships.FirstOrDefault();

        DateOnly? expiresOn = latest?.EndDate;
        if (active != null)
        {
            DateOnly chainEnd = active.EndDate;
            foreach (var period in memberships.Where(m => m.Status == MembershipStatuses.PendingStart)
                .OrderBy(m => m.StartDate))
            {
                if (period.StartDate > chainEnd.AddDays(1))
                {
                    break;
                }
                if (period.EndDate > chainEnd)
                {
                    chainEnd = period.EndDate;
                }
            }
            expiresOn = chainEnd;
        }

        var checkIn = new CheckIn { MemberId = member.Id, RecordedBy = _currentUser.UserId };
        await _unitOfWork.ExecuteInTransactionAsync(async token =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"check-in:{member.Id}", token);
            DateTime now = DateTime.UtcNow;
            if (!request.Force)
            {
                DateTime? previous = await _checkInRepository.GetLatestCheckedInAtAsync(member.Id, token);
                if (previous.HasValue && previous.Value >= now.AddMinutes(-30))
                {
                    string time = ScheduleTimeHelper.FormatVietnamDateTime(previous.Value);
                    throw new ConflictException($"Học viên đã check-in lúc {time} trong vòng 30 phút qua.", "RECENT_CHECK_IN");
                }
            }

            checkIn.CheckedInAt = now;
            _checkInRepository.Add(checkIn);
            await _unitOfWork.SaveChangesAsync(token);
        }, ct);

        _logger.LogInformation("Recorded check-in {CheckInId} for member {MemberId}", checkIn.Id, member.Id);

        return new CheckInResultDto
        {
            CheckInId = checkIn.Id,
            MemberId = member.Id,
            MemberName = member.FullName,
            CheckedInAt = checkIn.CheckedInAt,
            MembershipStatus = active != null ? MembershipStatuses.Active : (latest?.Status ?? "NONE"),
            ExpiresOn = expiresOn
        };
    }

    public async Task<PagedResult<CheckInListItemDto>> GetListAsync(
        int? memberId,
        DateOnly? fromDate,
        DateOnly? toDate,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        DateTime? fromUtc = fromDate.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(fromDate.Value) : null;
        DateTime? toUtc = toDate.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(toDate.Value) : null;

        var (items, totalCount) = await _checkInRepository.GetPagedAsync(
            memberId, fromUtc, toUtc, safePage, safePageSize, ct);

        return new PagedResult<CheckInListItemDto>(
            items.Select(CheckInListItemDto.From).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }
}

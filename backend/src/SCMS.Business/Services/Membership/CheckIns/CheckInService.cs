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

        // BR-13: check-in is NEVER blocked even if the member's membership is expired/absent or account is locked.
        IReadOnlyList<SCMS.Domain.Entities.Membership> memberships = await _membershipRepository.GetByMemberAsync(
            request.MemberId, ct);

        DateOnly todayVn = ScheduleTimeHelper.TodayVietnam();
        SCMS.Domain.Entities.Membership? active = memberships.FirstOrDefault(m =>
            m.Status == MembershipStatuses.Active && m.EndDate >= todayVn);
        SCMS.Domain.Entities.Membership? latest = active ?? memberships.FirstOrDefault();

        DateTime now = DateTime.UtcNow;

        // UC10: Ask for confirmation if the member already checked in within the last 30 minutes.
        if (!request.Force)
        {
            DateTime? latestCheckIn = await _checkInRepository.GetLatestCheckedInAtAsync(request.MemberId, ct);
            if (latestCheckIn.HasValue && latestCheckIn.Value >= now.AddMinutes(-30))
            {
                string timeVn = ScheduleTimeHelper.FormatVietnamDateTime(latestCheckIn.Value);
                throw new ConflictException(
                    $"Thành viên đã được ghi nhận lượt vào gần đây lúc {timeVn} (trong vòng 30 phút). Xác nhận nếu vẫn muốn ghi thêm.");
            }
        }

        var checkIn = new CheckIn
        {
            MemberId = request.MemberId,
            CheckedInAt = now,
            RecordedBy = _currentUser.UserId
        };

        _checkInRepository.Add(checkIn);
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Recorded check-in {CheckInId} for member {MemberId}", checkIn.Id, member.Id);

        return new CheckInResultDto
        {
            CheckInId = checkIn.Id,
            MemberId = member.Id,
            MemberName = member.FullName,
            CheckedInAt = checkIn.CheckedInAt,
            MembershipStatus = active != null ? MembershipStatuses.Active : (latest?.Status ?? "NONE"),
            ExpiresOn = active?.EndDate ?? latest?.EndDate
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

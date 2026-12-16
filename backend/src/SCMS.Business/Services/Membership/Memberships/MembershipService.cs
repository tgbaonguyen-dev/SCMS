using System.Globalization;
using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Billing;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Membership;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Membership.Memberships;

public class MembershipService : IMembershipService
{
    private readonly IMembershipRepository _membershipRepository;
    private readonly IMembershipPlanRepository _planRepository;
    private readonly IEnrollmentRepository _enrollmentRepository;
    private readonly IClassRepository _classRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<AdjustMembershipDaysRequest> _adjustValidator;
    private readonly ILogger<MembershipService> _logger;

    public MembershipService(
        IMembershipRepository membershipRepository,
        IMembershipPlanRepository planRepository,
        IEnrollmentRepository enrollmentRepository,
        IClassRepository classRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<AdjustMembershipDaysRequest> adjustValidator,
        ILogger<MembershipService> logger)
    {
        _membershipRepository = membershipRepository;
        _planRepository = planRepository;
        _enrollmentRepository = enrollmentRepository;
        _classRepository = classRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _adjustValidator = adjustValidator;
        _logger = logger;
    }

    public async Task<MemberMembershipsResponse> GetMyMembershipsAsync(CancellationToken ct = default)
    {
        IReadOnlyList<SCMS.Domain.Entities.Membership> all = await _membershipRepository.GetByMemberAsync(
            _currentUser.UserId, ct);

        MembershipItemDto? active = all
            .Where(m => m.Status == MembershipStatuses.Active)
            .Select(MembershipItemDto.From)
            .FirstOrDefault();

        List<MembershipItemDto> queued = all
            .Where(m => m.Status == MembershipStatuses.PendingStart || m.Status == MembershipStatuses.PendingPayment)
            .OrderBy(m => m.StartDate)
            .Select(MembershipItemDto.From)
            .ToList();

        List<MembershipItemDto> history = all
            .Where(m => m.Status == MembershipStatuses.Expired || m.Status == MembershipStatuses.Cancelled)
            .Select(MembershipItemDto.From)
            .ToList();

        return new MemberMembershipsResponse
        {
            MaxRemainingDays = await GetMaxRemainingDaysAsync(ct),
            ActiveMembership = active,
            QueuedMemberships = queued,
            History = history
        };
    }

    public async Task<MembershipPreviewDto> PreviewAsync(
        PreviewMembershipRequest request,
        CancellationToken ct = default)
    {
        int memberId = ResolveTargetMemberId(request.MemberId);
        if (_currentUser.RoleCode != RoleCodes.Member)
        {
            User? member = await _membershipRepository.GetMemberUserAsync(memberId, ct);
            if (member == null)
            {
                throw new NotFoundException($"Không tìm thấy học viên đang hoạt động với mã {memberId}.");
            }
        }

        MembershipPlan plan = await LoadActivePlanAsync(request.PlanId, ct);
        return await ComputePreviewAsync(memberId, plan, ct);
    }

    public async Task<PurchaseMembershipResultDto> PurchaseAsync(
        PurchaseMembershipRequest request,
        CancellationToken ct = default)
    {
        if (request.PlanId <= 0)
        {
            throw new BusinessException("Vui lòng chọn gói thành viên hợp lệ.");
        }

        int memberId = ResolveTargetMemberId(request.MemberId);
        User? member = await _membershipRepository.GetMemberUserAsync(memberId, ct);
        if (member == null)
        {
            throw new NotFoundException($"Không tìm thấy học viên đang hoạt động với mã {memberId}.");
        }

        OrderMemberValidation.CheckEmergencyContact(member.MemberProfile);
        MembershipPlan plan = await LoadActivePlanAsync(request.PlanId, ct);
        PurchaseMembershipResultDto result = null!;

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"membership:member:{memberId}", innerCt);

            if (await _membershipRepository.HasPendingMembershipOrderAsync(memberId, innerCt))
            {
                throw new ConflictException("Học viên đang có một đơn mua gói thành viên chờ thanh toán.");
            }

            MembershipPreviewDto preview = await ComputePreviewAsync(memberId, plan, innerCt);

            if (preview.Exceeds180DayCap)
            {
                int remainingDays = preview.TotalRemainingDays - plan.DurationDays;
                int allowedDays = Math.Max(0, preview.MaxRemainingDays - remainingDays);
                throw new BusinessException(
                    $"Tổng thời hạn gói tối đa là {preview.MaxRemainingDays} ngày. Bạn chỉ có thể mua thêm tối đa {allowedDays} ngày.");
            }

            DateTime now = DateTime.UtcNow;
            int expiryMinutes = await _classRepository.GetSettingIntAsync("payment.order_expiry_minutes", 15, innerCt);
            string orderCode = await GenerateUniqueOrderCodeAsync(innerCt);

            var membership = new SCMS.Domain.Entities.Membership
            {
                MemberId = memberId,
                PlanId = plan.Id,
                DurationDays = plan.DurationDays,
                StartDate = preview.StartDate,
                EndDate = preview.EndDate,
                Price = plan.Price,
                Status = MembershipStatuses.PendingPayment,
                CreatedBy = _currentUser.UserId,
                CreatedAt = now,
                UpdatedAt = now
            };

            var order = new Order
            {
                OrderCode = orderCode,
                MemberId = memberId,
                OrderType = OrderTypes.Membership,
                Membership = membership,
                Amount = plan.Price,
                Status = OrderStatuses.Pending,
                ExpiresAt = now.AddMinutes(expiryMinutes),
                CreatedBy = _currentUser.UserId,
                CreatedAt = now
            };

            _membershipRepository.Add(membership);
            _membershipRepository.AddOrder(order);
            await _unitOfWork.SaveChangesAsync(innerCt);

            _logger.LogInformation(
                "Created pending membership {MembershipId} and order {OrderCode} for member {MemberId}",
                membership.Id, order.OrderCode, memberId);

            result = new PurchaseMembershipResultDto
            {
                MembershipId = membership.Id,
                OrderId = order.Id,
                OrderCode = order.OrderCode,
                Amount = order.Amount,
                StartDate = membership.StartDate,
                EndDate = membership.EndDate,
                ExpiresAt = order.ExpiresAt,
                Status = membership.Status
            };
        }, ct);

        return result;
    }

    public async Task<MembershipItemDto> AdjustDaysAsync(
        int id,
        AdjustMembershipDaysRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_adjustValidator, request, ct);

        MembershipItemDto result = null!;

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            // Lock per member BEFORE reading the tracked entity so concurrent adjustments see fresh dates.
            int? memberId = await _membershipRepository.GetMemberIdByIdAsync(id, innerCt);
            if (!memberId.HasValue)
            {
                throw new NotFoundException($"Không tìm thấy gói thành viên với mã {id}.");
            }

            await _unitOfWork.AcquireAdvisoryLockAsync($"membership:member:{memberId.Value}", innerCt);

            SCMS.Domain.Entities.Membership? membership = await _membershipRepository.GetByIdForUpdateAsync(id, innerCt);
            if (membership == null)
            {
                throw new NotFoundException($"Không tìm thấy gói thành viên với mã {id}.");
            }

            if (membership.Status != MembershipStatuses.Active && membership.Status != MembershipStatuses.PendingStart)
            {
                throw new BusinessException("Chỉ được cộng bù ngày cho gói đang hiệu lực hoặc chờ hiệu lực.");
            }

            // UC16: always add compensation days to the last active/pending_start membership in the member's chain.
            List<SCMS.Domain.Entities.Membership> queued = await _membershipRepository.GetQueuedAfterAsync(
                membership.MemberId, membership.EndDate, excludeId: membership.Id, innerCt);

            SCMS.Domain.Entities.Membership target = queued
                .Where(m => m.Status == MembershipStatuses.PendingStart)
                .OrderByDescending(m => m.EndDate)
                .FirstOrDefault() ?? membership;

            DateOnly oldEndDate = target.EndDate;
            // UC16: manual compensation is explicitly allowed to exceed the 180-day purchase cap.
            target.EndDate = target.EndDate.AddDays(request.AddedDays);
            target.ExpiryRemindedAt = null;

            // Shift any unpaid PENDING_PAYMENT memberships queued after the chain tail so dates stay contiguous.
            List<SCMS.Domain.Entities.Membership> pendingPaymentAfterTail = queued
                .Where(m => m.Status == MembershipStatuses.PendingPayment && m.StartDate >= oldEndDate)
                .ToList();

            foreach (SCMS.Domain.Entities.Membership next in pendingPaymentAfterTail)
            {
                next.StartDate = next.StartDate.AddDays(request.AddedDays);
                next.EndDate = next.EndDate.AddDays(request.AddedDays);
                next.ExpiryRemindedAt = null;
            }

            DateTime now = DateTime.UtcNow;
            _membershipRepository.AddAdjustment(new MembershipAdjustment
            {
                MembershipId = target.Id,
                Days = request.AddedDays,
                Reason = request.Reason.Trim(),
                AdjustedBy = _currentUser.UserId,
                CreatedAt = now
            });

            _membershipRepository.AddNotification(new Notification
            {
                UserId = target.MemberId,
                EventType = "MEMBERSHIP_DAYS_ADJUSTED",
                Title = $"Gói thành viên được cộng bù {request.AddedDays} ngày",
                Content = $"Gói của bạn đã được gia hạn đến ngày {target.EndDate:dd/MM/yyyy}. Lý do: {request.Reason.Trim()}",
                Link = "/member/memberships",
                CreatedAt = now
            });

            _membershipRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "MEMBERSHIP_DAYS_ADJUSTED",
                EntityType = "MEMBERSHIP",
                EntityId = target.Id.ToString(CultureInfo.InvariantCulture),
                OldValues = JsonSerializer.Serialize(new { endDate = oldEndDate }, ScmsJsonOptions.Default),
                NewValues = JsonSerializer.Serialize(new { endDate = target.EndDate, addedDays = request.AddedDays, shiftedPendingPaymentCount = pendingPaymentAfterTail.Count }, ScmsJsonOptions.Default),
                Reason = request.Reason.Trim(),
                CreatedAt = now
            });

            await _unitOfWork.SaveChangesAsync(innerCt);

            _logger.LogInformation(
                "Adjusted tail membership {MembershipId} by +{Days} days (shifted {QueuedCount} pending payment plans)",
                target.Id, request.AddedDays, pendingPaymentAfterTail.Count);

            result = MembershipItemDto.From(target);
        }, ct);

        return result;
    }

    private int ResolveTargetMemberId(int? requestedMemberId)
    {
        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            if (requestedMemberId.HasValue && requestedMemberId.Value != _currentUser.UserId)
            {
                throw new ForbiddenException("Học viên chỉ được thực hiện thao tác cho chính mình.");
            }

            return _currentUser.UserId;
        }

        // Staff sell plans on behalf of a member, so the member must be chosen explicitly.
        if (!requestedMemberId.HasValue)
        {
            throw new BusinessException("Vui lòng chọn học viên.");
        }

        return requestedMemberId.Value;
    }

    private async Task<MembershipPlan> LoadActivePlanAsync(int planId, CancellationToken ct)
    {
        MembershipPlan? plan = await _planRepository.GetByIdAsync(planId, ct);
        if (plan == null)
        {
            throw new NotFoundException($"Không tìm thấy gói thành viên với mã {planId}.");
        }

        if (!plan.IsOnSale)
        {
            throw new BusinessException("Gói thành viên hiện đã ngừng bán.");
        }

        return plan;
    }

    private async Task<MembershipPreviewDto> ComputePreviewAsync(
        int memberId,
        MembershipPlan plan,
        CancellationToken ct)
    {
        int maxDays = await GetMaxRemainingDaysAsync(ct);
        DateOnly today = ScheduleTimeHelper.TodayVietnam();

        IReadOnlyList<SCMS.Domain.Entities.Membership> existing = await _membershipRepository.GetByMemberAsync(memberId, ct);
        DateOnly? latestEnd = existing
            .Where(m =>
                (m.Status == MembershipStatuses.Active || m.Status == MembershipStatuses.PendingStart) &&
                m.EndDate >= today)
            .Select(m => (DateOnly?)m.EndDate)
            .Max();

        DateOnly startDate = latestEnd.HasValue ? latestEnd.Value.AddDays(1) : today;
        DateOnly endDate = startDate.AddDays(plan.DurationDays - 1);
        int totalRemainingDays = (endDate.DayNumber - today.DayNumber) + 1;

        return new MembershipPreviewDto
        {
            StartDate = startDate,
            EndDate = endDate,
            Price = plan.Price,
            TotalRemainingDays = totalRemainingDays,
            MaxRemainingDays = maxDays,
            Exceeds180DayCap = totalRemainingDays > maxDays
        };
    }

    private Task<int> GetMaxRemainingDaysAsync(CancellationToken ct) =>
        _classRepository.GetSettingIntAsync("membership.max_remaining_days", 180, ct);

    private async Task<string> GenerateUniqueOrderCodeAsync(CancellationToken ct)
    {
        for (int attempt = 0; attempt < 10; attempt++)
        {
            string code = OrderCodeGenerator.Generate();
            if (!await _enrollmentRepository.OrderCodeExistsAsync(code, ct))
            {
                return code;
            }
        }

        throw new BusinessException("Không thể sinh mã đơn hàng duy nhất.");
    }
}

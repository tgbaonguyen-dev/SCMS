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
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling.Enrollments;

public class EnrollmentService : IEnrollmentService
{
    private readonly IEnrollmentRepository _enrollmentRepository;
    private readonly IClassRepository _classRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateEnrollmentRequest> _createValidator;
    private readonly IValidator<CancelledClassChoiceRequest> _choiceValidator;
    private readonly ILogger<EnrollmentService> _logger;
    private readonly IPermissionChecker _permissionChecker;

    public EnrollmentService(
        IEnrollmentRepository enrollmentRepository,
        IClassRepository classRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateEnrollmentRequest> createValidator,
        IValidator<CancelledClassChoiceRequest> choiceValidator,
        ILogger<EnrollmentService> logger,
        IPermissionChecker? permissionChecker = null)
    {
        _enrollmentRepository = enrollmentRepository;
        _classRepository = classRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createValidator = createValidator;
        _choiceValidator = choiceValidator;
        _logger = logger;
        _permissionChecker = permissionChecker ?? AllowAllPermissionChecker.Instance;
    }

    public async Task<ClassBookingCheckDto> CheckBookingAsync(
        int classId,
        int? requestedMemberId,
        CancellationToken ct = default)
    {
        int memberId;
        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            if (requestedMemberId.HasValue && requestedMemberId.Value != _currentUser.UserId)
            {
                throw new ForbiddenException("Học viên chỉ được kiểm tra điều kiện đăng ký cho chính mình.");
            }

            memberId = _currentUser.UserId;
        }
        else
        {
            if (!requestedMemberId.HasValue)
            {
                throw new BusinessException("Vui lòng chọn học viên.");
            }

            memberId = requestedMemberId.Value;
        }

        User? member = await _enrollmentRepository.GetActiveMemberAsync(memberId, ct);
        if (member == null)
        {
            throw new NotFoundException($"Không tìm thấy học viên đang hoạt động với mã {memberId}.");
        }

        Class? cls = await _enrollmentRepository.GetClassForEnrollmentAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        var reasons = new List<string>();
        string? conflictingClassName = null;
        int seatsLeft = Math.Max(0, cls.Capacity - cls.Enrollments.Count);

        try
        {
            OrderMemberValidation.CheckEmergencyContact(member.MemberProfile);
        }
        catch (BusinessException ex)
        {
            reasons.Add(ex.Message);
        }

        if (cls.Status != ClassStatuses.Open)
        {
            reasons.Add("Lớp học hiện không ở trạng thái mở đăng ký.");
        }

        DateTime? firstSessionStart = ScheduleTimeHelper.GetFirstActiveSessionStart(cls.Sessions);
        if (!firstSessionStart.HasValue)
        {
            reasons.Add("Lớp học không còn buổi học nào khả dụng để đăng ký.");
        }
        else if (firstSessionStart.Value <= DateTime.UtcNow)
        {
            reasons.Add("Lớp học đã bắt đầu buổi đầu tiên, không thể đăng ký.");
        }

        if (seatsLeft == 0)
        {
            reasons.Add($"Lớp '{cls.Name}' đã hết chỗ.");
        }

        if (cls.Enrollments.Any(e => e.MemberId == memberId))
        {
            reasons.Add("Học viên đã đăng ký hoặc đang có đơn chờ thanh toán cho lớp này.");
        }

        IReadOnlyList<Enrollment> existingEnrollments = await _enrollmentRepository.GetMemberActiveEnrollmentsWithSessionsAsync(memberId, ct);
        Enrollment? sameSport = existingEnrollments.FirstOrDefault(e =>
            e.ClassId != cls.Id && e.Class.Course.SportId == cls.Course.SportId);
        if (sameSport != null)
        {
            conflictingClassName = sameSport.Class.Name;
            reasons.Add($"Học viên đã có lớp đang mở/đang học cùng bộ môn này ('{sameSport.Class.Name}').");
        }

        foreach (Session newSession in cls.Sessions)
        {
            bool foundOverlap = false;
            foreach (Enrollment existing in existingEnrollments)
            {
                if (existing.ClassId == cls.Id)
                {
                    continue;
                }

                if (existing.Class.Sessions.Any(s => newSession.StartsAt < s.EndsAt && newSession.EndsAt > s.StartsAt))
                {
                    conflictingClassName ??= existing.Class.Name;
                    reasons.Add($"Lịch buổi #{newSession.SeqNo} bị trùng giờ với lớp '{existing.Class.Name}' đã đăng ký.");
                    foundOverlap = true;
                    break;
                }
            }

            if (foundOverlap)
            {
                break;
            }
        }

        return new ClassBookingCheckDto
        {
            CanEnroll = reasons.Count == 0,
            SeatsLeft = seatsLeft,
            Reasons = reasons,
            ConflictingClassName = conflictingClassName
        };
    }

    public async Task<EnrollmentResultDto> EnrollAsync(CreateEnrollmentRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        int memberId;
        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            if (request.MemberId.HasValue && request.MemberId.Value != _currentUser.UserId)
            {
                throw new ForbiddenException("Học viên chỉ được đăng ký lớp cho chính mình.");
            }

            memberId = _currentUser.UserId;
        }
        else
        {
            // Staff enroll on behalf of a member, so the member must be chosen explicitly.
            if (!request.MemberId.HasValue)
            {
                throw new BusinessException("Vui lòng chọn học viên.");
            }

            memberId = request.MemberId.Value;
        }

        User? member = await _enrollmentRepository.GetActiveMemberAsync(memberId, ct);
        if (member == null)
        {
            throw new NotFoundException($"Không tìm thấy học viên đang hoạt động với mã {memberId}.");
        }

        OrderMemberValidation.CheckEmergencyContact(member.MemberProfile);
        EnrollmentResultDto result = null!;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync("schedule", innerCt);
            // Lock class first, then member (fixed order prevents deadlocks and avoids false Class.xmin 409 conflicts).
            await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:class:{request.ClassId}", innerCt);
            await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:member:{memberId}", innerCt);

            Class? cls = await _enrollmentRepository.GetClassForEnrollmentAsync(request.ClassId, innerCt);
            if (cls == null)
            {
                throw new NotFoundException($"Không tìm thấy lớp học với mã {request.ClassId}.");
            }

            if (cls.Status != ClassStatuses.Open)
            {
                throw new BusinessException("Lớp học hiện không ở trạng thái mở đăng ký.");
            }

            DateTime now = DateTime.UtcNow;
            DateTime? firstSessionStart = ScheduleTimeHelper.GetFirstActiveSessionStart(cls.Sessions);
            if (!firstSessionStart.HasValue)
            {
                throw new BusinessException("Lớp học không còn buổi học nào khả dụng để đăng ký.");
            }

            if (firstSessionStart.Value <= now)
            {
                throw new BusinessException("Lớp học đã bắt đầu buổi đầu tiên, không thể đăng ký.");
            }

            if (cls.Enrollments.Count >= cls.Capacity)
            {
                throw new ConflictException($"Lớp '{cls.Name}' đã hết chỗ.");
            }

            if (cls.Enrollments.Any(e => e.MemberId == memberId))
            {
                throw new ConflictException("Học viên đã đăng ký hoặc đang có đơn chờ thanh toán cho lớp này.");
            }

            await ValidateMemberClassRulesAsync(memberId, cls, innerCt);

            // Touch Class.UpdatedAt so PostgreSQL xmin RowVersion guards against concurrent last-seat overselling.
            cls.UpdatedAt = now;

            var enrollment = new Enrollment
            {
                ClassId = cls.Id,
                MemberId = memberId,
                CreatedBy = _currentUser.UserId,
                CreatedAt = now
            };

            Order? order = null;
            if (cls.Price == 0)
            {
                enrollment.Status = EnrollmentStatuses.Enrolled;
                enrollment.EnrolledAt = now;
                _enrollmentRepository.Add(enrollment);

                // SRS notifications table: free class enrollment sends an in-app confirmation.
                var freeClassNotification = new Notification
                {
                    UserId = memberId,
                    EventType = "FREE_CLASS_ENROLLED",
                    Title = "Đăng ký lớp miễn phí thành công",
                    Content = $"Bạn đã đăng ký thành công lớp {cls.Name}.",
                    Link = $"/member/my-classes/{cls.Id}",
                    CreatedAt = now
                };
                _enrollmentRepository.AddNotification(freeClassNotification);
            }
            else
            {
                int expiryMinutes = await _classRepository.GetSettingIntAsync("payment.order_expiry_minutes", 15, innerCt);
                string orderCode = await GenerateUniqueOrderCodeAsync(innerCt);

                enrollment.Status = EnrollmentStatuses.PendingPayment;
                order = new Order
                {
                    OrderCode = orderCode,
                    MemberId = memberId,
                    OrderType = OrderTypes.Class,
                    Enrollment = enrollment,
                    Amount = cls.Price,
                    Status = OrderStatuses.Pending,
                    ExpiresAt = now.AddMinutes(expiryMinutes),
                    CreatedBy = _currentUser.UserId,
                    CreatedAt = now
                };

                _enrollmentRepository.Add(enrollment);
                _enrollmentRepository.AddOrder(order);
            }

            if (_currentUser.RoleCode != RoleCodes.Member)
            {
                await _unitOfWork.SaveChangesAsync(innerCt);
                _enrollmentRepository.AddAuditLog(new AuditLog
                {
                    ActorId = _currentUser.UserId,
                    Action = "ENROLLMENT_CREATED_ON_BEHALF",
                    EntityType = "ENROLLMENT",
                    EntityId = enrollment.Id.ToString(CultureInfo.InvariantCulture),
                    EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
                    NewValues = JsonSerializer.Serialize(new
                    {
                        classId = cls.Id,
                        memberId,
                        status = enrollment.Status,
                        orderCode = order?.OrderCode
                    }, ScmsJsonOptions.Default),
                    CreatedAt = now
                });
            }

            await _unitOfWork.SaveChangesAsync(innerCt);

            _logger.LogInformation(
                "Created enrollment {EnrollmentId} for member {MemberId} in class {ClassId} (status={Status})",
                enrollment.Id, memberId, cls.Id, enrollment.Status);

            result = new EnrollmentResultDto
            {
                EnrollmentId = enrollment.Id,
                ClassId = cls.Id,
                ClassName = cls.Name,
                MemberId = memberId,
                Status = enrollment.Status,
                OrderId = order?.Id,
                OrderCode = order?.OrderCode,
                Amount = order?.Amount,
                ExpiresAt = order?.ExpiresAt
            };
        }, ct);

        return result;
    }

    public async Task<EnrollmentResultDto> CancelAsync(
        int id,
        CancelEnrollmentRequest request,
        CancellationToken ct = default)
    {
        if (_currentUser.RoleCode != RoleCodes.Member && _currentUser.RoleCode != RoleCodes.Manager)
        {
            throw new ForbiddenException("Chỉ học viên sở hữu đăng ký hoặc Quản lý được hủy đăng ký lớp.");
        }

        Enrollment? enrollment = await _enrollmentRepository.GetByIdForUpdateAsync(id, ct);
        if (enrollment == null)
        {
            throw new NotFoundException($"Không tìm thấy đăng ký với mã {id}.");
        }

        if (_currentUser.RoleCode == RoleCodes.Member && enrollment.MemberId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền hủy đăng ký của học viên khác.");
        }

        DateTime now = DateTime.UtcNow;
        DateTime? firstSessionStart = ScheduleTimeHelper.GetFirstActiveSessionStart(enrollment.Class.Sessions);

        if (enrollment.Status == EnrollmentStatuses.AwaitingChoice)
        {
            throw new BusinessException("Lớp đã bị hủy, vui lòng chọn phương án.");
        }

        if (enrollment.Status == EnrollmentStatuses.Enrolled &&
            (enrollment.Class.Status == ClassStatuses.Ongoing ||
             enrollment.Class.Status == ClassStatuses.Finished ||
             enrollment.Class.Status == ClassStatuses.Cancelled ||
             (firstSessionStart.HasValue && firstSessionStart.Value <= now)))
        {
            throw new BusinessException("Lớp đã khai giảng, không thể hủy đăng ký.");
        }

        if (!CanCancelEnrollment(enrollment.Status, firstSessionStart, now))
        {
            if (enrollment.Status == EnrollmentStatuses.Enrolled)
            {
                throw new BusinessException("Lớp đã khai giảng, không thể hủy đăng ký.");
            }

            throw new BusinessException($"Không thể hủy đăng ký ở trạng thái '{enrollment.Status}'.");
        }

        string previousStatus = enrollment.Status;
        if (enrollment.Status == EnrollmentStatuses.PendingPayment)
        {
            enrollment.Status = EnrollmentStatuses.Cancelled;
            enrollment.CancelledAt = now;

            foreach (Order order in enrollment.OrderEnrollments.Where(o => o.Status == OrderStatuses.Pending))
            {
                order.Status = OrderStatuses.Cancelled;
                if (!string.IsNullOrWhiteSpace(order.ProviderRef))
                {
                    order.QrCancelPending = true;
                }
            }
        }
        else
        {
            // BR-5 (updated): ENROLLED cancellation before the first session releases the seat immediately.
            // Paid enrollments (including resolved late-payment orders and transferred-in enrollments) cancelled
            // at least policy.member_cancel_refund_hours (default 24h) before the first session move to
            // AWAITING_REFUND (manual refund via Needs Action); late cancellations (< cutoff) or free classes
            // move directly to CANCELLED with no refund.
            bool hasPaidOrder = enrollment.Class.Price > 0 &&
                await _enrollmentRepository.HasRecognizedPaymentInChainAsync(enrollment.Id, ct);
            int refundMinHours = await _classRepository.GetSettingIntAsync("policy.member_cancel_refund_hours", 24, ct);
            bool eligibleForRefund = hasPaidOrder &&
                (!firstSessionStart.HasValue || firstSessionStart.Value >= now.AddHours(refundMinHours));

            enrollment.Status = eligibleForRefund
                ? EnrollmentStatuses.AwaitingRefund
                : EnrollmentStatuses.Cancelled;
            enrollment.CancelledAt = now;
        }

        if (_currentUser.RoleCode != RoleCodes.Member)
        {
            _enrollmentRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "ENROLLMENT_CANCELLED_ON_BEHALF",
                EntityType = "ENROLLMENT",
                EntityId = enrollment.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(enrollment.Class.Name),
                OldValues = JsonSerializer.Serialize(new { status = previousStatus }, ScmsJsonOptions.Default),
                NewValues = JsonSerializer.Serialize(new { status = enrollment.Status }, ScmsJsonOptions.Default),
                Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
                CreatedAt = now
            });
        }

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Cancelled enrollment {EnrollmentId}", id);

        return new EnrollmentResultDto
        {
            EnrollmentId = enrollment.Id,
            ClassId = enrollment.ClassId,
            ClassName = enrollment.Class.Name,
            MemberId = enrollment.MemberId,
            Status = enrollment.Status
        };
    }

    public async Task<EnrollmentResultDto> ChooseCancelledClassOptionAsync(
        int id,
        CancelledClassChoiceRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_choiceValidator, request, ct);

        EnrollmentResultDto result = null!;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync("schedule", innerCt);
            Enrollment? enrollment = await _enrollmentRepository.GetByIdForUpdateAsync(id, innerCt);
            if (enrollment == null)
            {
                throw new NotFoundException($"Không tìm thấy đăng ký với mã {id}.");
            }

            // Lock target class first (if transferring), then member, matching EnrollAsync lock order.
            string normalizedChoice = request.Choice.Trim().ToUpperInvariant();
            if (normalizedChoice == "TRANSFER" && request.TargetClassId.HasValue)
            {
                await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:class:{request.TargetClassId.Value}", innerCt);
            }

            await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:member:{enrollment.MemberId}", innerCt);

            // P03: Clear EF change tracker and reload after acquiring locks so concurrent choices see fresh state.
            _unitOfWork.ClearTracking();
            enrollment = await _enrollmentRepository.GetByIdForUpdateAsync(id, innerCt);
            if (enrollment == null)
            {
                throw new NotFoundException($"Không tìm thấy đăng ký với mã {id}.");
            }

            if (_currentUser.RoleCode == RoleCodes.Member && enrollment.MemberId != _currentUser.UserId)
            {
                throw new ForbiddenException("Bạn không có quyền chọn phương án cho đăng ký của người khác.");
            }

            if (_currentUser.RoleCode == RoleCodes.Receptionist)
            {
                string requiredPerm = normalizedChoice == "TRANSFER" ? "enrollment.create" : "enrollment.cancel";
                if (!await _permissionChecker.HasPermissionAsync(requiredPerm, innerCt))
                {
                    throw new ForbiddenException("Lễ tân chưa được cấp quyền thực hiện thao tác này.");
                }
            }

            DateTime now = DateTime.UtcNow;
            bool isManager = _currentUser.RoleCode == RoleCodes.Manager;

            // UC33 / BR-6: after 7 days the enrollment becomes PENDING_DECISION and only the Manager may decide.
            if (enrollment.Status == EnrollmentStatuses.PendingDecision)
            {
                if (!isManager)
                {
                    if (_currentUser.RoleCode == RoleCodes.Receptionist)
                    {
                        throw new BusinessException("Đăng ký quá hạn chọn do Quản lý xử lý.");
                    }

                    throw new BusinessException("Đăng ký này không còn chờ chọn.");
                }
            }
            else if (enrollment.Status != EnrollmentStatuses.AwaitingChoice)
            {
                throw new BusinessException(
                    $"Đăng ký này không còn chờ chọn (trạng thái hiện tại: {enrollment.Status}).");
            }

            // The daily job may not have moved an expired AWAITING_CHOICE yet; members and receptionists are still blocked.
            if (!isManager &&
                enrollment.Status == EnrollmentStatuses.AwaitingChoice &&
                enrollment.ChoiceDeadline.HasValue &&
                now > enrollment.ChoiceDeadline.Value)
            {
                throw new BusinessException("Đã quá hạn chọn phương án, vui lòng liên hệ trung tâm");
            }

            // Pay-the-difference transfer keeps the source enrollment waiting; block a second choice meanwhile.
            bool hasPendingTransfer = enrollment.OrderSourceEnrollments.Any(o =>
                o.Enrollment != null && o.Enrollment.Status == EnrollmentStatuses.PendingPayment);
            if (hasPendingTransfer)
            {
                throw new ConflictException(
                    "Đăng ký đang có yêu cầu chuyển lớp chờ thanh toán chênh lệch. Vui lòng thanh toán hoặc chờ đơn hết hạn.");
            }

            string previousStatus = enrollment.Status;
            string choice = request.Choice.Trim().ToUpperInvariant();

            if (choice == "REFUND")
            {
                enrollment.Status = EnrollmentStatuses.AwaitingRefund;
                if (_currentUser.RoleCode != RoleCodes.Member)
                {
                    _enrollmentRepository.AddAuditLog(new AuditLog
                    {
                        ActorId = _currentUser.UserId,
                        Action = isManager ? "CANCELLED_CLASS_DECISION_BY_MANAGER" : "CANCELLED_CLASS_CHOICE_ON_BEHALF",
                        EntityType = "ENROLLMENT",
                        EntityId = enrollment.Id.ToString(CultureInfo.InvariantCulture),
                        EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(enrollment.Class.Name),
                        OldValues = JsonSerializer.Serialize(new { status = previousStatus }, ScmsJsonOptions.Default),
                        NewValues = JsonSerializer.Serialize(new { choice = "REFUND", status = enrollment.Status }, ScmsJsonOptions.Default),
                        CreatedAt = now
                    });
                }

                await _unitOfWork.SaveChangesAsync(innerCt);

                result = new EnrollmentResultDto
                {
                    EnrollmentId = enrollment.Id,
                    ClassId = enrollment.ClassId,
                    ClassName = enrollment.Class.Name,
                    MemberId = enrollment.MemberId,
                    Status = enrollment.Status
                };
                return;
            }

            Class? targetClass = await _enrollmentRepository.GetClassForEnrollmentAsync(request.TargetClassId!.Value, innerCt);
            if (targetClass == null)
            {
                throw new NotFoundException($"Không tìm thấy lớp đích với mã {request.TargetClassId}.");
            }

            if (targetClass.Status != ClassStatuses.Open)
            {
                throw new BusinessException("Lớp đích không ở trạng thái mở đăng ký.");
            }

            DateTime? targetFirstSession = ScheduleTimeHelper.GetFirstActiveSessionStart(targetClass.Sessions);
            if (!targetFirstSession.HasValue)
            {
                throw new BusinessException("Lớp đích không còn buổi học nào khả dụng để chuyển sang.");
            }

            if (targetFirstSession.Value <= now)
            {
                throw new BusinessException("Lớp đích đã bắt đầu buổi đầu tiên, không thể chuyển sang.");
            }

            if (targetClass.Enrollments.Count >= targetClass.Capacity)
            {
                throw new ConflictException($"Lớp '{targetClass.Name}' đã hết chỗ.");
            }

            await ValidateMemberClassRulesAsync(enrollment.MemberId, targetClass, innerCt);

            long recognizedPaid = await _enrollmentRepository.GetRecognizedPaidAmountAsync(enrollment.Id, innerCt);
            long paidAmount = recognizedPaid > 0 ? recognizedPaid : enrollment.Class.Price;
            long priceDiff = targetClass.Price - paidAmount;
            targetClass.UpdatedAt = now;

            var transferredEnrollment = new Enrollment
            {
                ClassId = targetClass.Id,
                MemberId = enrollment.MemberId,
                CreatedBy = _currentUser.UserId,
                CreatedAt = now
            };

            Order? diffOrder = null;
            if (priceDiff <= 0)
            {
                transferredEnrollment.Status = EnrollmentStatuses.Enrolled;
                transferredEnrollment.EnrolledAt = now;
                enrollment.Status = EnrollmentStatuses.Transferred;
                enrollment.TransferredTo = transferredEnrollment;
                _enrollmentRepository.Add(transferredEnrollment);
            }
            else
            {
                int expiryMinutes = await _classRepository.GetSettingIntAsync("payment.order_expiry_minutes", 15, innerCt);
                string orderCode = await GenerateUniqueOrderCodeAsync(innerCt);

                transferredEnrollment.Status = EnrollmentStatuses.PendingPayment;
                diffOrder = new Order
                {
                    OrderCode = orderCode,
                    MemberId = enrollment.MemberId,
                    OrderType = OrderTypes.ClassDifference,
                    Enrollment = transferredEnrollment,
                    SourceEnrollmentId = enrollment.Id,
                    Amount = priceDiff,
                    Status = OrderStatuses.Pending,
                    ExpiresAt = now.AddMinutes(expiryMinutes),
                    CreatedBy = _currentUser.UserId,
                    CreatedAt = now
                };

                _enrollmentRepository.Add(transferredEnrollment);
                _enrollmentRepository.AddOrder(diffOrder);
            }

            if (_currentUser.RoleCode != RoleCodes.Member)
            {
                _enrollmentRepository.AddAuditLog(new AuditLog
                {
                    ActorId = _currentUser.UserId,
                    Action = isManager ? "CANCELLED_CLASS_DECISION_BY_MANAGER" : "CANCELLED_CLASS_CHOICE_ON_BEHALF",
                    EntityType = "ENROLLMENT",
                    EntityId = enrollment.Id.ToString(CultureInfo.InvariantCulture),
                    EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(enrollment.Class.Name),
                    OldValues = JsonSerializer.Serialize(new { status = previousStatus }, ScmsJsonOptions.Default),
                    NewValues = JsonSerializer.Serialize(new
                    {
                        choice = "TRANSFER",
                        targetClassId = targetClass.Id,
                        priceDiff,
                        status = transferredEnrollment.Status
                    }, ScmsJsonOptions.Default),
                    CreatedAt = now
                });
            }

            await _unitOfWork.SaveChangesAsync(innerCt);

            result = new EnrollmentResultDto
            {
                EnrollmentId = enrollment.Id,
                ClassId = targetClass.Id,
                ClassName = targetClass.Name,
                MemberId = enrollment.MemberId,
                Status = transferredEnrollment.Status,
                OrderId = diffOrder?.Id,
                OrderCode = diffOrder?.OrderCode,
                Amount = diffOrder?.Amount,
                ExpiresAt = diffOrder?.ExpiresAt,
                PriceDiff = priceDiff,
                TransferredToEnrollmentId = transferredEnrollment.Id
            };
        }, ct);

        return result;
    }

    public async Task<MemberDashboardDto> GetMyDashboardAsync(CancellationToken ct = default)
    {
        int memberId = _currentUser.UserId;
        DateTime now = DateTime.UtcNow;

        IReadOnlyList<Session> sessions = await _enrollmentRepository.GetMemberSessionsAsync(
            memberId, fromUtc: now, toUtc: now.AddDays(14), ct);

        SCMS.Domain.Entities.Membership? activeMembership = await _enrollmentRepository.GetMemberActiveMembershipAsync(memberId, ct);
        IReadOnlyList<Order> pendingOrders = await _enrollmentRepository.GetMemberPendingOrdersAsync(memberId, ct);
        IReadOnlyList<Enrollment> awaitingChoices = await _enrollmentRepository.GetMemberAwaitingChoiceEnrollmentsAsync(memberId, ct);
        int refundHours = await _classRepository.GetSettingIntAsync("policy.member_cancel_refund_hours", 24, ct);
        IReadOnlyDictionary<int, DateTime> firstSessionStarts = await _enrollmentRepository.GetFirstActiveSessionStartsAsync(
            sessions.Select(s => s.ClassId).Distinct().ToList(), ct);

        CultureInfo viCulture = CultureInfo.GetCultureInfo("vi-VN");
        var todos = new List<MemberTodoItemDto>();
        foreach (Order order in pendingOrders)
        {
            todos.Add(new MemberTodoItemDto
            {
                Type = "PENDING_ORDER",
                Title = $"Thanh toán đơn {order.OrderCode} ({order.Amount.ToString("N0", viCulture)} ₫)",
                ReferenceId = order.Id,
                Deadline = order.ExpiresAt
            });
        }

        foreach (Enrollment e in awaitingChoices)
        {
            long recognizedPaid = await _enrollmentRepository.GetRecognizedPaidAmountAsync(e.Id, ct);
            long paidAmount = recognizedPaid > 0 ? recognizedPaid : e.Class.Price;
            todos.Add(new MemberTodoItemDto
            {
                Type = "CANCELLED_CLASS_CHOICE",
                Title = $"Chọn chuyển lớp hoặc hoàn tiền cho lớp '{e.Class.Name}'",
                ReferenceId = e.Id,
                Deadline = e.ChoiceDeadline,
                ClassId = e.ClassId,
                ClassName = e.Class.Name,
                SportName = e.Class.Course?.Sport?.Name,
                PaidAmountVnd = paidAmount,
                CancelledReason = e.Class.CancelReason
            });
        }

        int reviewDays = await _classRepository.GetSettingIntAsync("training.review_window_days", 14, ct);
        foreach (Class courseClass in await _enrollmentRepository.GetUnreviewedClassesAsync(memberId, ct))
        {
            DateTime deadline = ScheduleTimeHelper.ReviewDeadline(courseClass, reviewDays);
            if (deadline >= now)
            {
                todos.Add(new MemberTodoItemDto
                {
                    Type = "CLASS_REVIEW",
                    Title = $"Đánh giá lớp {courseClass.Name}",
                    ClassId = courseClass.Id,
                    ReferenceId = courseClass.Id,
                    Deadline = deadline
                });
            }
        }

        return new MemberDashboardDto
        {
            UpcomingSessions = sessions
                .Where(s => s.Status == SessionStatuses.Scheduled)
                .Take(10)
                .Select(s => MapMemberSession(s, now, firstSessionStarts, refundHours, null))
                .ToList(),
            ActiveMembership = activeMembership == null
                ? null
                : new MemberActiveMembershipSummaryDto
                {
                    MembershipId = activeMembership.Id,
                    PlanName = activeMembership.Plan.Name,
                    StartDate = activeMembership.StartDate,
                    EndDate = activeMembership.EndDate,
                    Status = activeMembership.Status
                },
            PendingOrders = pendingOrders.Select(MapPendingOrder).ToList(),
            TodoItems = todos
        };
    }

    public async Task<MemberScheduleResponse> GetMyScheduleAsync(
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default)
    {
        int memberId = _currentUser.UserId;
        DateTime? fromUtc = fromDate.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(fromDate.Value) : null;
        DateTime? toUtc = toDate.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(toDate.Value) : null;
        DateTime now = DateTime.UtcNow;

        IReadOnlyList<Session> sessions = await _enrollmentRepository.GetMemberSessionsAsync(memberId, fromUtc, toUtc, ct);
        IReadOnlyList<Order> pendingOrders = await _enrollmentRepository.GetMemberPendingOrdersAsync(memberId, ct);
        int refundHours = await _classRepository.GetSettingIntAsync("policy.member_cancel_refund_hours", 24, ct);
        IReadOnlyDictionary<int, DateTime> firstSessionStarts = await _enrollmentRepository.GetFirstActiveSessionStartsAsync(
            sessions.Select(s => s.ClassId).Distinct().ToList(), ct);

        var amounts = new Dictionary<int, long>();
        foreach (Session session in sessions.DistinctBy(s => s.ClassId))
        {
            Enrollment? enrollment = session.Class.Enrollments.FirstOrDefault(e => e.Status == EnrollmentStatuses.Enrolled);
            if (enrollment == null || session.Class.Price <= 0 ||
                !firstSessionStarts.TryGetValue(session.ClassId, out DateTime first) || first <= now)
            {
                continue;
            }

            amounts[session.ClassId] = await _enrollmentRepository.GetRecognizedPaidAmountAsync(enrollment.Id, ct);
        }

        return new MemberScheduleResponse
        {
            Sessions = sessions.Select(s => MapMemberSession(s, now, firstSessionStarts, refundHours,
                amounts.TryGetValue(s.ClassId, out long amount) ? amount : null)).ToList(),
            PendingOrders = pendingOrders.Select(MapPendingOrder).ToList()
        };
    }

    public async Task<IReadOnlyList<SessionCalendarItemDto>> GetMyCoachScheduleAsync(
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default)
    {
        int coachId = _currentUser.UserId;
        DateTime? fromUtc = fromDate.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(fromDate.Value) : null;
        DateTime? toUtc = toDate.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(toDate.Value) : null;

        IReadOnlyList<Session> sessions = await _enrollmentRepository.GetCoachSessionsAsync(coachId, fromUtc, toUtc, ct);
        return sessions.Select(SessionCalendarItemDto.From).ToList();
    }

    private async Task ValidateMemberClassRulesAsync(int memberId, Class targetClass, CancellationToken ct)
    {
        IReadOnlyList<Enrollment> existingEnrollments = await _enrollmentRepository
            .GetMemberActiveEnrollmentsWithSessionsAsync(memberId, ct);

        // BR-9: a member cannot concurrently enroll in two active classes of the same sport.
        Enrollment? sameSport = existingEnrollments
            .FirstOrDefault(e => e.Class.Course.SportId == targetClass.Course.SportId);
        if (sameSport != null)
        {
            throw new ConflictException(
                $"Học viên đã có lớp đang mở/đang học cùng bộ môn này ('{sameSport.Class.Name}').");
        }

        // BR-2: a member cannot enroll in classes with overlapping scheduled sessions.
        foreach (Session newSession in targetClass.Sessions)
        {
            foreach (Enrollment existing in existingEnrollments)
            {
                bool overlaps = existing.Class.Sessions.Any(s =>
                    newSession.StartsAt < s.EndsAt && newSession.EndsAt > s.StartsAt);
                if (overlaps)
                {
                    throw new ConflictException(
                        $"Lịch buổi #{newSession.SeqNo} bị trùng giờ với lớp '{existing.Class.Name}' đã đăng ký.");
                }
            }
        }
    }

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

        throw new BusinessException("Không thể sinh mã đơn hàng duy nhất. Vui lòng thử lại.");
    }

    private static MemberScheduleSessionDto MapMemberSession(
        Session s,
        DateTime now,
        IReadOnlyDictionary<int, DateTime> firstSessionStarts, int refundHours, long? recognizedAmount)
    {
        // The repository loads only this member's enrollments; the ENROLLED one is the active one.
        Enrollment? enrollment = s.Class.Enrollments.FirstOrDefault(e => e.Status == EnrollmentStatuses.Enrolled);
        DateTime? firstSessionStart = null;
        if (firstSessionStarts.TryGetValue(s.ClassId, out DateTime start))
        {
            firstSessionStart = start;
        }

        return new MemberScheduleSessionDto
        {
            SessionId = s.Id,
            ClassId = s.ClassId,
            ClassName = s.Class.Name,
            SportName = s.Class.Course?.Sport?.Name ?? string.Empty,
            SeqNo = s.SeqNo,
            StartsAt = s.StartsAt,
            EndsAt = s.EndsAt,
            RoomName = s.Room?.Name ?? string.Empty,
            CoachName = s.Coach?.FullName ?? string.Empty,
            ClassStatus = s.Class.Status,
            Status = s.Status,
            EnrollmentId = enrollment?.Id,
            RecognizedAmount = recognizedAmount,
            RefundDeadline = s.Class.Price > 0 ? firstSessionStart?.AddHours(-refundHours) : null,
            CanCancel = enrollment != null && CanCancelEnrollment(enrollment.Status, firstSessionStart, now)
        };
    }

    /// <summary>
    /// UC28 / FR-2.12: one rule for both the cancel action and the CanCancel flag shown to the member.
    /// PENDING_PAYMENT can be cancelled any time; ENROLLED only before the first non-cancelled session starts (UTC).
    /// </summary>
    public static bool CanCancelEnrollment(string status, DateTime? firstSessionStartUtc, DateTime nowUtc)
    {
        if (status == EnrollmentStatuses.PendingPayment)
        {
            return true;
        }

        if (status == EnrollmentStatuses.Enrolled)
        {
            if (!firstSessionStartUtc.HasValue)
            {
                return true;
            }

            return firstSessionStartUtc.Value > nowUtc;
        }

        return false;
    }

    private static MemberPendingOrderDto MapPendingOrder(Order o)
    {
        string targetName = o.Enrollment?.Class?.Name
            ?? o.Membership?.Plan?.Name
            ?? o.OrderType;

        return new MemberPendingOrderDto
        {
            EnrollmentId = o.EnrollmentId,
            OrderId = o.Id,
            OrderCode = o.OrderCode,
            OrderType = o.OrderType,
            Amount = o.Amount,
            ExpiresAt = o.ExpiresAt,
            TargetName = targetName
        };
    }
}

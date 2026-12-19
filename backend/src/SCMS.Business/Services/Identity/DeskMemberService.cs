using System.Text.Json;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public sealed class DeskMemberService
{
    private readonly AccountRepository _accounts;
    private readonly SessionRepository _sessions;
    private readonly IActivationGuideDelivery _activationGuide;
    private readonly IPermissionChecker _permissions;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _actor;
    private readonly TimeProvider _clock;

    public DeskMemberService(
        AccountRepository accounts,
        SessionRepository sessions,
        IActivationGuideDelivery activationGuide,
        IPermissionChecker permissions,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor actor,
        TimeProvider clock)
    {
        _accounts = accounts;
        _sessions = sessions;
        _activationGuide = activationGuide;
        _permissions = permissions;
        _unitOfWork = unitOfWork;
        _actor = actor;
        _clock = clock;
    }

    public async Task<DeskMemberDto> RegisterAsync(RegisterDeskMemberRequest request, CancellationToken ct)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        AuthInputValidator.Validate(request, DateOnly.FromDateTime(now.AddHours(7)));
        string email = AuthInputValidator.NormalizeEmail(request.Email!);
        User user;
        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            await _accounts.LockEmailAsync(email, ct);
            var existing = await _accounts.GetByEmailForUpdateAsync(email, ct);
            short role = await _accounts.GetMemberRoleIdAsync(ct);
            if (existing != null)
            {
                throw new DuplicateMemberEmailException(existing.RoleId == role ? existing.Id : null);
            }

            string code = await MemberCodeAllocator.AllocateAsync(_accounts, ct);
            user = new User
            {
                Email = email,
                FullName = request.FullName!.Trim(),
                Phone = Optional(request.Phone),
                Status = AccountStatusCodes.PendingActivation,
                CreatedBy = _actor.UserId,
                RoleId = role,
                MemberProfile = new MemberProfile
                {
                    MemberCode = code,
                    DateOfBirth = request.DateOfBirth!.Value,
                    Gender = request.Gender!.Trim().ToUpperInvariant(),
                    EmergencyContactName = Optional(request.EmergencyContactName),
                    EmergencyContactPhone = Optional(request.EmergencyContactPhone)
                }
            };
            _accounts.Add(user);
            _accounts.AddAuditLog(new AuditLog
            {
                ActorId = _actor.UserId,
                Action = "MEMBER_REGISTER_ON_BEHALF",
                EntityType = "Member",
                EntityCode = code,
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(CancellationToken.None);
        }

        await _activationGuide.SendAsync(user.Id, email, CancellationToken.None);
        return new DeskMemberDto(user.Id, user.MemberProfile!.MemberCode, user.FullName, email, user.Phone, user.Status);
    }

    public async Task<PagedResult<DeskMemberDto>> SearchAsync(string? search, string? membershipStatus, int? classId,
        string? status, int? page, int? pageSize, CancellationToken ct)
    {
        string term = search?.Trim().ToLowerInvariant() ?? "";
        if (term.Length > 100)
        {
            throw new ValidationException("Từ khóa tìm kiếm không được vượt quá 100 ký tự.");
        }

        var (number, size) = PaginationParams.Normalize(page, pageSize);
        var result = await _accounts.SearchMembersAsync(term, membershipStatus?.Trim().ToUpperInvariant(), classId,
            status?.Trim().ToUpperInvariant(), number, size, ct);
        var members = result.Items.Select(row => new DeskMemberDto(row.Id, row.MemberCode, row.FullName,
            row.Email, row.Phone, row.Status, row.MembershipStatus, row.MembershipEndDate, row.ActiveClassCount,
            _actor.RoleCode == RoleCodes.Manager ? row.HasDeclaration : null)).ToList();
        return new PagedResult<DeskMemberDto>(members, number, size, result.Total);
    }

    public async Task<ManagedMemberDetailDto> GetDetailAsync(int id, CancellationToken ct = default)
    {
        MemberDetailRow detail = await _accounts.GetMemberDetailAsync(id, ScheduleTimeHelper.TodayVietnam(), ct)
            ?? throw new NotFoundException("Không tìm thấy hồ sơ thành viên.");

        bool isManager = _actor.RoleCode == RoleCodes.Manager;
        // UC11 rule 5 (FR-4.8): Receptionist cannot see or edit injury notes.
        bool canViewInjury = isManager;
        bool canViewHealth = isManager || await _permissions.HasPermissionAsync("health.view", ct);

        var settings = await _accounts.GetSettingsAsync(ct);
        int hours = int.TryParse(settings.GetValueOrDefault("policy.member_cancel_refund_hours"), out int value) ? value : 24;
        int cap = int.TryParse(settings.GetValueOrDefault("membership.max_remaining_days"), out int limit) ? limit : 180;
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        int remaining = detail.MembershipEndDate is DateOnly end ? Math.Max(0, end.DayNumber - today.DayNumber + 1) : 0;
        return ToDetailDto(detail, canViewInjury, canViewHealth, hours, Math.Max(0, cap - remaining));
    }

    public async Task<ManagedMemberDetailDto> UpdateAsync(
        int id, UpdateManagedMemberRequest request, CancellationToken ct = default)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        AuthInputValidator.Validate(request, DateOnly.FromDateTime(now.AddHours(7)));

        bool isManager = _actor.RoleCode == RoleCodes.Manager;

        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            User user = await RequireMemberForUpdateAsync(id, ct);
            MemberProfile profile = user.MemberProfile!;

            string oldValues = JsonSerializer.Serialize(new
            {
                fullName = user.FullName,
                phone = user.Phone,
                dateOfBirth = profile.DateOfBirth,
                gender = profile.Gender,
                avatarUrl = profile.AvatarUrl,
                trainingGoal = profile.TrainingGoal,
                injuryNote = isManager ? profile.InjuryNote : null,
                emergencyContactName = profile.EmergencyContactName,
                emergencyContactPhone = profile.EmergencyContactPhone
            });

            user.FullName = request.FullName!.Trim();
            user.Phone = Optional(request.Phone);
            user.UpdatedAt = now;

            profile.DateOfBirth = request.DateOfBirth!.Value;
            profile.Gender = request.Gender!.Trim().ToUpperInvariant();
            if (request.AvatarUrl is not null)
            {
                profile.AvatarUrl = Optional(request.AvatarUrl);
            }

            profile.TrainingGoal = Optional(request.TrainingGoal);
            profile.EmergencyContactName = Optional(request.EmergencyContactName);
            profile.EmergencyContactPhone = Optional(request.EmergencyContactPhone);

            // UC11 rule 5 (FR-4.8): Receptionist cannot modify injury notes.
            if (isManager && request.InjuryNotes is not null)
            {
                profile.InjuryNote = Optional(request.InjuryNotes);
            }

            profile.UpdatedAt = now;

            _accounts.AddAuditLog(new AuditLog
            {
                ActorId = _actor.UserId,
                Action = "MEMBER_UPDATED",
                EntityType = "Member",
                EntityId = user.Id.ToString(),
                EntityCode = profile.MemberCode,
                OldValues = oldValues,
                NewValues = JsonSerializer.Serialize(new
                {
                    fullName = user.FullName,
                    phone = user.Phone,
                    dateOfBirth = profile.DateOfBirth,
                    gender = profile.Gender,
                    avatarUrl = profile.AvatarUrl,
                    trainingGoal = profile.TrainingGoal,
                    injuryNote = isManager ? profile.InjuryNote : null,
                    emergencyContactName = profile.EmergencyContactName,
                    emergencyContactPhone = profile.EmergencyContactPhone
                }),
                CreatedAt = now
            });

            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(CancellationToken.None);
        }

        return await GetDetailAsync(id, ct);
    }

    public async Task<DeskMemberDto> LockAsync(int id, AccountReasonRequest request, CancellationToken ct = default)
    {
        string reason = AuthInputValidator.ValidateRequiredReason(request?.Reason);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        User user = await RequireMemberForUpdateAsync(id, ct);
        if (user.Status != AccountStatusCodes.Active)
        {
            throw new BusinessException("Chỉ có thể khóa tài khoản đang hoạt động.", "ACCOUNT_NOT_ACTIVE");
        }

        user.Status = AccountStatusCodes.Locked;
        user.LockReason = reason;
        user.UpdatedAt = now;

        // NFR-14: revoke all active sessions; memberships & enrollments remain intact (FR-1.15).
        await _sessions.RevokeActiveAsync(user.Id, null, now, ct);

        _accounts.AddAuditLog(new AuditLog
        {
            ActorId = _actor.UserId,
            Action = "MEMBER_LOCKED",
            EntityType = "Member",
            EntityId = user.Id.ToString(),
            EntityCode = user.MemberProfile?.MemberCode,
            OldValues = JsonSerializer.Serialize(new { status = AccountStatusCodes.Active }),
            NewValues = JsonSerializer.Serialize(new { status = AccountStatusCodes.Locked }),
            Reason = reason,
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);
        await transaction.CommitAsync(CancellationToken.None);

        return new DeskMemberDto(
            user.Id, user.MemberProfile!.MemberCode, user.FullName, user.Email, user.Phone, user.Status);
    }

    public async Task<DeskMemberDto> UnlockAsync(int id, AccountReasonRequest request, CancellationToken ct = default)
    {
        // UC11 rule 1 (FR-1.15): unlocking a member account requires a reason (5-500 chars).
        string reason = AuthInputValidator.ValidateRequiredReason(request?.Reason);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        User user = await RequireMemberForUpdateAsync(id, ct);
        if (user.Status != AccountStatusCodes.Locked)
        {
            throw new BusinessException("Tài khoản không ở trạng thái bị khóa.", "ACCOUNT_NOT_LOCKED");
        }

        user.Status = AccountStatusCodes.Active;
        user.LockReason = null;
        user.FailedLoginCount = 0;
        user.LoginLockedUntil = null;
        user.UpdatedAt = now;

        _accounts.AddAuditLog(new AuditLog
        {
            ActorId = _actor.UserId,
            Action = "MEMBER_UNLOCKED",
            EntityType = "Member",
            EntityId = user.Id.ToString(),
            EntityCode = user.MemberProfile?.MemberCode,
            OldValues = JsonSerializer.Serialize(new { status = AccountStatusCodes.Locked }),
            NewValues = JsonSerializer.Serialize(new { status = AccountStatusCodes.Active }),
            Reason = reason,
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);
        await transaction.CommitAsync(CancellationToken.None);

        return new DeskMemberDto(
            user.Id, user.MemberProfile!.MemberCode, user.FullName, user.Email, user.Phone, user.Status);
    }

    private async Task<User> RequireMemberForUpdateAsync(int id, CancellationToken ct)
    {
        User? user = await _accounts.GetByIdWithDetailsForUpdateAsync(id, ct);
        if (user is null || user.Role.Code != RoleCodes.Member || user.MemberProfile is null)
        {
            throw new NotFoundException("Không tìm thấy hồ sơ thành viên.");
        }

        return user;
    }

    private static ManagedMemberDetailDto ToDetailDto(MemberDetailRow row, bool canViewInjury, bool canViewHealth, int refundHours, int maxPurchaseDays)
    {
        List<bool?>? healthDeclaration = null;
        if (canViewHealth && !string.IsNullOrWhiteSpace(row.HealthAnswers))
        {
            healthDeclaration = JsonSerializer.Deserialize<List<bool?>>(row.HealthAnswers);
        }

        return new ManagedMemberDetailDto(
            row.Id,
            row.MemberCode,
            row.Email,
            row.FullName,
            row.Phone,
            row.Status,
            row.LockReason,
            row.DateOfBirth,
            row.Gender,
            row.AvatarUrl,
            row.TrainingGoal,
            canViewInjury ? row.InjuryNote : null,
            healthDeclaration,
            canViewHealth && row.HasHealthFlag,
            canViewHealth ? row.HealthNote : null,
            canViewHealth ? row.HealthDeclaredAt : null,
            row.EmergencyContactName,
            row.EmergencyContactPhone,
            row.AiConsent,
            row.MembershipStatus,
            row.MembershipEndDate,
            row.ActiveClasses.Count,
            row.ActiveClasses.Select(c => new ManagedMemberActiveClassDto(c.Id, c.Name, c.EnrollmentId,
                c.FirstStart, c.PaidClass ? c.FirstStart?.AddHours(-refundHours) : null)).ToList(),
            maxPurchaseDays,
            row.Status != AccountStatusCodes.Locked && (row.HasActiveMembership || row.ActiveClasses.Count > 0),
            row.CurrentMembershipId);
    }

    private static string? Optional(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}

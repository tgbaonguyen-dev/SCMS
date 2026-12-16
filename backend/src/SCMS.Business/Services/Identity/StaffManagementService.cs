using System.Security.Cryptography;
using System.Text.Json;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public sealed class StaffManagementService
{
    private const string _upperChars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string _lowerChars = "abcdefghijkmnopqrstuvwxyz";
    private const string _digitChars = "23456789";
    private const string _allTempChars = _upperChars + _lowerChars + _digitChars;

    private readonly AccountRepository _accounts;
    private readonly SessionRepository _sessions;
    private readonly AuthPasswordHasher _hasher;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _actor;
    private readonly TimeProvider _clock;

    public StaffManagementService(
        AccountRepository accounts,
        SessionRepository sessions,
        AuthPasswordHasher hasher,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor actor,
        TimeProvider clock)
    {
        _accounts = accounts;
        _sessions = sessions;
        _hasher = hasher;
        _unitOfWork = unitOfWork;
        _actor = actor;
        _clock = clock;
    }

    public async Task<PagedResult<StaffDirectoryItemDto>> SearchAsync(
        string? roleCode, string? status, string? search, int? page, int? pageSize, CancellationToken ct = default)
    {
        string? normalizedRole = string.IsNullOrWhiteSpace(roleCode) ? null : roleCode.Trim().ToUpperInvariant();
        if (normalizedRole is not null && normalizedRole is not (RoleCodes.Coach or RoleCodes.Receptionist or RoleCodes.Manager))
        {
            throw new ValidationException("Vai trò lọc không hợp lệ.");
        }

        string? normalizedStatus = string.IsNullOrWhiteSpace(status) ? null : status.Trim().ToUpperInvariant();
        if (normalizedStatus is not null && normalizedStatus is not (AccountStatusCodes.Active or AccountStatusCodes.Locked))
        {
            throw new ValidationException("Trạng thái lọc không hợp lệ.");
        }

        string term = search?.Trim().ToLowerInvariant() ?? string.Empty;
        if (term.Length > 100)
        {
            throw new ValidationException("Từ khóa tìm kiếm tối đa 100 ký tự.");
        }

        var (number, size) = PaginationParams.Normalize(page, pageSize);
        var result = await _accounts.SearchStaffAsync(normalizedRole, normalizedStatus, term, number, size, ct);
        var items = result.Items.Select(ToDto).ToList();
        return new PagedResult<StaffDirectoryItemDto>(items, number, size, result.Total);
    }

    public async Task<StaffTemporaryPasswordResponse> CreateAsync(CreateStaffRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string email = AuthInputValidator.NormalizeEmail(request.Email!);
        string roleCode = request.RoleCode!.Trim().ToUpperInvariant();
        string fullName = request.FullName!.Trim();
        string? phone = Optional(request.Phone);
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        string temporaryPassword = GenerateTemporaryPassword();

        User user;
        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            await _accounts.LockEmailAsync(email, ct);
            var existing = await _accounts.GetByEmailForUpdateAsync(email, ct);
            if (existing is not null)
            {
                throw new ConflictException("Email đã được đăng ký.", "DUPLICATE_EMAIL");
            }

            short roleId = await _accounts.GetRoleIdByCodeAsync(roleCode, ct);
            user = new User
            {
                Email = email,
                FullName = fullName,
                Phone = phone,
                RoleId = roleId,
                Status = AccountStatusCodes.Active,
                MustChangePassword = true,
                CreatedBy = _actor.UserId,
                CreatedAt = now,
                UpdatedAt = now
            };
            user.PasswordHash = _hasher.Hash(user, temporaryPassword);

            if (roleCode == RoleCodes.Coach)
            {
                user.CoachProfile = new CoachProfile
                {
                    UpdatedAt = now
                };
            }

            user.TeachingSports = await ResolveSportsAsync(roleCode, request.SportIds, [], ct);
            _accounts.Add(user);
            await _unitOfWork.SaveChangesAsync(ct);

            _accounts.AddAuditLog(new AuditLog
            {
                ActorId = _actor.UserId,
                Action = "STAFF_CREATED",
                EntityType = "User",
                EntityId = user.Id.ToString(),
                NewValues = JsonSerializer.Serialize(new { email, fullName, phone, roleCode, request.SportIds }),
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(CancellationToken.None);
        }

        StaffLookupRow row = await _accounts.GetStaffRowByIdAsync(user.Id, ct)
            ?? throw new NotFoundException("Không tìm thấy nhân sự vừa tạo.");
        return new StaffTemporaryPasswordResponse(ToDto(row), temporaryPassword);
    }

    public async Task<StaffDirectoryItemDto> UpdateAsync(int id, UpdateStaffRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string fullName = request.FullName!.Trim();
        string? phone = Optional(request.Phone);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            User user = await RequireStaffForUpdateAsync(id, ct);
            await _accounts.LoadTeachingSportsAsync(user, ct);
            int[] previous = user.TeachingSports.Select(s => s.Id).ToArray();
            string oldValues = JsonSerializer.Serialize(new { fullName = user.FullName, phone = user.Phone, sportIds = previous });
            if (request.SportIds != null)
            {
                int[] removed = previous.Except(request.SportIds).ToArray();
                if (removed.Length > 0 && await _accounts.HasTeachingAssignmentAsync(id, removed, now, ct))
                {
                    throw new ConflictException("HLV vẫn có lớp hoặc buổi dạy thuộc môn này. Hãy đổi phân công trước khi gỡ môn.");
                }
                user.TeachingSports = await ResolveSportsAsync(user.Role.Code, request.SportIds, previous, ct);
            }

            user.FullName = fullName;
            user.Phone = phone;
            user.UpdatedAt = now;

            _accounts.AddAuditLog(new AuditLog
            {
                ActorId = _actor.UserId,
                Action = "STAFF_UPDATED",
                EntityType = "User",
                EntityId = user.Id.ToString(),
                OldValues = oldValues,
                NewValues = JsonSerializer.Serialize(new { fullName, phone, sportIds = request.SportIds ?? previous }),
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(CancellationToken.None);
        }

        StaffLookupRow row = await _accounts.GetStaffRowByIdAsync(id, ct)
            ?? throw new NotFoundException("Không tìm thấy nhân sự.");
        return ToDto(row);
    }

    public async Task<StaffDirectoryItemDto> LockAsync(int id, AccountReasonRequest request, CancellationToken ct = default)
    {
        string reason = AuthInputValidator.ValidateRequiredReason(request?.Reason);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        if (id == _actor.UserId)
        {
            throw new BusinessException("Bạn không thể tự khóa tài khoản của mình.", "SELF_LOCK_FORBIDDEN");
        }

        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            await _accounts.LockManagerRoleAsync(ct);
            User user = await RequireStaffForUpdateAsync(id, ct);

            if (user.Status != AccountStatusCodes.Active)
            {
                throw new BusinessException("Chỉ có thể khóa tài khoản đang hoạt động.", "ACCOUNT_NOT_ACTIVE");
            }

            if (user.Role.Code == RoleCodes.Manager)
            {
                int activeManagers = await _accounts.CountActiveManagersAsync(ct);
                if (activeManagers <= 1)
                {
                    throw new BusinessException("Hệ thống cần ít nhất một Quản lý hoạt động.", "LAST_ACTIVE_MANAGER");
                }
            }

            if (user.Role.Code == RoleCodes.Coach)
            {
                List<UpcomingCoachSessionRow> upcoming = await _accounts.GetUpcomingCoachSessionsAsync(id, now, ct);
                if (upcoming.Count > 0)
                {
                    string sampleClasses = string.Join(", ", upcoming.Select(s => s.ClassName).Distinct().Take(3));
                    throw new ConflictException(
                        $"Huấn luyện viên còn {upcoming.Count} buổi chưa diễn ra ({sampleClasses}). Vui lòng đổi Huấn luyện viên hoặc gán dạy thay trước khi khóa.",
                        "COACH_HAS_UPCOMING_SESSIONS");
                }
            }

            string oldStatus = user.Status;
            user.Status = AccountStatusCodes.Locked;
            user.LockReason = reason;
            user.UpdatedAt = now;

            await _sessions.RevokeActiveAsync(user.Id, null, now, ct);
            _accounts.AddAuditLog(new AuditLog
            {
                ActorId = _actor.UserId,
                Action = "STAFF_LOCKED",
                EntityType = "User",
                EntityId = user.Id.ToString(),
                OldValues = JsonSerializer.Serialize(new { status = oldStatus }),
                NewValues = JsonSerializer.Serialize(new { status = AccountStatusCodes.Locked }),
                Reason = reason,
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(CancellationToken.None);
        }

        StaffLookupRow row = await _accounts.GetStaffRowByIdAsync(id, ct)
            ?? throw new NotFoundException("Không tìm thấy nhân sự.");
        return ToDto(row);
    }

    public async Task<StaffDirectoryItemDto> UnlockAsync(
        int id, AccountOptionalReasonRequest? request, CancellationToken ct = default)
    {
        string? reason = AuthInputValidator.ValidateOptionalReason(request?.Reason);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            User user = await RequireStaffForUpdateAsync(id, ct);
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
                Action = "STAFF_UNLOCKED",
                EntityType = "User",
                EntityId = user.Id.ToString(),
                OldValues = JsonSerializer.Serialize(new { status = AccountStatusCodes.Locked }),
                NewValues = JsonSerializer.Serialize(new { status = AccountStatusCodes.Active }),
                Reason = reason,
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(CancellationToken.None);
        }

        StaffLookupRow row = await _accounts.GetStaffRowByIdAsync(id, ct)
            ?? throw new NotFoundException("Không tìm thấy nhân sự.");
        return ToDto(row);
    }

    public async Task<StaffTemporaryPasswordResponse> ResetPasswordAsync(int id, CancellationToken ct = default)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        string temporaryPassword = GenerateTemporaryPassword();

        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            User user = await RequireStaffForUpdateAsync(id, ct);
            user.PasswordHash = _hasher.Hash(user, temporaryPassword);
            user.MustChangePassword = true;
            user.FailedLoginCount = 0;
            user.LoginLockedUntil = null;
            user.UpdatedAt = now;

            await _sessions.RevokeActiveAsync(user.Id, null, now, ct);
            _accounts.AddAuditLog(new AuditLog
            {
                ActorId = _actor.UserId,
                Action = "STAFF_PASSWORD_RESET",
                EntityType = "User",
                EntityId = user.Id.ToString(),
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(CancellationToken.None);
        }

        StaffLookupRow row = await _accounts.GetStaffRowByIdAsync(id, ct)
            ?? throw new NotFoundException("Không tìm thấy nhân sự.");
        return new StaffTemporaryPasswordResponse(ToDto(row), temporaryPassword);
    }

    private async Task<List<Sport>> ResolveSportsAsync(string role, int[]? ids, int[] previous, CancellationToken ct)
    {
        if (ids == null || ids.Length == 0)
        {
            return [];
        }
        if (role != RoleCodes.Coach)
        {
            throw new ValidationException("Chỉ gán bộ môn cho huấn luyện viên.");
        }
        List<Sport> sports = await _accounts.GetTeachingSportsAsync(ids, ct);
        if (sports.Count != ids.Length || sports.Any(s => s.Status != "ACTIVE" && !previous.Contains(s.Id)))
        {
            throw new ValidationException("Bộ môn bị trùng, không tồn tại hoặc đã ngừng hoạt động.");
        }
        return sports;
    }

    private async Task<User> RequireStaffForUpdateAsync(int id, CancellationToken ct)
    {
        User? user = await _accounts.GetByIdWithDetailsForUpdateAsync(id, ct);
        if (user is null || user.Role.Code is not (RoleCodes.Coach or RoleCodes.Receptionist or RoleCodes.Manager))
        {
            throw new NotFoundException("Không tìm thấy tài khoản nhân sự.");
        }

        return user;
    }

    private static StaffDirectoryItemDto ToDto(StaffLookupRow row)
    {
        string? assignment = row.RoleCode == RoleCodes.Coach && row.ActiveClassCount > 0
            ? $"{row.ActiveClassCount} lớp đang phụ trách"
            : null;
        return new StaffDirectoryItemDto(
            row.Id,
            row.FullName,
            row.Email,
            row.Phone,
            row.RoleCode,
            row.Status,
            row.MustChangePassword,
            row.LockReason,
            row.Specialty,
            row.SportIds,
            assignment,
            row.CreatedAt);
    }

    private static string GenerateTemporaryPassword()
    {
        Span<char> chars = stackalloc char[12];
        chars[0] = _upperChars[RandomNumberGenerator.GetInt32(_upperChars.Length)];
        chars[1] = _lowerChars[RandomNumberGenerator.GetInt32(_lowerChars.Length)];
        chars[2] = _digitChars[RandomNumberGenerator.GetInt32(_digitChars.Length)];
        for (int i = 3; i < chars.Length; i++)
        {
            chars[i] = _allTempChars[RandomNumberGenerator.GetInt32(_allTempChars.Length)];
        }

        // Fisher-Yates shuffle using cryptographic RNG
        for (int i = chars.Length - 1; i > 0; i--)
        {
            int j = RandomNumberGenerator.GetInt32(i + 1);
            (chars[i], chars[j]) = (chars[j], chars[i]);
        }

        return new string(chars);
    }

    private static string? Optional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public sealed class DeskMemberService
{
    private readonly AccountRepository _accounts;
    private readonly EmailOtpService _otp;
    private readonly IEmailSender _emailSender;
    private readonly AuthPasswordHasher _passwords;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _actor;
    private readonly TimeProvider _clock;

    public DeskMemberService(AccountRepository accounts, EmailOtpService otp, AuthPasswordHasher passwords, IEmailSender emailSender,
        IUnitOfWork unitOfWork, ICurrentUserAccessor actor, TimeProvider clock)
    {
        _accounts = accounts;
        _otp = otp;
        _passwords = passwords;
        _emailSender = emailSender;
        _unitOfWork = unitOfWork;
        _actor = actor;
        _clock = clock;
    }

    public async Task<DeskMemberDto> RegisterAsync(RegisterDeskMemberRequest request, CancellationToken ct)
    {
        await RequirePermissionAsync("member.register", ct);
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        AuthInputValidator.Validate(request, DateOnly.FromDateTime(now.AddHours(7)));
        string email = AuthInputValidator.NormalizeEmail(request.Email!);
        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        var proof = await _otp.GetVerifiedForUpdateAsync(request.VerificationToken!, OtpPurpose.Register, ct);
        if (proof.Email != email)
        {
            throw EmailOtpService.InvalidProof();
        }

        var existing = await _accounts.GetByEmailForUpdateAsync(email, ct);
        short role = await _accounts.GetMemberRoleIdAsync(ct);
        if (existing != null)
        {
            throw new DuplicateMemberEmailException(existing.RoleId == role ? existing.Id : null);
        }

        string code = await MemberCodeAllocator.AllocateAsync(_accounts, ct);
        var user = new User
        {
            Email = email,
            FullName = request.FullName!.Trim(),
            Phone = Optional(request.Phone),
            Status = AccountStatusCodes.Active,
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
        string temporaryPassword = "Aa1!" + Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16));
        user.PasswordHash = _passwords.Hash(user, temporaryPassword);
        user.MustChangePassword = true;
        proof.ConsumedAt = now;
        proof.User = user;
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
        await _emailSender.SendTemporaryPasswordAsync(email, temporaryPassword, ct);
        await transaction.CommitAsync(CancellationToken.None);
        return new DeskMemberDto(user.Id, code, user.FullName, email, user.Phone, user.Status);
    }

    public async Task<PagedResult<DeskMemberDto>> SearchAsync(string? search, int? page, int? pageSize,
        CancellationToken ct)
    {
        await RequirePermissionAsync("member.view", ct);
        var (number, size) = PaginationParams.Normalize(page, pageSize);
        var result = await _accounts.SearchMembersAsync(search?.Trim().ToLowerInvariant() ?? "", number, size, ct);
        var members = result.Items.Select(row => new DeskMemberDto(row.Id, row.MemberCode, row.FullName,
            row.Email, row.Phone, row.Status)).ToList();
        return new PagedResult<DeskMemberDto>(members, number, size, result.Total);
    }

    private async Task RequirePermissionAsync(string permission, CancellationToken ct)
    {
        var actor = await _accounts.GetIdentityAsync(_actor.UserId, ct);
        if (actor == null || !(await _accounts.GetPermissionsAsync(actor.RoleId, actor.RoleCode, ct)).Contains(permission))
        {
            throw new ForbiddenException();
        }
    }

    private static string? Optional(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}

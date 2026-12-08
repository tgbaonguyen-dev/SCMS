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
    private readonly IActivationGuideDelivery _activationGuide;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _actor;
    private readonly TimeProvider _clock;

    public DeskMemberService(AccountRepository accounts, IActivationGuideDelivery activationGuide,
        IUnitOfWork unitOfWork, ICurrentUserAccessor actor, TimeProvider clock)
    {
        _accounts = accounts;
        _activationGuide = activationGuide;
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
        if (term.Length is 1 or 2 or > 100)
        {
            throw new ValidationException("Từ khóa tìm kiếm phải từ 3 đến 100 ký tự.");
        }

        var (number, size) = PaginationParams.Normalize(page, pageSize);
        var result = await _accounts.SearchMembersAsync(term, membershipStatus?.Trim().ToUpperInvariant(), classId,
            status?.Trim().ToUpperInvariant(), number, size, ct);
        var members = result.Items.Select(row => new DeskMemberDto(row.Id, row.MemberCode, row.FullName,
            row.Email, row.Phone, row.Status, row.MembershipStatus, row.MembershipEndDate, row.ActiveClassCount)).ToList();
        return new PagedResult<DeskMemberDto>(members, number, size, result.Total);
    }

    private static string? Optional(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}

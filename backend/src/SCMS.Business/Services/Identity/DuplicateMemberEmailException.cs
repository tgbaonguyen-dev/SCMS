using SCMS.Business.Common.Exceptions;

namespace SCMS.Business.Services.Identity;

public sealed class DuplicateMemberEmailException : AppException
{
    public int? MemberId { get; }

    public DuplicateMemberEmailException(int? memberId)
        : base(409, "EMAIL_ALREADY_REGISTERED", "Email đã được đăng ký.")
    {
        MemberId = memberId;
    }
}

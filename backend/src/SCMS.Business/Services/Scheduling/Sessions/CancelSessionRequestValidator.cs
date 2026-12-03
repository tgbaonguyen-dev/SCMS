using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Sessions;

public class CancelSessionRequestValidator : AbstractValidator<CancelSessionRequest>
{
    public CancelSessionRequestValidator()
    {
        // UC30: cancelling a session always needs a reason of 5-500 characters.
        RuleFor(x => x.Reason)
            .Must(HasValidLength)
            .WithMessage("Vui lòng nhập lý do từ 5 đến 500 ký tự");
    }

    private static bool HasValidLength(string reason)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            return false;
        }

        int length = reason.Trim().Length;
        return length >= 5 && length <= 500;
    }
}

using FluentValidation;

namespace SCMS.Business.Services.Support;

public class CreateTicketReplyRequestValidator : AbstractValidator<CreateTicketReplyRequest>
{
    public CreateTicketReplyRequestValidator()
    {
        RuleFor(x => x.Content)
            .NotEmpty().WithMessage("Nội dung phản hồi không được để trống.")
            .MaximumLength(5000).WithMessage("Nội dung phản hồi không được vượt quá 5.000 ký tự.");
    }
}

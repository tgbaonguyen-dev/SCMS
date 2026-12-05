using FluentValidation;

namespace SCMS.Business.Services.Support;

public class CreateTicketReplyRequestValidator : AbstractValidator<CreateTicketReplyRequest>
{
    public CreateTicketReplyRequestValidator()
    {
        RuleFor(x => x.Content)
            .NotEmpty().WithMessage("Nội dung phản hồi không được để trống.")
            .MaximumLength(2000).WithMessage("Nội dung phản hồi không được vượt quá 2.000 ký tự.");
    }
}

using FluentValidation;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Support;

public class UpdateTicketStatusRequestValidator : AbstractValidator<UpdateTicketStatusRequest>
{
    public UpdateTicketStatusRequestValidator()
    {
        RuleFor(x => x.Status)
            .NotEmpty().WithMessage("Trạng thái không được để trống.")
            .Must(s => TicketStatuses.IsValid(s!.Trim().ToUpperInvariant()))
            .WithMessage("Trạng thái phiếu chỉ nhận NEW, IN_PROGRESS hoặc DONE.");
    }
}

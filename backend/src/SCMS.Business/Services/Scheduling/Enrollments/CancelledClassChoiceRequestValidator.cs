using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Enrollments;

public class CancelledClassChoiceRequestValidator : AbstractValidator<CancelledClassChoiceRequest>
{
    public CancelledClassChoiceRequestValidator()
    {
        RuleFor(x => x.Choice)
            .NotEmpty().WithMessage("Vui lòng chọn phương án (REFUND hoặc TRANSFER).")
            .Must(c =>
            {
                string norm = c!.Trim().ToUpperInvariant();
                return norm == "REFUND" || norm == "TRANSFER";
            })
            .WithMessage("Phương án chỉ nhận REFUND hoặc TRANSFER.");

        RuleFor(x => x.TargetClassId)
            .NotNull().GreaterThan(0)
            .WithMessage("Vui lòng chọn lớp đích hợp lệ khi chuyển lớp.")
            .When(x => !string.IsNullOrWhiteSpace(x.Choice) && x.Choice.Trim().Equals("TRANSFER", StringComparison.OrdinalIgnoreCase));
    }
}

using FluentValidation;

namespace SCMS.Business.Services.Payments;

public class CashPaymentRequestValidator : AbstractValidator<CashPaymentRequest>
{
    public CashPaymentRequestValidator()
    {
        RuleFor(request => request.AmountReceived).GreaterThan(0);
        RuleFor(request => request.Note).MaximumLength(150);
    }
}

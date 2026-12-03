using FluentValidation;

namespace SCMS.Business.Services.Membership.CheckIns;

public class CreateCheckInRequestValidator : AbstractValidator<CreateCheckInRequest>
{
    public CreateCheckInRequestValidator()
    {
        RuleFor(x => x.MemberId).GreaterThan(0).WithMessage("Mã học viên không hợp lệ.");
    }
}

using FluentValidation;

namespace SCMS.Business.Services.Membership.Memberships;

public class AdjustMembershipDaysRequestValidator : AbstractValidator<AdjustMembershipDaysRequest>
{
    public AdjustMembershipDaysRequestValidator()
    {
        RuleFor(x => x.AddedDays)
            .InclusiveBetween((short)1, (short)90)
            .WithMessage("Số ngày cộng bù phải từ 1 đến 90 ngày.");

        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do cộng bù ngày.")
            .Must(r => !string.IsNullOrWhiteSpace(r) && r.Trim().Length >= 5)
            .WithMessage("Lý do cộng bù phải có ít nhất 5 ký tự.")
            .Must(r => r == null || r.Trim().Length <= 500)
            .WithMessage("Lý do không được vượt quá 500 ký tự.");
    }
}

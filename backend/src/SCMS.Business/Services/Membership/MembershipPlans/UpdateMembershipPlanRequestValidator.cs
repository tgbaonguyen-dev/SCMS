using FluentValidation;

namespace SCMS.Business.Services.Membership.MembershipPlans;

public class UpdateMembershipPlanRequestValidator : AbstractValidator<UpdateMembershipPlanRequest>
{
    public UpdateMembershipPlanRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên gói thành viên không được để trống.")
            .MaximumLength(150).WithMessage("Tên gói thành viên không được vượt quá 150 ký tự.");

        RuleFor(x => x.Price)
            .GreaterThan(0L).WithMessage("Giá gói thành viên phải lớn hơn 0.");

        RuleFor(x => x.DurationDays)
            .InclusiveBetween((short)1, (short)180)
            .WithMessage("Thời hạn phải từ 1 đến 180 ngày.");

        RuleFor(x => x.Description)
            .MaximumLength(2000).WithMessage("Mô tả không được vượt quá 2.000 ký tự.")
            .When(x => x.Description != null);
    }
}

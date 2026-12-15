using FluentValidation;
using SCMS.Business.Common.Time;

namespace SCMS.Business.Services.Catalog.Closures;

public class CreateHolidayClosureRequestValidator : AbstractValidator<CreateHolidayClosureRequest>
{
    public CreateHolidayClosureRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên ngày nghỉ lễ không được để trống.")
            .MaximumLength(150).WithMessage("Tên ngày nghỉ lễ không được vượt quá 150 ký tự.");

        RuleFor(x => x.StartDate)
            .Must(d => d >= ScheduleTimeHelper.TodayVietnam()).WithMessage("Ngày bắt đầu nghỉ không được ở quá khứ.")
            .Must(d => d >= ScheduleTimeHelper.MinSupportedDate && d <= ScheduleTimeHelper.MaxSupportedDate)
            .WithMessage("Ngày bắt đầu không hợp lệ.");

        RuleFor(x => x.EndDate)
            .Must(d => d >= ScheduleTimeHelper.MinSupportedDate && d <= ScheduleTimeHelper.MaxSupportedDate)
            .WithMessage("Ngày kết thúc không hợp lệ.")
            .GreaterThanOrEqualTo(x => x.StartDate)
            .WithMessage("Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.");
    }
}

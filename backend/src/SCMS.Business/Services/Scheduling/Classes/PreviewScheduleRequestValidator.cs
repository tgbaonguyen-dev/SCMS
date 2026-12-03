using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Classes;

public class PreviewScheduleRequestValidator : AbstractValidator<PreviewScheduleRequest>
{
    public PreviewScheduleRequestValidator()
    {
        RuleFor(x => x.CourseId).GreaterThan(0).WithMessage("Mã khóa học không hợp lệ.");
        RuleFor(x => x.CoachId).GreaterThan(0).WithMessage("Mã huấn luyện viên không hợp lệ.");
        RuleFor(x => x.RoomId).GreaterThan(0).WithMessage("Mã phòng không hợp lệ.");

        RuleFor(x => x.DaysOfWeek)
            .NotEmpty().WithMessage("Phải chọn ít nhất một thứ trong tuần.")
            .Must(days => days.All(d => d >= 1 && d <= 7))
            .WithMessage("Thứ trong tuần phải theo chuẩn ISO 8601 (1 = Thứ 2 .. 7 = Chủ nhật).");

        RuleFor(x => x.EndTime)
            .GreaterThan(x => x.StartTime)
            .WithMessage("Giờ kết thúc phải sau giờ bắt đầu.");
    }
}

using FluentValidation;
using SCMS.Business.Common.Time;

namespace SCMS.Business.Services.Scheduling.Classes;

public class CreateClassRequestValidator : AbstractValidator<CreateClassRequest>
{
    public CreateClassRequestValidator()
    {
        RuleFor(x => x.CourseId).GreaterThan(0).WithMessage("Mã khóa học không hợp lệ.");

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên lớp không được để trống.")
            .MaximumLength(150).WithMessage("Tên lớp không được vượt quá 150 ký tự.");

        RuleFor(x => x.CoachId).GreaterThan(0).WithMessage("Mã huấn luyện viên không hợp lệ.");
        RuleFor(x => x.RoomId).GreaterThan(0).WithMessage("Mã phòng không hợp lệ.");

        RuleFor(x => x.MaxStudents)
            .InclusiveBetween((short)1, (short)500)
            .WithMessage("Sĩ số tối đa phải từ 1 đến 500.");

        RuleFor(x => x.Price)
            .GreaterThanOrEqualTo(0L)
            .WithMessage("Học phí lớp không được âm.");

        RuleFor(x => x.StartDate)
            .GreaterThan(_ => ScheduleTimeHelper.TodayVietnam())
            .WithMessage("Ngày khai giảng phải sau ngày hôm nay.");

        RuleFor(x => x.DaysOfWeek)
            .NotEmpty().WithMessage("Phải chọn ít nhất một thứ trong tuần.")
            .Must(days => days.All(d => d >= 1 && d <= 7))
            .WithMessage("Thứ trong tuần phải theo chuẩn ISO 8601 (1 = Thứ 2 .. 7 = Chủ nhật).");

        RuleFor(x => x.EndTime)
            .GreaterThan(x => x.StartTime)
            .WithMessage("Giờ kết thúc phải sau giờ bắt đầu.")
            .Must((req, end) =>
            {
                double minutes = (end - req.StartTime).TotalMinutes;
                return minutes >= 30 && minutes <= 240;
            })
            .WithMessage("Thời lượng buổi học phải từ 30 đến 240 phút.");

        RuleForEach(x => x.SessionOverrides)
            .NotNull().WithMessage("Phần tử điều chỉnh buổi học không được để trống.")
            .When(x => x.SessionOverrides != null);
    }
}

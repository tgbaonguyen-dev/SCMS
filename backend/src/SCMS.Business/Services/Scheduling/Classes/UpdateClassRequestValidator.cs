using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Classes;

public class UpdateClassRequestValidator : AbstractValidator<UpdateClassRequest>
{
    public UpdateClassRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên lớp không được để trống.")
            .MaximumLength(150).WithMessage("Tên lớp không được vượt quá 150 ký tự.")
            .When(x => x.Name != null);

        RuleFor(x => x.Price)
            .GreaterThanOrEqualTo(0L).WithMessage("Học phí lớp không được âm.")
            .When(x => x.Price.HasValue);

        RuleFor(x => x.MaxStudents)
            .InclusiveBetween((short)1, (short)500)
            .WithMessage("Sĩ số tối đa phải từ 1 đến 500.")
            .When(x => x.MaxStudents.HasValue);

        RuleFor(x => x.RoomId)
            .GreaterThan(0).WithMessage("Mã phòng không hợp lệ.")
            .When(x => x.RoomId.HasValue);

        RuleFor(x => x.CoachId)
            .GreaterThan(0).WithMessage("Mã huấn luyện viên không hợp lệ.")
            .When(x => x.CoachId.HasValue);

        RuleFor(x => x.DaysOfWeek)
            .NotEmpty().WithMessage("Phải chọn ít nhất một thứ trong tuần.")
            .Must(days => days != null && days.All(d => d >= 1 && d <= 7))
            .WithMessage("Thứ trong tuần phải theo chuẩn ISO 8601 (1 = Thứ 2 .. 7 = Chủ nhật).")
            .When(x => x.DaysOfWeek != null);

        RuleFor(x => x.EndTime)
            .Must((req, end) =>
            {
                if (!req.StartTime.HasValue || !end.HasValue)
                {
                    return true;
                }

                double minutes = (end.Value - req.StartTime.Value).TotalMinutes;
                return minutes >= 30 && minutes <= 240;
            })
            .WithMessage("Thời lượng buổi học phải từ 30 đến 240 phút.")
            .When(x => x.StartTime.HasValue && x.EndTime.HasValue);
    }
}

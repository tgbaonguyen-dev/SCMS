using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Sessions;

public class RescheduleSessionRequestValidator : AbstractValidator<RescheduleSessionRequest>
{
    public RescheduleSessionRequestValidator()
    {
        RuleFor(x => x.NewRoomId).GreaterThan(0).WithMessage("Mã phòng mới không hợp lệ.");
        RuleFor(x => x.NewEndsAt)
            .GreaterThan(x => x.NewStartsAt)
            .WithMessage("Thời điểm kết thúc mới phải sau thời điểm bắt đầu.");
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do đổi lịch buổi học.")
            .MaximumLength(1000).WithMessage("Lý do không được vượt quá 1.000 ký tự.");
    }
}

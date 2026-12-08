using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Sessions;

public class RescheduleSessionRequestValidator : AbstractValidator<RescheduleSessionRequest>
{
    public RescheduleSessionRequestValidator()
    {
        RuleFor(x => x.NewRoomId).GreaterThan(0).WithMessage("Mã phòng mới không hợp lệ.");
        RuleFor(x => x.NewEndsAt)
            .GreaterThan(x => x.NewStartsAt)
            .WithMessage("Giờ kết thúc mới phải sau giờ bắt đầu.");

        // UC30: the reason is required when the emergency flag is on; when given it must be 5-500 characters.
        RuleFor(x => x.Reason)
            .Must(reason => !string.IsNullOrWhiteSpace(reason))
            .When(x => x.IsEmergency)
            .WithMessage("Vui lòng nhập lý do từ 5 đến 500 ký tự");
        RuleFor(x => x.Reason)
            .Must(HasValidLength)
            .When(x => !string.IsNullOrWhiteSpace(x.Reason))
            .WithMessage("Vui lòng nhập lý do từ 5 đến 500 ký tự");
    }

    private static bool HasValidLength(string reason)
    {
        int length = reason.Trim().Length;
        return length >= 5 && length <= 500;
    }
}

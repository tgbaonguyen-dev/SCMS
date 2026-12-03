using FluentValidation;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Closures;

public class CreateRoomClosureRequestValidator : AbstractValidator<CreateRoomClosureRequest>
{
    public CreateRoomClosureRequestValidator()
    {
        RuleFor(x => x.RoomId).GreaterThan(0).WithMessage("Mã phòng không hợp lệ.");

        RuleFor(x => x.ClosureType)
            .NotEmpty().WithMessage("Loại chặn phòng không được để trống.")
            .Must(t => ClosureTypes.IsValid(t!.Trim().ToUpperInvariant()))
            .WithMessage("Loại chặn phòng chỉ nhận MAINTENANCE, EVENT hoặc OTHER.");

        RuleFor(x => x.EndsAt)
            .GreaterThan(x => x.StartsAt)
            .WithMessage("Thời điểm kết thúc phải sau thời điểm bắt đầu.");

        RuleFor(x => x.Reason)
            .MaximumLength(1000).WithMessage("Lý do không được vượt quá 1.000 ký tự.")
            .When(x => x.Reason != null);
    }
}

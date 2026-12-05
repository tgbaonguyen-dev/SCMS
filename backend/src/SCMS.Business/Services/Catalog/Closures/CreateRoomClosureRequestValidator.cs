using FluentValidation;
using SCMS.Business.Common.Time;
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
            .WithMessage("Thời điểm kết thúc phải sau thời điểm bắt đầu.")
            .Must(endsAt => ScheduleTimeHelper.EnsureUtc(endsAt) > DateTime.UtcNow)
            .WithMessage("Khoảng chặn phải kết thúc sau thời điểm hiện tại.");

        RuleFor(x => x.Reason)
            .MaximumLength(2000).WithMessage("Ghi chú không được vượt quá 2.000 ký tự.")
            .When(x => x.Reason != null);
    }
}

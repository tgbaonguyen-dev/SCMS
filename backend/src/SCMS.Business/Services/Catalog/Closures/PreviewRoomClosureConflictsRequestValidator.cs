using FluentValidation;

namespace SCMS.Business.Services.Catalog.Closures;

public class PreviewRoomClosureConflictsRequestValidator : AbstractValidator<PreviewRoomClosureConflictsRequest>
{
    public PreviewRoomClosureConflictsRequestValidator()
    {
        RuleFor(x => x.RoomId).GreaterThan(0).WithMessage("Mã phòng không hợp lệ.");
        RuleFor(x => x.EndsAt)
            .GreaterThan(x => x.StartsAt)
            .WithMessage("Thời điểm kết thúc phải sau thời điểm bắt đầu.");
    }
}

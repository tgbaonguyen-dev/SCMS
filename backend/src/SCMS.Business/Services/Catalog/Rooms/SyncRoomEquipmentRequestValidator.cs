using FluentValidation;

namespace SCMS.Business.Services.Catalog.Rooms;

public class SyncRoomEquipmentRequestValidator : AbstractValidator<SyncRoomEquipmentRequest>
{
    public SyncRoomEquipmentRequestValidator()
    {
        RuleFor(x => x.Items)
            .NotNull().WithMessage("Danh sách thiết bị không được để trống.")
            .Must(HasUniqueEquipmentIds)
            .WithMessage("Mỗi thiết bị chỉ được xuất hiện một lần trong danh sách của phòng.");

        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.EquipmentId)
                .GreaterThan(0).WithMessage("Mã thiết bị phải là số nguyên dương.");

            item.RuleFor(i => i.TotalQty)
                .InclusiveBetween(1, 9999)
                .WithMessage("Số lượng tổng phải từ 1 đến 9.999.");

            item.RuleFor(i => i.BrokenQty)
                .GreaterThanOrEqualTo(0).WithMessage("Số đang hỏng không được nhỏ hơn 0.")
                .LessThanOrEqualTo(i => i.TotalQty)
                .WithMessage("Số đang hỏng không được vượt quá số lượng tổng.");
        });
    }

    private static bool HasUniqueEquipmentIds(List<RoomEquipmentInput>? items)
    {
        if (items == null)
        {
            return true;
        }

        return items.Select(i => i.EquipmentId).Distinct().Count() == items.Count;
    }
}

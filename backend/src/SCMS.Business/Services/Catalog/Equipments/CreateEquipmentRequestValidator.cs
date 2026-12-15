using FluentValidation;

namespace SCMS.Business.Services.Catalog.Equipments;

public class CreateEquipmentRequestValidator : AbstractValidator<CreateEquipmentRequest>
{
    public CreateEquipmentRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên thiết bị không được để trống.")
            .MaximumLength(150).WithMessage("Tên thiết bị không được vượt quá 150 ký tự.");

        RuleFor(x => x.Category)
            .NotEmpty().WithMessage("Nhóm thiết bị không được để trống.")
            .Must(value => value != null && Enum.IsDefined(typeof(SCMS.Domain.Enums.EquipmentCategory), value))
            .WithMessage("Chọn nhóm thiết bị trong danh mục.");

        RuleFor(x => x.Unit)
            .NotEmpty().WithMessage("Đơn vị tính không được để trống.")
            .MaximumLength(50).WithMessage("Đơn vị tính không được vượt quá 50 ký tự.");
    }
}

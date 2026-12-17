using FluentValidation;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Support;

public class CreateSupportTicketRequestValidator : AbstractValidator<CreateSupportTicketRequest>
{
    public CreateSupportTicketRequestValidator()
    {
        RuleFor(x => x.Category)
            .NotEmpty().WithMessage("Loại phiếu không được để trống.")
            .Must(c => TicketCategories.IsValid(c!.Trim().ToUpperInvariant()))
            .WithMessage("Loại phiếu chỉ nhận PAYMENT, CLASS, ACCOUNT, FACILITY hoặc OTHER.");

        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Tiêu đề không được để trống.")
            .MaximumLength(150).WithMessage("Tiêu đề không được vượt quá 150 ký tự.");

        RuleFor(x => x.Content)
            .NotEmpty().WithMessage("Nội dung không được để trống.")
            .MaximumLength(2000).WithMessage("Nội dung không được vượt quá 2.000 ký tự.");

        RuleFor(x => x.RoomId)
            .NotNull().WithMessage("Vui lòng chọn phòng.")
            .GreaterThan(0)
            .WithMessage("Phiếu báo hỏng cơ sở vật chất (FACILITY) bắt buộc chọn phòng.")
            .When(x => !string.IsNullOrWhiteSpace(x.Category) &&
                       x.Category.Trim().Equals(TicketCategories.Facility, StringComparison.OrdinalIgnoreCase));

        RuleFor(x => x.EquipmentId)
            .NotNull().WithMessage("Vui lòng chọn thiết bị.")
            .GreaterThan(0)
            .WithMessage("Phiếu báo hỏng cơ sở vật chất (FACILITY) bắt buộc chọn thiết bị.")
            .When(x => !string.IsNullOrWhiteSpace(x.Category) &&
                       x.Category.Trim().Equals(TicketCategories.Facility, StringComparison.OrdinalIgnoreCase));
    }
}

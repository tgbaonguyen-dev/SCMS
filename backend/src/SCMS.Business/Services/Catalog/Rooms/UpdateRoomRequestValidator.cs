using FluentValidation;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Rooms;

public class UpdateRoomRequestValidator : AbstractValidator<UpdateRoomRequest>
{
    public UpdateRoomRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên phòng không được để trống.")
            .MaximumLength(150).WithMessage("Tên phòng không được vượt quá 150 ký tự.");

        RuleFor(x => x.RoomType)
            .NotEmpty().WithMessage("Loại phòng không được để trống.")
            .MaximumLength(150).WithMessage("Loại phòng không được vượt quá 150 ký tự.");

        RuleFor(x => x.Capacity)
            .InclusiveBetween((short)1, (short)500)
            .WithMessage("Sức chứa phải là số nguyên từ 1 đến 500.");

        RuleFor(x => x.AreaM2)
            .GreaterThan(0m).WithMessage("Diện tích phải là số dương.")
            .LessThanOrEqualTo(100000m).WithMessage("Diện tích không được vượt quá 100.000 m².")
            .Must(v => v.HasValue && Math.Round(v.Value, 2) == v.Value)
            .WithMessage("Diện tích chỉ được có tối đa 2 chữ số thập phân.")
            .When(x => x.AreaM2.HasValue);

        RuleFor(x => x.Location)
            .MaximumLength(150).WithMessage("Vị trí không được vượt quá 150 ký tự.")
            .When(x => x.Location != null);

        RuleFor(x => x.Description)
            .MaximumLength(2000).WithMessage("Mô tả không được vượt quá 2.000 ký tự.")
            .When(x => x.Description != null);

        RuleFor(x => x.ImageUrls)
            .Must(urls => urls == null || urls.Count <= 10)
            .WithMessage("Phòng chỉ được gắn tối đa 10 ảnh.");

        RuleForEach(x => x.ImageUrls)
            .MaximumLength(1000).WithMessage("Đường dẫn ảnh không được vượt quá 1.000 ký tự.")
            .When(x => x.ImageUrls != null);

        RuleFor(x => x.SportIds)
            .NotEmpty().WithMessage("Phải chọn ít nhất một môn phù hợp.");

        RuleForEach(x => x.SportIds)
            .GreaterThan(0).WithMessage("Mã môn học phải là số nguyên dương.");

        RuleFor(x => x.Status)
            .NotEmpty().WithMessage("Trạng thái phòng không được để trống.")
            .Must(status => ActiveStatuses.IsValid(status!.Trim().ToUpperInvariant()))
            .WithMessage("Trạng thái phòng chỉ nhận giá trị ACTIVE hoặc INACTIVE.");
    }
}

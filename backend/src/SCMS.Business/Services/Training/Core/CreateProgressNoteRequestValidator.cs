using FluentValidation;

namespace SCMS.Business.Services.Training.Core;

// UC45 data: content 1-2,000 characters and not only whitespace.
public class CreateProgressNoteRequestValidator : AbstractValidator<CreateProgressNoteRequest>
{
    public CreateProgressNoteRequestValidator()
    {
        RuleFor(x => x.MemberId)
            .GreaterThan(0).WithMessage("Vui lòng chọn học viên.");

        RuleFor(x => x.Content)
            .Must(c => !string.IsNullOrWhiteSpace(c)).WithMessage("Nội dung nhận xét không được để trống.")
            .MaximumLength(2000).WithMessage("Nội dung nhận xét không được vượt quá 2.000 ký tự.");
    }
}

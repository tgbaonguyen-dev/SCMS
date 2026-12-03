using FluentValidation;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Courses;

public class UpdateCourseRequestValidator : AbstractValidator<UpdateCourseRequest>
{
    public UpdateCourseRequestValidator()
    {
        RuleFor(x => x.SportId)
            .GreaterThan(0).WithMessage("Môn học không hợp lệ.");

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên khóa học không được để trống.")
            .MaximumLength(150).WithMessage("Tên khóa học không được vượt quá 150 ký tự.");

        RuleFor(x => x.Level)
            .Must(level => CourseLevels.IsValid(level!.Trim().ToUpperInvariant()))
            .WithMessage("Cấp độ chỉ nhận giá trị BASIC, INTERMEDIATE hoặc ADVANCED.")
            .When(x => !string.IsNullOrWhiteSpace(x.Level));

        RuleFor(x => x.StandardSessions)
            .InclusiveBetween((short)1, (short)100)
            .WithMessage("Số buổi chuẩn phải là số nguyên từ 1 đến 100.");

        RuleFor(x => x.MinStudents)
            .GreaterThanOrEqualTo((short)1)
            .WithMessage("Sĩ số tối thiểu phải lớn hơn hoặc bằng 1.")
            .When(x => x.MinStudents.HasValue);

        RuleFor(x => x.LearningOutcomes)
            .NotEmpty().WithMessage("Mục tiêu đầu ra không được để trống.")
            .MaximumLength(2000).WithMessage("Mục tiêu đầu ra không được vượt quá 2.000 ký tự.");

        RuleFor(x => x.Syllabus)
            .NotEmpty().WithMessage("Đề cương không được để trống.")
            .MaximumLength(10000).WithMessage("Đề cương không được vượt quá 10.000 ký tự.");

        RuleFor(x => x.SuggestedPrice)
            .GreaterThanOrEqualTo(0L)
            .WithMessage("Giá gợi ý không được âm.");
    }
}

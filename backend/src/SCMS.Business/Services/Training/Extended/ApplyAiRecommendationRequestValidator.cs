using FluentValidation;

namespace SCMS.Business.Services.Training.Extended;

public class ApplyAiRecommendationRequestValidator : AbstractValidator<ApplyAiRecommendationRequest>
{
    public ApplyAiRecommendationRequestValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Vui lòng nhập tiêu đề kế hoạch tập.")
            .MaximumLength(150).WithMessage("Tiêu đề kế hoạch tập không được vượt quá 150 ký tự.");

        RuleFor(x => x.SelectedExercises)
            .NotEmpty().WithMessage("Vui lòng chọn ít nhất một bài tập để áp dụng vào kế hoạch tập.")
            .Must(list => list == null || list.Count <= 20)
            .WithMessage("Mỗi lần áp dụng tối đa 20 bài tập.");

        RuleForEach(x => x.SelectedExercises).ChildRules(ex =>
        {
            ex.RuleFor(e => e.Name)
                .NotEmpty().WithMessage("Tên bài tập không được để trống.")
                .MaximumLength(150).WithMessage("Tên bài tập không được vượt quá 150 ký tự.");

            ex.RuleFor(e => e.SetsReps)
                .MaximumLength(50).WithMessage("Số hiệp/lần tập không được vượt quá 50 ký tự.")
                .When(e => e.SetsReps != null);

            ex.RuleFor(e => e.Notes)
                .MaximumLength(2000).WithMessage("Ghi chú bài tập không được vượt quá 2.000 ký tự.")
                .When(e => e.Notes != null);
        });
    }
}

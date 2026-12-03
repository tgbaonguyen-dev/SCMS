using FluentValidation;

namespace SCMS.Business.Services.Catalog.Closures;

public class PreviewHolidayClosureConflictsRequestValidator : AbstractValidator<PreviewHolidayClosureConflictsRequest>
{
    public PreviewHolidayClosureConflictsRequestValidator()
    {
        RuleFor(x => x.EndDate)
            .GreaterThanOrEqualTo(x => x.StartDate)
            .WithMessage("Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.");
    }
}

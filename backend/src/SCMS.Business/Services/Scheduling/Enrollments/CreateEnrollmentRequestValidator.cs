using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Enrollments;

public class CreateEnrollmentRequestValidator : AbstractValidator<CreateEnrollmentRequest>
{
    public CreateEnrollmentRequestValidator()
    {
        RuleFor(x => x.ClassId).GreaterThan(0).WithMessage("Mã lớp không hợp lệ.");
        RuleFor(x => x.MemberId)
            .GreaterThan(0).WithMessage("Mã học viên không hợp lệ.")
            .When(x => x.MemberId.HasValue);
    }
}

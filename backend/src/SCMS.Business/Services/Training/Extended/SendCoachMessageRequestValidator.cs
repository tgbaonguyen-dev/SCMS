using FluentValidation;
using SCMS.Business.Common.Time;

namespace SCMS.Business.Services.Training.Extended;

// UC46 data: title 1-150, content 1-2,000, homework due date not before today (Vietnam time).
public class SendCoachMessageRequestValidator : AbstractValidator<SendCoachMessageRequest>
{
    public SendCoachMessageRequestValidator()
    {
        RuleFor(x => x.RecipientScope)
            .Must(s => s != null && (s.Trim().ToUpperInvariant() == "CLASS" || s.Trim().ToUpperInvariant() == "MEMBER"))
            .WithMessage("Phạm vi người nhận chỉ nhận CLASS hoặc MEMBER.");

        RuleFor(x => x.MemberIds)
            .Must(ids => ids != null && ids.Count > 0)
            .WithMessage("Vui lòng chọn ít nhất một học viên nhận tin nhắn.")
            .When(x => x.RecipientScope != null && x.RecipientScope.Trim().ToUpperInvariant() == "MEMBER");

        RuleFor(x => x.Title)
            .Must(t => !string.IsNullOrWhiteSpace(t)).WithMessage("Tiêu đề tin nhắn không được để trống.")
            .MaximumLength(150).WithMessage("Tiêu đề không được vượt quá 150 ký tự.");

        RuleFor(x => x.Content)
            .Must(c => !string.IsNullOrWhiteSpace(c)).WithMessage("Nội dung tin nhắn không được để trống.")
            .MaximumLength(2000).WithMessage("Nội dung không được vượt quá 2.000 ký tự.");

        RuleFor(x => x.DueDate)
            .Must(d => d!.Value >= ScheduleTimeHelper.TodayVietnam())
            .WithMessage("Hạn bài tập không được ở quá khứ.")
            .When(x => x.IsHomework && x.DueDate.HasValue);
    }
}

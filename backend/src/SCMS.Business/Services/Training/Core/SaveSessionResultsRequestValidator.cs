using FluentValidation;

namespace SCMS.Business.Services.Training.Core;

// UC43 data: completion level 1-5, notes up to 2,000 characters, up to 10 metrics per member,
// metric name 1-150 characters, value required, unit up to 20 characters.
// Roster and attendance checks need the database, so they stay in TrainingCoreService.
public class SaveSessionResultsRequestValidator : AbstractValidator<SaveSessionResultsRequest>
{
    public SaveSessionResultsRequestValidator()
    {
        RuleFor(x => x.Items)
            .NotEmpty().WithMessage("Vui lòng nhập kết quả cho ít nhất một học viên.");

        RuleForEach(x => x.Items)
            .NotNull().WithMessage("Phần tử kết quả không được để trống.")
            .ChildRules(item =>
            {
                item.RuleFor(i => i.MemberId)
                    .GreaterThan(0).WithMessage("Vui lòng chọn học viên.");

                item.RuleFor(i => i.CompletionLevel)
                    .InclusiveBetween((short)1, (short)5).WithMessage("Mức độ hoàn thành phải từ 1 đến 5.");

                item.RuleFor(i => i.Notes)
                    .MaximumLength(2000).WithMessage("Ghi chú không được vượt quá 2.000 ký tự.");

                item.RuleFor(i => i.Metrics)
                    .Must(m => m == null || m.Count <= 10).WithMessage("Mỗi học viên có tối đa 10 chỉ số trong một buổi.");

                item.RuleForEach(i => i.Metrics)
                    .NotNull().WithMessage("Phần tử chỉ số không được để trống.")
                    .ChildRules(metric =>
                    {
                        metric.RuleFor(m => m.Name)
                            .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Tên chỉ số không được để trống.")
                            .MaximumLength(150).WithMessage("Tên chỉ số không được vượt quá 150 ký tự.");

                        metric.RuleFor(m => m.Value)
                            .Must(v => !string.IsNullOrWhiteSpace(v) &&
                                       System.Text.RegularExpressions.Regex.IsMatch(v.Trim(), @"^\d+(\.\d{1,2})?$"))
                            .WithMessage("Giá trị chỉ số phải là số không âm, tối đa 2 chữ số thập phân.");

                        metric.RuleFor(m => m.Unit)
                            .Must(u => !string.IsNullOrWhiteSpace(u)).WithMessage("Vui lòng nhập đơn vị chỉ số.")
                            .MaximumLength(20).WithMessage("Đơn vị chỉ số không được vượt quá 20 ký tự.");
                    });
            });

        RuleFor(x => x.OverrideReason)
            .MaximumLength(500).WithMessage("Lý do không được vượt quá 500 ký tự.");
    }
}

namespace SCMS.Business.Common.AI;

/// <summary>
/// Deterministic mock AI workout generator for SWP391 (no external LLM keys, zero PII).
/// </summary>
public class MockAiClient : IAiClient
{
    public Task<IReadOnlyList<AiExerciseSuggestion>> GenerateExercisesAsync(
        string sportName,
        string? level,
        string? trainingGoal,
        string? extraPrompt,
        CancellationToken ct = default)
    {
        string levelLabel = string.IsNullOrWhiteSpace(level) ? "BASIC" : level.Trim().ToUpperInvariant();
        string goalText = string.IsNullOrWhiteSpace(trainingGoal) ? "Cải thiện thể lực nền tảng" : trainingGoal.Trim();

        IReadOnlyList<AiExerciseSuggestion> suggestions =
        [
            new AiExerciseSuggestion
            {
                Name = $"Khởi động khớp & làm nóng chuyên biệt ({sportName})",
                SetsReps = "10 phút",
                Notes = $"Tập trung biên độ khớp và nhịp thở cho cấp độ {levelLabel}."
            },
            new AiExerciseSuggestion
            {
                Name = $"Kỹ thuật trọng tâm {sportName} ({levelLabel})",
                SetsReps = "4 hiệp x 10-12 lần",
                Notes = $"Mục tiêu: {goalText}. Giữ nhịp độ kiểm soát, nghỉ 60 giây giữa hiệp."
            },
            new AiExerciseSuggestion
            {
                Name = "Bài bổ trợ sức bền & ổn định cốt lõi (Core Stability)",
                SetsReps = "3 hiệp x 45 giây",
                Notes = string.IsNullOrWhiteSpace(extraPrompt)
                    ? "Tăng khả năng kiểm soát tư thế và phòng tránh chấn thương."
                    : $"Ghi chú thêm của HLV: {extraPrompt.Trim()}"
            },
            new AiExerciseSuggestion
            {
                Name = "Giãn cơ phục hồi (Cool-down)",
                SetsReps = "8 phút",
                Notes = "Giãn nhóm cơ chính, hạ nhịp tim từ từ."
            }
        ];

        return Task.FromResult(suggestions);
    }
}

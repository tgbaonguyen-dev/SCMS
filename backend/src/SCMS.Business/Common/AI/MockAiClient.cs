namespace SCMS.Business.Common.AI;

/// <summary>
/// Simple deterministic mock AI workout generator.
/// Automatically used when Gemini:ApiKey is not configured (local dev & unit tests).
/// </summary>
public class MockAiClient : IAiClient
{
    public Task<IReadOnlyList<AiExerciseSuggestion>> GenerateExercisesAsync(
        AiExerciseRequest request,
        CancellationToken ct = default)
    {
        string sport = string.IsNullOrWhiteSpace(request.SportName) ? "Thể thao" : request.SportName.Trim();
        string level = string.IsNullOrWhiteSpace(request.Level) ? "BASIC" : request.Level.Trim().ToUpperInvariant();
        string goal = string.IsNullOrWhiteSpace(request.TrainingGoal) ? "Cải thiện thể lực nền tảng" : request.TrainingGoal.Trim();
        string audience = $"{level} · {request.AgeGroup} · {request.TimeSlot}";

        IReadOnlyList<AiExerciseSuggestion> suggestions =
        [
            new AiExerciseSuggestion
            {
                Name = $"Khởi động khớp & làm nóng chuyên biệt ({sport})",
                SetsReps = "10 phút",
                Difficulty = "Dễ",
                Notes = $"Tập trung biên độ khớp và nhịp thở cho cấp độ {level}.",
                SourceReference = "U.S. HHS Physical Activity Guidelines (Mock fallback)",
                TargetAudience = audience,
                SuitabilityReason = $"Nhịp khởi động phù hợp ca {request.TimeSlot} và nhóm tuổi {request.AgeGroup}."
            },
            new AiExerciseSuggestion
            {
                Name = $"Kỹ thuật trọng tâm {sport} ({level})",
                SetsReps = "4 hiệp x 10-12 lần",
                Difficulty = "Trung bình",
                Notes = $"Mục tiêu: {goal}. Giữ nhịp độ kiểm soát, nghỉ 60 giây giữa hiệp.",
                SourceReference = $"Giáo trình chuẩn {sport} (Mock fallback)",
                TargetAudience = audience,
                SuitabilityReason = $"Cường độ và kỹ thuật khớp trình độ {level}, trọng tâm {request.SessionFocus}."
            },
            new AiExerciseSuggestion
            {
                Name = "Bài bổ trợ sức bền & ổn định cốt lõi (Core Stability)",
                SetsReps = "3 hiệp x 45 giây",
                Difficulty = "Trung bình",
                Notes = string.IsNullOrWhiteSpace(request.ExtraPrompt)
                    ? "Tăng khả năng kiểm soát tư thế và phòng tránh chấn thương."
                    : $"Ghi chú thêm của HLV: {request.ExtraPrompt.Trim()}",
                SourceReference = "U.S. HHS Physical Activity Guidelines (Mock fallback)",
                TargetAudience = audience,
                SuitabilityReason = $"Bổ trợ kiểm soát tư thế an toàn cho nhóm {request.AgeGroup}."
            },
            new AiExerciseSuggestion
            {
                Name = "Giãn cơ phục hồi (Cool-down)",
                SetsReps = "8 phút",
                Difficulty = "Dễ",
                Notes = "Giãn nhóm cơ chính, hạ nhịp tim từ từ.",
                SourceReference = "U.S. HHS Physical Activity Guidelines (Mock fallback)",
                TargetAudience = audience,
                SuitabilityReason = $"Hạ nhịp tim và phục hồi phù hợp kết thúc buổi {request.TimeSlot}."
            }
        ];

        return Task.FromResult(suggestions);
    }
}

using SCMS.Business.Common.AI;
using SCMS.Business.Services.Training.Extended;

namespace SCMS.Tests;

public class TrainingExtendedServiceTests
{
    [Fact]
    public void CalculateDerivedMetricsComputesBmiAndWaistHipRatio()
    {
        var (bmi, whr) = TrainingExtendedService.CalculateDerivedMetrics(
            weightKg: 70m,
            heightCm: 175m,
            waistCm: 80m,
            hipCm: 95m);

        Assert.Equal(22.9m, bmi);
        Assert.Equal(0.84m, whr);
    }

    [Fact]
    public void BodyMeasurementValidatorEnforcesAtLeastOneMetricAndBpPair()
    {
        var validator = new SaveBodyMeasurementRequestValidator();

        var empty = validator.Validate(new SaveBodyMeasurementRequest { MeasuredOn = new DateOnly(2026, 12, 3) });
        Assert.False(empty.IsValid);

        var halfBp = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = new DateOnly(2026, 12, 3),
            BpSystolic = 120
        });
        Assert.False(halfBp.IsValid);

        var valid = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = new DateOnly(2026, 12, 3),
            WeightKg = 68.5m,
            HeightCm = 172m,
            BpSystolic = 120,
            BpDiastolic = 80
        });
        Assert.True(valid.IsValid);
    }

    [Fact]
    public async Task MockAiClientGeneratesExercises()
    {
        var client = new MockAiClient();
        IReadOnlyList<AiExerciseSuggestion> suggestions = await client.GenerateExercisesAsync(new AiExerciseRequest
        {
            SportName = "Yoga",
            Level = "BASIC",
            TrainingGoal = "Tăng dẻo dai",
            ExtraPrompt = "Đau nhẹ lưng dưới"
        });

        Assert.Equal(4, suggestions.Count);
        Assert.Contains(suggestions, s => s.Notes.Contains("Đau nhẹ lưng dưới"));
        Assert.All(suggestions, s => Assert.False(string.IsNullOrWhiteSpace(s.SourceReference)));
    }
}

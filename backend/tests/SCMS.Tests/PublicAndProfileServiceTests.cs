using SCMS.Business.Services.Profiles;
using SCMS.Business.Services.Public;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class PublicAndProfileServiceTests
{
    [Theory]
    [InlineData(0, 20, 20, "FULL")]
    [InlineData(4, 20, 20, "ALMOST_FULL")]
    [InlineData(5, 20, 20, "AVAILABLE")]
    public void PublicClassSeatBadgeMatchesThreshold(int seatsLeft, short capacity, int thresholdPct, string expected)
    {
        Assert.Equal(expected, PublicClassListItemDto.ComputeSeatBadge(seatsLeft, capacity, thresholdPct));
    }

    [Fact]
    public void PublicCoachHidesRatingWhenFewerThanMinReviews()
    {
        var coach = new User { Id = 2, FullName = "Coach A" };

        PublicCoachDto hidden = PublicCoachDto.From(coach, reviewCount: 2, avgRating: 4.8, minReviewsForRating: 3);
        PublicCoachDto visible = PublicCoachDto.From(coach, reviewCount: 3, avgRating: 4.83, minReviewsForRating: 3);

        Assert.Null(hidden.AvgRating);
        Assert.Equal(4.8, visible.AvgRating);
    }

    [Fact]
    public void MemberProfileValidatorRequiresExact9ParQAnswersWhenProvided()
    {
        var validator = new UpdateMemberProfileRequestValidator();

        var invalid = validator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn A",
            HealthDeclaration = [false, false, false]
        });
        Assert.False(invalid.IsValid);

        var valid = validator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn A",
            HealthDeclaration = [false, false, false, false, false, false, false, false, false]
        });
        Assert.True(valid.IsValid);
    }
}

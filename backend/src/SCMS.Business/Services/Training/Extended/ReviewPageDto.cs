using SCMS.Business.Common.Pagination;

namespace SCMS.Business.Services.Training.Extended;

public sealed class ReviewPageDto(IReadOnlyList<ClassReviewDto> items, int page, int pageSize, int totalCount)
    : PagedResult<ClassReviewDto>(items, page, pageSize, totalCount)
{
    public double? AverageClassRating { get; init; }
    public double? AverageCoachRating { get; init; }
}

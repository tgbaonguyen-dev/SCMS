using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Extended;

public class ClassReviewDto
{
    public int Id { get; init; }
    public int ClassId { get; init; }
    public string ClassName { get; init; } = string.Empty;
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public short ClassRating { get; init; }
    public short CoachRating { get; init; }
    public string? Comment { get; init; }
    public DateTime CreatedAt { get; init; }

    public static ClassReviewDto From(ClassReview r)
    {
        return new ClassReviewDto
        {
            Id = r.Id,
            ClassId = r.ClassId,
            ClassName = r.Class?.Name ?? string.Empty,
            CoachId = r.CoachId,
            CoachName = r.Coach?.FullName ?? string.Empty,
            MemberId = r.MemberId,
            MemberName = r.Member?.FullName ?? string.Empty,
            ClassRating = r.ClassRating,
            CoachRating = r.CoachRating,
            Comment = r.Comment,
            CreatedAt = r.CreatedAt
        };
    }
}

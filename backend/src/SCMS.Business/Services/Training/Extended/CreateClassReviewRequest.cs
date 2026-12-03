namespace SCMS.Business.Services.Training.Extended;

public class CreateClassReviewRequest
{
    public short ClassRating { get; set; }
    public short CoachRating { get; set; }
    public string? Comment { get; set; }
}

namespace SCMS.Business.Services.Catalog.Courses;

public class UpdateCourseRequest
{
    public int SportId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Level { get; set; }
    public short StandardSessions { get; set; }
    public short? MinStudents { get; set; }
    public string LearningOutcomes { get; set; } = string.Empty;
    public string Syllabus { get; set; } = string.Empty;
    public long SuggestedPrice { get; set; }
}

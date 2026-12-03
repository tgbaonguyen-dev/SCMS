namespace SCMS.Business.Services.Profiles;

public class UpdateCoachProfileRequest
{
    public string? AvatarUrl { get; set; }
    public string? Bio { get; set; }
    public short? YearsExperience { get; set; }
    public string? Specialties { get; set; }
    public List<string>? Certifications { get; set; }
}

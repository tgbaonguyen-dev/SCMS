namespace SCMS.Business.Services.Training.Core;

public class CreateProgressNoteRequest
{
    public int MemberId { get; set; }
    public string Content { get; set; } = string.Empty;
}

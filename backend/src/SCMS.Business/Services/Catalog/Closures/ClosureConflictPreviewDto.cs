namespace SCMS.Business.Services.Catalog.Closures;

public class ClosureConflictPreviewDto
{
    public IReadOnlyList<AffectedSessionDto> AffectedSessions { get; init; } = [];
}

namespace SCMS.Business.Services.Public;

public class PublicCoachDetailDto
{
    public PublicCoachDto Profile { get; init; } = null!;
    public IReadOnlyList<PublicClassListItemDto> OpenClasses { get; init; } = [];
}

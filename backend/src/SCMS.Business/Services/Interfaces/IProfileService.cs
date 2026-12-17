using SCMS.Business.Services.Profiles;

namespace SCMS.Business.Services.Interfaces;

public interface IProfileService
{
    Task<MemberProfileDto> GetMyMemberProfileAsync(CancellationToken ct = default);

    Task<MemberProfileDto> UpdateMyMemberProfileAsync(UpdateMemberProfileRequest request, CancellationToken ct = default);

    Task<CoachProfileDto> GetCoachProfileAsync(int coachId, CancellationToken ct = default);

    Task<CoachProfileDto> UpdateCoachProfileAsync(int coachId, UpdateCoachProfileRequest request, CancellationToken ct = default);
}

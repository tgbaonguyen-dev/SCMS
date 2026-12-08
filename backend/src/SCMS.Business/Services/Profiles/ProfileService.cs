using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Profiles;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Profiles;

public class ProfileService : IProfileService
{
    // 0-based index of Q8 ("đang mang thai hoặc mới sinh", FR-1.24) in the 9-item PAR-Q+ array.
    private const int _pregnancyQuestionIndex = 7;

    private readonly IProfileRepository _profileRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<UpdateMemberProfileRequest> _memberValidator;
    private readonly IValidator<UpdateCoachProfileRequest> _coachValidator;
    private readonly ILogger<ProfileService> _logger;

    public ProfileService(
        IProfileRepository profileRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<UpdateMemberProfileRequest> memberValidator,
        IValidator<UpdateCoachProfileRequest> coachValidator,
        ILogger<ProfileService> logger)
    {
        _profileRepository = profileRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _memberValidator = memberValidator;
        _coachValidator = coachValidator;
        _logger = logger;
    }

    public async Task<MemberProfileDto> GetMyMemberProfileAsync(CancellationToken ct = default)
    {
        User? user = await _profileRepository.GetMemberWithProfileAsync(_currentUser.UserId, ct);
        if (user == null || user.MemberProfile == null)
        {
            throw new NotFoundException("Không tìm thấy hồ sơ học viên.");
        }

        return MemberProfileDto.From(user);
    }

    public async Task<MemberProfileDto> UpdateMyMemberProfileAsync(
        UpdateMemberProfileRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_memberValidator, request, ct);

        User? user = await _profileRepository.GetMemberWithProfileForUpdateAsync(_currentUser.UserId, ct);
        if (user == null || user.MemberProfile == null)
        {
            throw new NotFoundException("Không tìm thấy hồ sơ học viên.");
        }

        MemberProfile profile = user.MemberProfile;
        DateOnly effectiveDob = request.DateOfBirth ?? profile.DateOfBirth;
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        bool isUnder16 = effectiveDob > today.AddYears(-16);

        // UC07: members under 16 years old must provide an emergency contact name and phone.
        if (isUnder16 &&
            (string.IsNullOrWhiteSpace(request.EmergencyContactName) ||
             string.IsNullOrWhiteSpace(request.EmergencyContactPhone)))
        {
            throw new BusinessException("Học viên dưới 16 tuổi bắt buộc nhập họ tên và SĐT người liên hệ khẩn cấp.");
        }

        DateTime now = DateTime.UtcNow;
        user.FullName = request.FullName.Trim();
        user.Phone = NormalizeOptional(request.Phone);

        profile.DateOfBirth = effectiveDob;
        if (!string.IsNullOrWhiteSpace(request.Gender))
        {
            profile.Gender = request.Gender.Trim().ToUpperInvariant();
        }

        profile.AvatarUrl = NormalizeOptional(request.AvatarUrl);
        profile.TrainingGoal = NormalizeOptional(request.TrainingGoal);
        profile.InjuryNote = NormalizeOptional(request.InjuryNotes);
        profile.EmergencyContactName = NormalizeOptional(request.EmergencyContactName);
        profile.EmergencyContactPhone = NormalizeOptional(request.EmergencyContactPhone);

        if (profile.AiConsent != request.AiConsent)
        {
            profile.AiConsent = request.AiConsent;
            profile.AiConsentAt = now;
        }

        bool isFemale = string.Equals(profile.Gender, "FEMALE", StringComparison.OrdinalIgnoreCase);

        if (request.HealthDeclaration != null)
        {
            List<bool?> normalizedAnswers = [.. request.HealthDeclaration];
            if (!isFemale && normalizedAnswers.Count > _pregnancyQuestionIndex)
            {
                normalizedAnswers[_pregnancyQuestionIndex] = null;
            }

            profile.HealthAnswers = JsonSerializer.Serialize(normalizedAnswers);
            profile.HasHealthFlag = normalizedAnswers.Any(a => a == true);
            profile.HealthNote = NormalizeOptional(request.HealthNote);
            profile.HealthDeclaredAt = now;
        }
        else
        {
            if (request.HealthNote != null)
            {
                profile.HealthNote = NormalizeOptional(request.HealthNote);
            }

            if (!isFemale && !string.IsNullOrWhiteSpace(profile.HealthAnswers))
            {
                List<bool?>? storedAnswers = JsonSerializer.Deserialize<List<bool?>>(profile.HealthAnswers);
                if (storedAnswers != null && storedAnswers.Count > _pregnancyQuestionIndex && storedAnswers[_pregnancyQuestionIndex] != null)
                {
                    storedAnswers[_pregnancyQuestionIndex] = null;
                    profile.HealthAnswers = JsonSerializer.Serialize(storedAnswers);
                    profile.HasHealthFlag = storedAnswers.Any(a => a == true);
                }
            }
        }

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated member profile for user {UserId}", user.Id);

        return MemberProfileDto.From(user);
    }

    public async Task<CoachProfileDto> GetMyCoachProfileAsync(CancellationToken ct = default)
    {
        User? coach = await _profileRepository.GetCoachWithProfileAsync(_currentUser.UserId, ct);
        if (coach == null)
        {
            throw new NotFoundException("Không tìm thấy hồ sơ huấn luyện viên.");
        }

        return CoachProfileDto.From(coach);
    }

    public async Task<CoachProfileDto> UpdateCoachProfileAsync(
        int coachId,
        UpdateCoachProfileRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_coachValidator, request, ct);

        if (_currentUser.RoleCode != RoleCodes.Manager && _currentUser.UserId != coachId)
        {
            throw new ForbiddenException("Huấn luyện viên chỉ được chỉnh sửa hồ sơ công khai của chính mình.");
        }

        User? coach = await _profileRepository.GetCoachWithProfileForUpdateAsync(coachId, ct);
        if (coach == null)
        {
            throw new NotFoundException($"Không tìm thấy huấn luyện viên với mã {coachId}.");
        }

        if (coach.CoachProfile == null)
        {
            coach.CoachProfile = new CoachProfile
            {
                UserId = coach.Id,
                UpdatedAt = DateTime.UtcNow
            };
            _profileRepository.AddCoachProfile(coach.CoachProfile);
        }

        coach.CoachProfile.PhotoUrl = NormalizeOptional(request.AvatarUrl);
        coach.CoachProfile.Bio = NormalizeOptional(request.Bio);
        coach.CoachProfile.YearsExperience = request.YearsExperience;
        coach.CoachProfile.Specialties = NormalizeOptional(request.Specialties);
        coach.CoachProfile.Certifications = request.Certifications?
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim())
            .ToList();
        coach.CoachProfile.UpdatedAt = DateTime.UtcNow;

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated public coach profile for coach {CoachId}", coachId);

        return CoachProfileDto.From(coach);
    }

    private static string? NormalizeOptional(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}

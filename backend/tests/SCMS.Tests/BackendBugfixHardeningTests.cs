using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Services.Catalog.Sports;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Profiles;
using SCMS.Business.Services.Training.Extended;
using SCMS.Data;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class BackendBugfixHardeningTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public BackendBugfixHardeningTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public void PaginationParamsClampsHugePageWithoutIntOverflow()
    {
        var (page, pageSize) = PaginationParams.Normalize(int.MaxValue, 100);

        Assert.Equal(PaginationParams.MaxPage, page);
        Assert.Equal(100, pageSize);
        long offset = (long)(page - 1) * pageSize;
        Assert.True(offset >= 0 && offset < int.MaxValue);
    }

    [Fact]
    public void ScheduleTimeHelperRejectsExtremeDateOnlyValuesWithValidationException()
    {
        Assert.Throws<ValidationException>(() =>
            ScheduleTimeHelper.ToUtcFromVietnamLocal(DateOnly.MinValue, TimeOnly.MinValue));

        Assert.Throws<ValidationException>(() =>
            ScheduleTimeHelper.VietnamDayEndExclusiveUtc(DateOnly.MaxValue));
    }

    [Fact]
    public void AiPiiScrubberMasksNamesDiacriticsPhoneEmailAndId()
    {
        string raw = "Nguyễn Văn An (Nguyen Van An) số 0909123456 email member.an@kinetra.local CCCD 079099001234 đau nhẹ vai";
        string? scrubbed = AiPiiScrubber.Scrub(raw, ["Nguyễn Văn An", "member.an@kinetra.local", "0909123456", "HV00001"]);

        Assert.NotNull(scrubbed);
        Assert.DoesNotContain("Nguyễn Văn An", scrubbed, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Nguyen Van An", scrubbed, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("0909123456", scrubbed);
        Assert.DoesNotContain("member.an@kinetra.local", scrubbed);
        Assert.DoesNotContain("079099001234", scrubbed);
        Assert.Contains("đau nhẹ vai", scrubbed);
    }

    [Fact]
    public void ValidatorsRejectOmittedMeasuredOnUnsafeAvatarUrlHistoricalDobAndBlankAiExercise()
    {
        var bodyValidator = new SaveBodyMeasurementRequestValidator();
        var bodyResult = bodyValidator.Validate(new SaveBodyMeasurementRequest
        {
            WeightKg = 70m
        });
        Assert.False(bodyResult.IsValid);
        Assert.Contains(bodyResult.Errors, e => e.PropertyName == nameof(SaveBodyMeasurementRequest.MeasuredOn));

        var memberValidator = new UpdateMemberProfileRequestValidator();
        var memberResult = memberValidator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn An",
            DateOfBirth = new DateOnly(1850, 1, 1),
            AvatarUrl = "javascript:alert(1)"
        });
        Assert.False(memberResult.IsValid);
        Assert.Contains(memberResult.Errors, e => e.PropertyName == nameof(UpdateMemberProfileRequest.DateOfBirth));
        Assert.Contains(memberResult.Errors, e => e.PropertyName == nameof(UpdateMemberProfileRequest.AvatarUrl));

        var applyValidator = new ApplyAiRecommendationRequestValidator();
        var applyResult = applyValidator.Validate(new ApplyAiRecommendationRequest
        {
            Title = "Kế hoạch mới",
            SelectedExercises = [new AiExerciseSuggestion { Name = "", SetsReps = "3x10", Notes = "OK" }]
        });
        Assert.False(applyResult.IsValid);
    }

    [PostgresFact]
    public async Task UnauthenticatedAiRequestsAlwaysReturn401Never429()
    {
        for (int i = 0; i < 6; i++)
        {
            using HttpResponseMessage response = await _fixture.Client.PostAsJsonAsync(
                "/api/ai/recommendations",
                new { classId = 1, scope = "CLASS" });

            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }
    }

    [PostgresFact]
    public async Task SportCreateWritesRealGeneratedEntityIdToAuditLog()
    {
        using IServiceScope scope = _fixture.Services.CreateScope();
        AppDbContext db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        ISportRepository repo = scope.ServiceProvider.GetRequiredService<ISportRepository>();

        User manager = await db.Users.AsNoTracking().FirstAsync(u => u.Role.Code == RoleCodes.Manager);
        var service = new SportService(
            repo,
            db,
            new FixedUserAccessor(manager.Id, RoleCodes.Manager),
            new CreateSportRequestValidator(),
            new UpdateSportRequestValidator(),
            NullLogger<SportService>.Instance);

        string uniqueName = $"Pickleball {Guid.NewGuid():N}"[..28];
        SportDto created = await service.CreateAsync(new CreateSportRequest
        {
            Name = uniqueName,
            Description = "Môn test kiểm tra audit log"
        });

        Assert.True(created.Id > 0);

        AuditLog? audit = await db.AuditLogs
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Action == "SPORT_CREATED" && a.EntityCode == uniqueName);

        Assert.NotNull(audit);
        Assert.Equal(created.Id.ToString(System.Globalization.CultureInfo.InvariantCulture), audit!.EntityId);
        Assert.NotEqual("0", audit.EntityId);
    }

    private sealed class FixedUserAccessor : ICurrentUserAccessor
    {
        public FixedUserAccessor(int userId, string roleCode)
        {
            UserId = userId;
            RoleCode = roleCode;
        }

        public int UserId { get; }
        public string RoleCode { get; }
        public bool IsAuthenticated => true;
    }
}

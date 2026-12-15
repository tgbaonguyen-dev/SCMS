using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Profiles;
using SCMS.Business.Services.Public;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Profiles;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class PublicAndProfileServiceTests
{
    [Theory]
    [InlineData(0, 20, 20, "FULL")]
    [InlineData(4, 20, 20, "ALMOST_FULL")]
    [InlineData(5, 20, 20, "AVAILABLE")]
    public void PublicClassSeatBadgeMatchesThreshold(int seatsLeft, short capacity, int thresholdPct, string expected)
    {
        Assert.Equal(expected, PublicClassListItemDto.ComputeSeatBadge(seatsLeft, capacity, thresholdPct));
    }

    [Fact]
    public void PublicCoachHidesRatingWhenFewerThanMinReviews()
    {
        var coach = new User { Id = 2, FullName = "Coach A" };

        PublicCoachDto hidden = PublicCoachDto.From(coach, reviewCount: 2, avgRating: 4.8, minReviewsForRating: 3);
        PublicCoachDto visible = PublicCoachDto.From(coach, reviewCount: 3, avgRating: 4.83, minReviewsForRating: 3);

        Assert.Null(hidden.AvgRating);
        Assert.Equal(4.8, visible.AvgRating);
    }

    [Fact]
    public void MemberProfileValidatorRequiresExact9ParQAnswersWhenProvided()
    {
        var validator = new UpdateMemberProfileRequestValidator();

        var invalid = validator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn A",
            HealthDeclaration = [false, false, false]
        });
        Assert.False(invalid.IsValid);

        var valid = validator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn A",
            HealthDeclaration = [false, null, true, false, null, false, false, null, false]
        });
        Assert.True(valid.IsValid);
    }

    [Fact]
    public async Task UpdateMemberProfilePreservesNullableParQAnswersAndComputesHealthFlag()
    {
        var user = new User
        {
            Id = 10,
            FullName = "Nguyễn Văn A",
            Email = "a@example.com",
            Role = new Role { Code = RoleCodes.Member },
            MemberProfile = new MemberProfile { UserId = 10, DateOfBirth = new DateOnly(1995, 1, 1), MemberCode = "HV0001" }
        };
        var repo = new FakeProfileRepository { User = user };
        var uow = new FakeUow();
        var service = CreateProfileService(repo, uow, new FakeUser(10, RoleCodes.Member));

        MemberProfileDto savedWithOnlyNullAndFalse = await service.UpdateMyMemberProfileAsync(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn A",
            HealthDeclaration = [false, null, false, null, null, false, false, null, null]
        });

        Assert.False(savedWithOnlyNullAndFalse.HasHealthFlag);
        Assert.NotNull(savedWithOnlyNullAndFalse.HealthDeclaration);
        Assert.Equal(9, savedWithOnlyNullAndFalse.HealthDeclaration!.Count);
        Assert.False(savedWithOnlyNullAndFalse.HealthDeclaration[0]);
        Assert.Null(savedWithOnlyNullAndFalse.HealthDeclaration[1]);
        Assert.Null(savedWithOnlyNullAndFalse.HealthDeclaration[8]);

        MemberProfileDto savedWithYes = await service.UpdateMyMemberProfileAsync(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn A",
            HealthDeclaration = [null, null, true, null, null, null, null, null, false]
        });

        Assert.True(savedWithYes.HasHealthFlag);
        Assert.Null(savedWithYes.HealthDeclaration![0]);
        Assert.True(savedWithYes.HealthDeclaration[2]);
        Assert.False(savedWithYes.HealthDeclaration[8]);
    }

    [Fact]
    public async Task UpdateMemberProfileAppliesPregnancyQuestionOnlyToFemaleMembers()
    {
        var user = new User
        {
            Id = 11,
            FullName = "Member B",
            Email = "b@example.com",
            Role = new Role { Code = RoleCodes.Member },
            MemberProfile = new MemberProfile
            {
                UserId = 11,
                DateOfBirth = new DateOnly(1996, 5, 5),
                Gender = "FEMALE",
                MemberCode = "HV0002"
            }
        };
        var repo = new FakeProfileRepository { User = user };
        var uow = new FakeUow();
        var service = CreateProfileService(repo, uow, new FakeUser(11, RoleCodes.Member));

        MemberProfileDto femaleSaved = await service.UpdateMyMemberProfileAsync(new UpdateMemberProfileRequest
        {
            FullName = "Member B",
            Gender = "FEMALE",
            HealthDeclaration = [false, false, false, false, false, false, false, true, false]
        });

        Assert.True(femaleSaved.HasHealthFlag);
        Assert.True(femaleSaved.HealthDeclaration![7]);

        // Switching gender away from FEMALE clears Q8 and recalculates HasHealthFlag even without resending HealthDeclaration.
        MemberProfileDto switchedToMale = await service.UpdateMyMemberProfileAsync(new UpdateMemberProfileRequest
        {
            FullName = "Member B",
            Gender = "MALE"
        });

        Assert.False(switchedToMale.HasHealthFlag);
        Assert.Null(switchedToMale.HealthDeclaration![7]);

        // Submitting Q8 = true while MALE is also coerced to null.
        MemberProfileDto maleSubmit = await service.UpdateMyMemberProfileAsync(new UpdateMemberProfileRequest
        {
            FullName = "Member B",
            Gender = "MALE",
            HealthDeclaration = [false, false, false, false, false, false, false, true, false]
        });

        Assert.False(maleSubmit.HasHealthFlag);
        Assert.Null(maleSubmit.HealthDeclaration![7]);
    }

    [Fact]
    public async Task ProfileReadUsesReadOnlyQueryAndUpdateUsesTrackedQuery()
    {
        var user = new User
        {
            Id = 10,
            FullName = "Nguyễn Văn A",
            Email = "a@example.com",
            Role = new Role { Code = RoleCodes.Member },
            MemberProfile = new MemberProfile { UserId = 10, DateOfBirth = new DateOnly(1995, 1, 1), MemberCode = "HV0001" }
        };
        var repo = new FakeProfileRepository { User = user };
        var uow = new FakeUow();
        var service = CreateProfileService(repo, uow, new FakeUser(10, RoleCodes.Member));

        await service.GetMyMemberProfileAsync();
        Assert.Equal(1, repo.ReadMemberCalls);
        Assert.Equal(0, repo.UpdateMemberCalls);

        await service.UpdateMyMemberProfileAsync(new UpdateMemberProfileRequest { FullName = "Nguyễn Văn B" });
        Assert.Equal(1, repo.UpdateMemberCalls);
        Assert.Equal("Nguyễn Văn B", user.FullName);
        Assert.Equal(1, uow.SaveCalls);
    }

    [Theory]
    [InlineData(5)]
    [InlineData(6)]
    public async Task CoachCannotManageAnyCoachProfile(int targetId)
    {
        var repo = new FakeProfileRepository();
        var service = CreateProfileService(repo, new FakeUow(), new FakeUser(5, RoleCodes.Coach));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetCoachProfileAsync(targetId));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            service.UpdateCoachProfileAsync(targetId, new UpdateCoachProfileRequest { Bio = "Giới thiệu" }));
        Assert.Equal(0, repo.UpdateCoachCalls);
    }

    private static ProfileService CreateProfileService(FakeProfileRepository repo, FakeUow uow, FakeUser user)
    {
        return new ProfileService(
            repo,
            uow,
            user,
            new UpdateMemberProfileRequestValidator(),
            new UpdateCoachProfileRequestValidator(),
            NullLogger<ProfileService>.Instance);
    }

    private sealed class FakeUser : ICurrentUserAccessor
    {
        public FakeUser(int userId, string roleCode)
        {
            UserId = userId;
            RoleCode = roleCode;
        }

        public int UserId { get; }
        public string RoleCode { get; }
        public bool IsAuthenticated => true;
    }

    private sealed class FakeUow : IUnitOfWork
    {
        public int SaveCalls { get; private set; }
        public Task<int> SaveChangesAsync(CancellationToken ct = default) { SaveCalls++; return Task.FromResult(1); }
    }

    private sealed class FakeProfileRepository : IProfileRepository
    {
        public User? User { get; set; }
        public int ReadMemberCalls { get; private set; }
        public int UpdateMemberCalls { get; private set; }
        public int UpdateCoachCalls { get; private set; }

        public Task<User?> GetMemberWithProfileAsync(int userId, CancellationToken ct = default)
        {
            ReadMemberCalls++;
            return Task.FromResult(User);
        }

        public Task<User?> GetMemberWithProfileForUpdateAsync(int userId, CancellationToken ct = default)
        {
            UpdateMemberCalls++;
            return Task.FromResult(User);
        }

        public Task<User?> GetCoachWithProfileAsync(int userId, CancellationToken ct = default) => Task.FromResult(User);

        public Task<User?> GetCoachWithProfileForUpdateAsync(int userId, CancellationToken ct = default)
        {
            UpdateCoachCalls++;
            return Task.FromResult(User);
        }

        public void AddCoachProfile(CoachProfile profile) { }
    }
}

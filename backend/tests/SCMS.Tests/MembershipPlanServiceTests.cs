using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Membership.MembershipPlans;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Membership;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class MembershipPlanServiceTests
{
    [Theory]
    [InlineData(0, 30)]
    [InlineData(500000, 0)]
    [InlineData(500000, 181)]
    public async Task CreateAsyncRejectsInvalidPriceOrDurationOver180Days(long price, short durationDays)
    {
        var repo = new FakeMembershipPlanRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        var request = new CreateMembershipPlanRequest
        {
            Name = "Gói 6 tháng",
            Price = price,
            DurationDays = durationDays,
            IsActive = true
        };

        await Assert.ThrowsAsync<ValidationException>(() => service.CreateAsync(request));
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CreateAsyncMapsIsActiveToIsOnSale()
    {
        var repo = new FakeMembershipPlanRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        MembershipPlanDto dto = await service.CreateAsync(new CreateMembershipPlanRequest
        {
            Name = "  Gói 3 tháng  ",
            Price = 1200000,
            DurationDays = 90,
            Description = "  Tập không giới hạn  ",
            IsActive = true
        });

        Assert.Equal("Gói 3 tháng", dto.Name);
        Assert.True(dto.IsActive);
        Assert.Single(repo.Added);
        Assert.True(repo.Added[0].IsOnSale);
        Assert.Equal(2, uow.SaveCalls);
    }

    [Fact]
    public async Task DeleteAsyncBlocksPlanThatHasBeenSold()
    {
        var plan = new MembershipPlan { Id = 2, Name = "Gói 1 tháng", Price = 500000, DurationDays = 30, IsOnSale = true };
        var repo = new FakeMembershipPlanRepository { Existing = plan, HasSold = true };
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(2));
        Assert.Null(plan.DeletedAt);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task DeleteAsyncSoftDeletesUnsoldPlan()
    {
        var plan = new MembershipPlan { Id = 2, Name = "Gói 1 tháng", Price = 500000, DurationDays = 30, IsOnSale = true };
        var repo = new FakeMembershipPlanRepository { Existing = plan, HasSold = false };
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        await service.DeleteAsync(2);

        Assert.NotNull(plan.DeletedAt);
        Assert.Equal(1, uow.SaveCalls);
    }

    [Fact]
    public async Task GetPublicActiveAsyncReturnsPublicProjection()
    {
        var repo = new FakeMembershipPlanRepository
        {
            PublicPlans =
            [
                new MembershipPlan { Id = 1, Name = "Gói 1 tháng", Price = 500000, DurationDays = 30, IsOnSale = true }
            ]
        };
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        IReadOnlyList<PublicMembershipPlanDto> result = await service.GetPublicActiveAsync();

        Assert.Single(result);
        Assert.Equal("Gói 1 tháng", result[0].Name);
        Assert.Equal(500000, result[0].Price);
        Assert.Equal(30, result[0].DurationDays);
    }

    private static MembershipPlanService CreateService(FakeMembershipPlanRepository repo, FakeUnitOfWork uow)
    {
        return new MembershipPlanService(
            repo,
            uow,
            new FakeCurrentUser(),
            new CreateMembershipPlanRequestValidator(),
            new UpdateMembershipPlanRequestValidator(),
            NullLogger<MembershipPlanService>.Instance);
    }

    private sealed class FakeCurrentUser : ICurrentUserAccessor
    {
        public int UserId => 1;
        public string RoleCode => "MANAGER";
        public bool IsAuthenticated => true;
    }

    private sealed class FakeUnitOfWork : IUnitOfWork
    {
        public int SaveCalls { get; private set; }

        public Task<int> SaveChangesAsync(CancellationToken ct = default)
        {
            SaveCalls++;
            return Task.FromResult(1);
        }
    }

    private sealed class FakeMembershipPlanRepository : IMembershipPlanRepository
    {
        public MembershipPlan? Existing { get; set; }
        public bool HasSold { get; set; }
        public List<MembershipPlan> PublicPlans { get; set; } = [];
        public List<MembershipPlan> Added { get; } = [];

        public Task<(IReadOnlyList<(MembershipPlan Plan, int SoldCount)> Items, int TotalCount)> GetPagedAsync(
            string? search, bool includeInactive, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<(MembershipPlan, int)>, int)>(([], 0));

        public Task<IReadOnlyList<MembershipPlan>> GetPublicActiveAsync(CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<MembershipPlan>>(PublicPlans);

        public Task<(MembershipPlan Plan, int SoldCount)?> GetByIdWithSoldCountAsync(int id, CancellationToken ct = default)
            => Task.FromResult<(MembershipPlan, int)?>(Existing != null && Existing.Id == id ? (Existing, 0) : null);

        public Task<MembershipPlan?> GetByIdAsync(int id, CancellationToken ct = default)
            => Task.FromResult(Existing != null && Existing.Id == id ? Existing : null);

        public Task<MembershipPlan?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
            => Task.FromResult(Existing != null && Existing.Id == id ? Existing : null);

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<bool> HasEverBeenSoldAsync(int planId, CancellationToken ct = default)
            => Task.FromResult(HasSold);

        public Task<int> CountSoldAsync(int planId, CancellationToken ct = default)
            => Task.FromResult(HasSold ? 1 : 0);

        public void Add(MembershipPlan plan)
        {
            plan.Id = 77;
            Added.Add(plan);
        }

        public void AddAuditLog(AuditLog log) { }
    }
}

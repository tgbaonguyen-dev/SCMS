using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class AppDbContextModelTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public AppDbContextModelTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public void UserToMembershipsAndOrdersAreOneToMany()
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var membershipEntity = dbContext.Model.FindEntityType(typeof(Membership));
        var membershipMemberFk = membershipEntity!
            .GetForeignKeys()
            .Single(fk => fk.Properties.Any(p => p.Name == nameof(Membership.MemberId)));

        Assert.False(
            membershipMemberFk.IsUnique,
            "User -> Membership must be 1:N (partial unique index uq_memberships_one_active_per_member only restricts ACTIVE rows).");

        var orderEntity = dbContext.Model.FindEntityType(typeof(Order));
        var orderMemberFk = orderEntity!
            .GetForeignKeys()
            .Single(fk => fk.Properties.Any(p => p.Name == nameof(Order.MemberId)));

        Assert.False(
            orderMemberFk.IsUnique,
            "User -> Order must be 1:N (partial unique index uq_orders_one_pending_membership_per_member only restricts PENDING membership orders).");

        var invoiceEntity = dbContext.Model.FindEntityType(typeof(Invoice));
        var invoiceOriginalFk = invoiceEntity!
            .GetForeignKeys()
            .Single(fk => fk.Properties.Any(p => p.Name == nameof(Invoice.OriginalId)));

        Assert.False(
            invoiceOriginalFk.IsUnique,
            "Invoice -> Original Invoice must be 1:N (one RECEIPT can have multiple ADJUSTMENT invoices plus at most one VOID).");
    }

    [Fact]
    public void UserAndOtpUseEmailAsPrimaryIdentifier()
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var userEntity = dbContext.Model.FindEntityType(typeof(User))!;
        Assert.False(userEntity.FindProperty(nameof(User.Email))!.IsNullable);
        Assert.True(userEntity.FindProperty(nameof(User.Phone))!.IsNullable);

        var otpEntity = dbContext.Model.FindEntityType(typeof(OtpCode))!;
        Assert.False(otpEntity.FindProperty(nameof(OtpCode.Email))!.IsNullable);
    }

    [Theory]
    [InlineData(typeof(Class))]
    [InlineData(typeof(Order))]
    [InlineData(typeof(Payment))]
    [InlineData(typeof(SystemSetting))]
    [InlineData(typeof(Enrollment))]
    [InlineData(typeof(Membership))]
    [InlineData(typeof(SupportTicket))]
    [InlineData(typeof(Room))]
    public void OptimisticConcurrencyEntitiesConfigureXminRowVersion(Type entityType)
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var efEntity = dbContext.Model.FindEntityType(entityType);
        var xminProperty = efEntity!.FindProperty("xmin");

        Assert.NotNull(xminProperty);
        Assert.True(xminProperty!.IsConcurrencyToken);
    }

    [Theory]
    [InlineData(typeof(HolidayClosure), true)]
    [InlineData(typeof(ProgressNote), true)]
    [InlineData(typeof(BodyMeasurement), true)]
    [InlineData(typeof(Sport), false)]
    [InlineData(typeof(Course), false)]
    [InlineData(typeof(MembershipPlan), false)]
    [InlineData(typeof(Class), false)]
    [InlineData(typeof(TrainingPlan), false)]
    [InlineData(typeof(Equipment), false)]
    public void SoftDeleteGlobalQueryFiltersOnlyApplyToLeafEntities(Type entityType, bool expectedHasFilter)
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var efEntity = dbContext.Model.FindEntityType(entityType);
        bool hasFilter = efEntity!.GetDeclaredQueryFilters().Any();

        Assert.Equal(expectedHasFilter, hasFilter);
    }
}

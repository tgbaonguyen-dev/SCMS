using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Membership.CheckIns;
using SCMS.Business.Services.Membership.Memberships;
using SCMS.Business.Services.Support;
using SCMS.Data.Common;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class MembershipAndSupportServiceTests
{
    [Fact]
    public void AdjustMembershipDaysValidatorEnforcesRange1To90()
    {
        var validator = new AdjustMembershipDaysRequestValidator();

        Assert.False(validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 0, Reason = "Bù" }).IsValid);
        Assert.False(validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 91, Reason = "Bù" }).IsValid);
        Assert.True(validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 14, Reason = "Bảo trì hồ bơi" }).IsValid);
    }

    [Fact]
    public void SupportTicketValidatorRequiresRoomForFacilityCategory()
    {
        var validator = new CreateSupportTicketRequestValidator();

        var missingRoom = validator.Validate(new CreateSupportTicketRequest
        {
            Category = TicketCategories.Facility,
            Title = "Hỏng máy chạy bộ",
            Content = "Máy số 3 bị kẹt băng tải",
            RoomId = null
        });
        Assert.False(missingRoom.IsValid);

        var withRoomAndEquipment = validator.Validate(new CreateSupportTicketRequest
        {
            Category = TicketCategories.Facility,
            Title = "Hỏng máy chạy bộ",
            Content = "Máy số 3 bị kẹt băng tải",
            RoomId = 2,
            EquipmentId = 4
        });
        Assert.True(withRoomAndEquipment.IsValid);
    }

    [Theory]
    [InlineData(RoleCodes.Receptionist)]
    [InlineData(RoleCodes.Manager)]
    public async Task PreviewAsyncRequiresMemberIdForStaff(string role)
    {
        MembershipService service = CreateMembershipService(new FakeUser(3, role));

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() =>
            service.PreviewAsync(new PreviewMembershipRequest { PlanId = 1 }));

        Assert.Equal("Vui lòng chọn học viên.", ex.Message);
    }

    [Fact]
    public async Task PurchaseAsyncRequiresMemberIdForReceptionist()
    {
        MembershipService service = CreateMembershipService(new FakeUser(3, RoleCodes.Receptionist));

        await Assert.ThrowsAsync<BusinessException>(() =>
            service.PurchaseAsync(new PurchaseMembershipRequest { PlanId = 1 }));
    }

    [Fact]
    public async Task PurchaseAsyncForbidsMemberBuyingForSomeoneElse()
    {
        MembershipService service = CreateMembershipService(new FakeUser(10, RoleCodes.Member));

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            service.PurchaseAsync(new PurchaseMembershipRequest { PlanId = 1, MemberId = 11 }));
    }

    [Fact]
    public void CheckInValidatorRejectsNonPositiveMemberId()
    {
        var validator = new CreateCheckInRequestValidator();

        Assert.False(validator.Validate(new CreateCheckInRequest { MemberId = 0 }).IsValid);
        Assert.True(validator.Validate(new CreateCheckInRequest { MemberId = 5 }).IsValid);
    }

    [Fact]
    public async Task CheckInServiceUsesValidatorForInvalidMemberId()
    {
        var uow = new FakeUow();
        // Repositories are never reached because validation fails first.
        var service = new CheckInService(
            null!,
            null!,
            uow,
            new FakeUser(3, RoleCodes.Receptionist),
            new CreateCheckInRequestValidator(),
            NullLogger<CheckInService>.Instance);

        await Assert.ThrowsAsync<ValidationException>(() =>
            service.CreateAsync(new CreateCheckInRequest { MemberId = -1 }));
        Assert.Equal(0, uow.SaveCalls);
    }

    private static MembershipService CreateMembershipService(FakeUser user)
    {
        // Repositories are never reached: the member id check runs before any data access.
        return new MembershipService(
            null!,
            null!,
            null!,
            null!,
            new FakeUow(),
            user,
            new AdjustMembershipDaysRequestValidator(),
            NullLogger<MembershipService>.Instance);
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
}

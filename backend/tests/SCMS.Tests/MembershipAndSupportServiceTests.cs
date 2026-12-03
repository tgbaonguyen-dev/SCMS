using SCMS.Business.Services.Membership.Memberships;
using SCMS.Business.Services.Support;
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
}

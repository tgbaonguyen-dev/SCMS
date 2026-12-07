using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Time;
using SCMS.Domain.Entities;

namespace SCMS.Business.Common.Billing;

internal static class OrderMemberValidation
{
    public static void CheckEmergencyContact(MemberProfile? profile)
    {
        if (profile != null && profile.DateOfBirth > ScheduleTimeHelper.TodayVietnam().AddYears(-16) &&
            (string.IsNullOrWhiteSpace(profile.EmergencyContactName) || string.IsNullOrWhiteSpace(profile.EmergencyContactPhone)))
        {
            throw new BusinessException("Học viên dưới 16 tuổi cần có tên và số điện thoại người liên hệ khẩn cấp.");
        }
    }
}

using SCMS.Business.Common.Exceptions;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Scheduling;

internal static class CoachQualification
{
    public static void EnsureAssigned(User coach, int sportId)
    {
        if (!coach.TeachingSports.Any(s => s.Id == sportId && s.DeletedAt == null))
        {
            throw new BusinessException("HLV chưa được gán bộ môn của lớp. Vào Nhân sự để gán môn trước.");
        }
    }
}

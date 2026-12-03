using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Core;

/// <summary>
/// Shared read-scope rule for class training data (UC44-UC47, NFR-1):
/// MANAGER sees everything; MEMBER must have an ENROLLED enrollment in the class;
/// COACH must be the class coach or a substitute of a non-cancelled session of the class.
/// </summary>
public static class TrainingReadAccess
{
    public static async Task EnsureCanReadClassAsync(
        int classId,
        int classCoachId,
        ICurrentUserAccessor currentUser,
        ITrainingCoreRepository repository,
        CancellationToken ct = default)
    {
        string role = currentUser.RoleCode;

        if (role == RoleCodes.Manager)
        {
            return;
        }

        if (role == RoleCodes.Member)
        {
            bool isEnrolled = await repository.IsMemberEnrolledAsync(classId, currentUser.UserId, ct);
            if (!isEnrolled)
            {
                throw new ForbiddenException("Bạn không có quyền xem lớp này.");
            }

            return;
        }

        if (role == RoleCodes.Coach)
        {
            if (classCoachId == currentUser.UserId)
            {
                return;
            }

            bool isSubstitute = await repository.IsSubstituteCoachOfClassAsync(classId, currentUser.UserId, ct);
            if (!isSubstitute)
            {
                throw new ForbiddenException("Bạn chỉ có quyền xem lớp học mình phụ trách hoặc dạy thay.");
            }

            return;
        }

        throw new ForbiddenException("Bạn không có quyền xem dữ liệu tập luyện của lớp này.");
    }
}

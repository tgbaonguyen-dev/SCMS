using SCMS.Business.Common.Exceptions;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling;

internal static class SessionRoomRules
{
    public static async Task<Room> RequireEligibleAsync(
        IRoomRepository rooms, int roomId, Class cls, CancellationToken ct)
    {
        Room? newRoom = await rooms.GetByIdDetailAsync(roomId, ct);
        if (newRoom == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {roomId}.");
        }

        if (newRoom.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Không thể chuyển buổi học sang phòng đã ngừng sử dụng.");
        }

        // FR-2.14: BR-15 (sport) and BR-14 (capacity) block the change even for late changes.
        if (!newRoom.Sports.Any(s => s.Id == cls.Course.SportId))
        {
            throw new BusinessException($"Phòng '{newRoom.Name}' không phù hợp với môn học của lớp.");
        }

        if (newRoom.Capacity < cls.Capacity)
        {
            throw new BusinessException(
                $"Sức chứa phòng '{newRoom.Name}' ({newRoom.Capacity}) nhỏ hơn sĩ số lớp ({cls.Capacity}).");
        }

        return newRoom;
    }
}

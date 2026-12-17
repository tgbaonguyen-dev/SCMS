using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Api.Uploads;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Catalog.Rooms;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class RoomServiceTests
{
    [Fact]
    public async Task CreateAsyncRejectsInactiveSport()
    {
        var roomRepo = new FakeRoomRepository();
        var sportRepo = new FakeSportRepository
        {
            TrackedSports = [new Sport { Id = 1, Name = "Bơi", Status = ActiveStatuses.Inactive }]
        };
        var equipRepo = new FakeEquipmentRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(roomRepo, sportRepo, equipRepo, uow);

        var request = new CreateRoomRequest
        {
            Name = "Hồ bơi 1",
            RoomType = "Hồ bơi",
            Capacity = 30,
            SportIds = [1]
        };

        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(request));
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CreateAsyncRejectsMissingRoomImage()
    {
        var sports = new FakeSportRepository
        {
            TrackedSports = [new Sport { Id = 1, Name = "Yoga", Status = ActiveStatuses.Active }]
        };
        var work = new FakeUnitOfWork();
        var service = CreateService(new FakeRoomRepository(), sports, new FakeEquipmentRepository(), work);
        var request = new CreateRoomRequest
        {
            Name = "Studio A",
            RoomType = "Studio",
            Capacity = 12,
            SportIds = [1],
            ImageUrls = [$"/uploads/rooms/{Guid.NewGuid():N}.png"]
        };

        var error = await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(request));
        Assert.Contains("Ảnh phòng", error.Message);
        Assert.Equal(0, work.SaveCalls);
    }

    [Fact]
    public async Task UpdateAsyncBlocksCapacityReductionWhenClassesConflict()
    {
        var activeSport = new Sport { Id = 1, Name = "Yoga", Status = ActiveStatuses.Active };
        var room = new Room
        {
            Id = 5,
            Name = "Studio A",
            RoomType = "Studio",
            Capacity = 25,
            Status = ActiveStatuses.Active,
            Sports = [activeSport]
        };

        var roomRepo = new FakeRoomRepository
        {
            Existing = room,
            CapacityConflicts = ["Yoga Sáng T2-4-6"]
        };
        var sportRepo = new FakeSportRepository { TrackedSports = [activeSport] };
        var equipRepo = new FakeEquipmentRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(roomRepo, sportRepo, equipRepo, uow);

        var request = new UpdateRoomRequest
        {
            Name = "Studio A",
            RoomType = "Studio",
            Capacity = 15,
            SportIds = [1],
            Status = ActiveStatuses.Active
        };

        var ex = await Assert.ThrowsAsync<ConflictException>(() => service.UpdateAsync(5, request));
        Assert.Contains("Yoga Sáng T2-4-6", ex.Message);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task SyncEquipmentAsyncRejectsBrokenQtyExceedingTotalQty()
    {
        var roomRepo = new FakeRoomRepository();
        var sportRepo = new FakeSportRepository();
        var equipRepo = new FakeEquipmentRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(roomRepo, sportRepo, equipRepo, uow);

        var request = new SyncRoomEquipmentRequest
        {
            Items = [new RoomEquipmentInput { EquipmentId = 1, TotalQty = 5, BrokenQty = 6 }]
        };

        await Assert.ThrowsAsync<ValidationException>(() => service.SyncEquipmentAsync(1, request));
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task SyncEquipmentAsyncAddsUpdatesAndRemovesItems()
    {
        var equip1 = new Equipment { Id = 1, Name = "Thảm yoga", GroupName = "Dụng cụ", Unit = "tấm" };
        var equip2 = new Equipment { Id = 2, Name = "Gạch tập", GroupName = "Dụng cụ", Unit = "viên" };
        var equip3 = new Equipment { Id = 3, Name = "Bóng tập", GroupName = "Dụng cụ", Unit = "quả" };

        var room = new Room
        {
            Id = 7,
            Name = "Studio B",
            RoomType = "Studio",
            Capacity = 20,
            Status = ActiveStatuses.Active,
            RoomEquipments =
            [
                new RoomEquipment { RoomId = 7, EquipmentId = 1, TotalQty = 10, BrokenQty = 1, Equipment = equip1 },
                new RoomEquipment { RoomId = 7, EquipmentId = 2, TotalQty = 20, BrokenQty = 0, Equipment = equip2 }
            ]
        };

        var roomRepo = new FakeRoomRepository
        {
            Existing = room,
            EquipmentsById = new Dictionary<int, Equipment>
            {
                [1] = equip1,
                [2] = equip2,
                [3] = equip3
            }
        };
        var sportRepo = new FakeSportRepository();
        var equipRepo = new FakeEquipmentRepository { ExistingIds = [1, 2, 3] };
        var uow = new FakeUnitOfWork();
        var service = CreateService(roomRepo, sportRepo, equipRepo, uow);

        var request = new SyncRoomEquipmentRequest
        {
            Items =
            [
                new RoomEquipmentInput { EquipmentId = 1, TotalQty = 15, BrokenQty = 2 },
                new RoomEquipmentInput { EquipmentId = 3, TotalQty = 8, BrokenQty = 0 }
            ]
        };

        IReadOnlyList<RoomEquipmentItemDto> result = await service.SyncEquipmentAsync(7, request);

        Assert.Equal(1, uow.SaveCalls);
        Assert.Equal(2, room.RoomEquipments.Count);
        Assert.DoesNotContain(room.RoomEquipments, re => re.EquipmentId == 2);
        Assert.Contains(room.RoomEquipments, re => re.EquipmentId == 1 && re.TotalQty == 15 && re.BrokenQty == 2);
        Assert.Contains(room.RoomEquipments, re => re.EquipmentId == 3 && re.TotalQty == 8 && re.BrokenQty == 0);
        Assert.Equal(2, result.Count);
    }

    private static RoomService CreateService(
        FakeRoomRepository roomRepo,
        FakeSportRepository sportRepo,
        FakeEquipmentRepository equipRepo,
        FakeUnitOfWork uow)
    {
        return new RoomService(
            roomRepo,
            sportRepo,
            equipRepo,
            uow,
            new FakeCurrentUser(),
            new CreateRoomRequestValidator(),
            new UpdateRoomRequestValidator(),
            new SyncRoomEquipmentRequestValidator(),
            NullLogger<RoomService>.Instance,
            new LocalImageUploadService(
                new SrsAlignmentAndUploadsTests.FakeWebHostEnvironment(AppContext.BaseDirectory),
                new FakeCurrentUser(), NullLogger<LocalImageUploadService>.Instance));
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

    private sealed class FakeRoomRepository : IRoomRepository
    {
        public Room? Existing { get; set; }
        public IReadOnlyList<string> CapacityConflicts { get; set; } = [];
        public IReadOnlyList<string> RemovedSportConflicts { get; set; } = [];
        public Dictionary<int, Equipment> EquipmentsById { get; set; } = [];

        public Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(
            string? search, int? sportId, string? status, int? minCapacity, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Room>, int)>(([], 0));

        public Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default)
        {
            if (Existing == null || Existing.Id != id)
            {
                return Task.FromResult<Room?>(null);
            }

            foreach (RoomEquipment item in Existing.RoomEquipments)
            {
                if (item.Equipment == null && EquipmentsById.TryGetValue(item.EquipmentId, out Equipment? eq))
                {
                    item.Equipment = eq;
                }
            }

            return Task.FromResult<Room?>(Existing);
        }

        public Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default)
            => Task.FromResult(Existing != null && Existing.Id == id ? Existing : null);

        public Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default)
            => Task.FromResult(Existing != null && Existing.Id == id ? Existing : null);

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<IReadOnlyList<string>> GetCapacityConflictClassNamesAsync(int roomId, short newCapacity, CancellationToken ct = default)
            => Task.FromResult(CapacityConflicts);

        public Task<IReadOnlyList<string>> GetRemovedSportConflictClassNamesAsync(int roomId, IReadOnlyCollection<int> removedSportIds, CancellationToken ct = default)
            => Task.FromResult(RemovedSportConflicts);

        public void Add(Room room)
        {
            room.Id = 99;
        }

        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeSportRepository : ISportRepository
    {
        public List<Sport> TrackedSports { get; set; } = [];

        public Task<(IReadOnlyList<(Sport Sport, int CourseCount)> Items, int TotalCount)> GetPagedAsync(
            string? search, string? status, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<(Sport, int)>, int)>(([], 0));

        public Task<Sport?> GetByIdAsync(int id, CancellationToken ct = default)
            => Task.FromResult(TrackedSports.FirstOrDefault(s => s.Id == id));

        public Task<Sport?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
            => GetByIdAsync(id, ct);

        public Task<(Sport Sport, int CourseCount)?> GetByIdWithCourseCountAsync(int id, CancellationToken ct = default)
            => Task.FromResult<(Sport, int)?>(null);

        public Task<List<Sport>> GetTrackedByIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default)
            => Task.FromResult(TrackedSports.Where(s => ids.Contains(s.Id)).ToList());

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<bool> HasActiveCoursesAsync(int sportId, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<int> CountActiveCoursesAsync(int sportId, CancellationToken ct = default)
            => Task.FromResult(0);

        public void Add(Sport sport)
        {
        }

        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeEquipmentRepository : IEquipmentRepository
    {
        public HashSet<int> ExistingIds { get; set; } = [];

        public Task<(IReadOnlyList<Equipment> Items, int TotalCount)> GetPagedAsync(
            string? search, string? category, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Equipment>, int)>(([], 0));

        public Task<Equipment?> GetByIdAsync(int id, CancellationToken ct = default)
            => Task.FromResult<Equipment?>(null);

        public Task<Equipment?> GetByIdReadOnlyAsync(int id, CancellationToken ct = default)
            => Task.FromResult<Equipment?>(null);

        public Task<HashSet<int>> GetExistingIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default)
            => Task.FromResult(ids.Where(id => ExistingIds.Contains(id)).ToHashSet());

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<bool> IsAssignedToAnyRoomAsync(int id, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<bool> HasSupportTicketsAsync(int id, CancellationToken ct = default)
            => Task.FromResult(false);

        public void Add(Equipment equipment)
        {
        }

        public void AddAuditLog(AuditLog log) { }
    }
}

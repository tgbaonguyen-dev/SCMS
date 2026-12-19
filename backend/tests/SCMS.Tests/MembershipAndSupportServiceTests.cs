using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Membership.CheckIns;
using SCMS.Business.Services.Membership.Memberships;
using SCMS.Business.Services.Support;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Support;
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

    [Fact]
    public void SupportTicketAndReplyValidatorsEnforceUc17Lengths()
    {
        var ticketValidator = new CreateSupportTicketRequestValidator();
        var replyValidator = new CreateTicketReplyRequestValidator();

        Assert.True(ticketValidator.Validate(new CreateSupportTicketRequest
        {
            Category = TicketCategories.Other,
            Title = new string('a', 150),
            Content = new string('b', 2000)
        }).IsValid);

        Assert.False(ticketValidator.Validate(new CreateSupportTicketRequest
        {
            Category = TicketCategories.Other,
            Title = new string('a', 151),
            Content = "Nội dung hợp lệ"
        }).IsValid);

        Assert.False(ticketValidator.Validate(new CreateSupportTicketRequest
        {
            Category = TicketCategories.Other,
            Title = "Tiêu đề hợp lệ",
            Content = new string('b', 2001)
        }).IsValid);

        Assert.True(replyValidator.Validate(new CreateTicketReplyRequest
        {
            Content = new string('c', 2000)
        }).IsValid);

        Assert.False(replyValidator.Validate(new CreateTicketReplyRequest
        {
            Content = new string('c', 2001)
        }).IsValid);
    }

    [Fact]
    public async Task CreateSupportTicketRejectsEquipmentNotInSelectedRoom()
    {
        var ticketRepo = new FakeSupportTicketRepository();
        var roomRepo = new FakeRoomRepository(new Room
        {
            Id = 2,
            Name = "Phòng Gym 1",
            RoomEquipments =
            [
                new RoomEquipment { RoomId = 2, EquipmentId = 10 }
            ]
        });
        var equipmentRepo = new FakeEquipmentRepository(new Equipment { Id = 99, Name = "Thảm Yoga" });
        var uow = new FakeUow();
        SupportTicketService service = CreateSupportTicketService(
            ticketRepo, roomRepo, equipmentRepo, uow, new FakeUser(5, RoleCodes.Coach));

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() =>
            service.CreateAsync(new CreateSupportTicketRequest
            {
                Category = TicketCategories.Facility,
                Title = "Hỏng thiết bị",
                Content = "Thiết bị bị gãy chốt",
                RoomId = 2,
                EquipmentId = 99
            }));

        Assert.Equal("Thiết bị đã chọn không thuộc phòng này.", ex.Message);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CreateSupportTicketAcceptsEquipmentInSelectedRoom()
    {
        var ticketRepo = new FakeSupportTicketRepository();
        var roomRepo = new FakeRoomRepository(new Room
        {
            Id = 2,
            Name = "Phòng Gym 1",
            RoomEquipments =
            [
                new RoomEquipment { RoomId = 2, EquipmentId = 10 }
            ]
        });
        var equipmentRepo = new FakeEquipmentRepository(new Equipment { Id = 10, Name = "Máy chạy bộ" });
        var uow = new FakeUow();
        SupportTicketService service = CreateSupportTicketService(
            ticketRepo, roomRepo, equipmentRepo, uow, new FakeUser(5, RoleCodes.Coach));

        SupportTicketDetailDto result = await service.CreateAsync(new CreateSupportTicketRequest
        {
            Category = TicketCategories.Facility,
            Title = "Máy chạy bộ số 3 không khởi động",
            Content = "Máy báo lỗi E02 từ sáng nay.",
            RoomId = 2,
            EquipmentId = 10
        });

        Assert.Equal(TicketStatuses.New, result.Status);
        Assert.Equal(1, uow.SaveCalls);
        Assert.Single(ticketRepo.AddedTickets);
    }

    [Fact]
    public async Task AddReplyRejectsDoneTicket()
    {
        var ticket = new SupportTicket
        {
            Id = 7,
            OwnerId = 10,
            CreatedBy = 10,
            Title = "Hỏi lịch học",
            Status = TicketStatuses.Done
        };
        var ticketRepo = new FakeSupportTicketRepository(ticket);
        var uow = new FakeUow();
        SupportTicketService service = CreateSupportTicketService(
            ticketRepo, new FakeRoomRepository(null), new FakeEquipmentRepository(null), uow, new FakeUser(3, RoleCodes.Receptionist));

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() =>
            service.AddReplyAsync(7, new CreateTicketReplyRequest { Content = "Phản hồi thêm" }));

        Assert.Equal("Phiếu hỗ trợ đã hoàn tất, không thể thêm phản hồi.", ex.Message);
        Assert.Equal(0, uow.SaveCalls);
        Assert.Empty(ticketRepo.AddedReplies);
        Assert.Empty(ticketRepo.AddedNotifications);
    }

    [Fact]
    public async Task TicketChangesWakeHandlersAndOwnerWithoutLeakingOtherMembersActivity()
    {
        using var changes = new SupportTicketChanges();
        using var cancel = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        Guid staff = await changes.WaitAsync(null, null, cancel.Token);
        Guid owner = await changes.WaitAsync(10, null, cancel.Token);
        Guid other = await changes.WaitAsync(20, null, cancel.Token);
        var firstTab = changes.WaitAsync(10, owner, cancel.Token);
        var secondTab = changes.WaitAsync(10, owner, cancel.Token);
        var unrelated = changes.WaitAsync(20, other, cancel.Token);

        changes.Publish(10);

        Assert.NotEqual(owner, await firstTab);
        Assert.Equal(await firstTab, await secondTab);
        // A change between two requests must also be observed.
        Assert.NotEqual(staff, await changes.WaitAsync(null, staff, cancel.Token));
        Assert.False(unrelated.IsCompleted);
        await cancel.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => unrelated);
    }

    [Fact]
    public async Task AddReplyNotifiesOwnerWhenStaffRepliesAndSkipsSelfNotification()
    {
        var ticket = new SupportTicket
        {
            Id = 8,
            OwnerId = 10,
            CreatedBy = 10,
            Owner = new User { Id = 10, Role = new Role { Code = RoleCodes.Member } },
            Title = "Hỏi gói tập",
            Status = TicketStatuses.InProgress
        };
        var ticketRepo = new FakeSupportTicketRepository(ticket);
        var uow = new FakeUow();

        using var changes = new SupportTicketChanges();
        SupportTicketService staffService = CreateSupportTicketService(
            ticketRepo, new FakeRoomRepository(null), new FakeEquipmentRepository(null), uow, new FakeUser(3, RoleCodes.Receptionist), changes);
        SupportTicketService ownerService = CreateSupportTicketService(
            ticketRepo, new FakeRoomRepository(null), new FakeEquipmentRepository(null), uow, new FakeUser(10, RoleCodes.Member), changes);
        Guid initial = await ownerService.WaitForChangesAsync(null);
        await staffService.AddReplyAsync(8, new CreateTicketReplyRequest { Content = "Đã kiểm tra cho bạn." });

        Notification notification = Assert.Single(ticketRepo.AddedNotifications);
        Assert.Equal(10, notification.UserId);
        Assert.Equal("TICKET_REPLIED", notification.EventType);
        Assert.Equal("/member/support", notification.Link);

        Assert.NotEqual(initial, await ownerService.WaitForChangesAsync(null));
        Guid staffRevision = await staffService.WaitForChangesAsync(null);
        await ownerService.AddReplyAsync(8, new CreateTicketReplyRequest { Content = "Cảm ơn bạn." });

        Assert.NotEqual(staffRevision, await staffService.WaitForChangesAsync(null));
        Assert.Single(ticketRepo.AddedNotifications);
    }

    [Theory]
    [InlineData(TicketStatuses.New, TicketStatuses.InProgress)]
    [InlineData(TicketStatuses.New, TicketStatuses.Done)]
    [InlineData(TicketStatuses.InProgress, TicketStatuses.Done)]
    public async Task UpdateStatusAllowsOneWayForwardTransitionsAndNotifiesOwner(string initialStatus, string nextStatus)
    {
        var ticket = new SupportTicket
        {
            Id = 9,
            OwnerId = 10,
            CreatedBy = 10,
            Owner = new User { Id = 10, Role = new Role { Code = RoleCodes.Member } },
            Title = "Hỗ trợ thanh toán",
            Status = initialStatus,
            SupportTicketReplies = [new SupportTicketReply { Id = 1, TicketId = 9, AuthorId = 3, Content = "Đã tiếp nhận xử lý." }]
        };
        var ticketRepo = new FakeSupportTicketRepository(ticket);
        var uow = new FakeUow();
        SupportTicketService service = CreateSupportTicketService(
            ticketRepo, new FakeRoomRepository(null), new FakeEquipmentRepository(null), uow, new FakeUser(3, RoleCodes.Receptionist));

        SupportTicketDetailDto updated = await service.UpdateStatusAsync(9, new UpdateTicketStatusRequest { Status = nextStatus });

        Assert.Equal(nextStatus, updated.Status);
        Assert.Equal(1, uow.SaveCalls);
        Notification notification = Assert.Single(ticketRepo.AddedNotifications);
        Assert.Equal(10, notification.UserId);
        Assert.Equal("TICKET_UPDATED", notification.EventType);
        Assert.Equal("/member/support", notification.Link);
    }

    [Theory]
    [InlineData(TicketStatuses.New, TicketStatuses.New)]
    [InlineData(TicketStatuses.InProgress, TicketStatuses.New)]
    [InlineData(TicketStatuses.InProgress, TicketStatuses.InProgress)]
    [InlineData(TicketStatuses.Done, TicketStatuses.New)]
    [InlineData(TicketStatuses.Done, TicketStatuses.InProgress)]
    [InlineData(TicketStatuses.Done, TicketStatuses.Done)]
    public async Task UpdateStatusRejectsBackwardSameOrDoneTransitions(string initialStatus, string nextStatus)
    {
        var ticket = new SupportTicket
        {
            Id = 10,
            OwnerId = 10,
            CreatedBy = 10,
            Title = "Hỗ trợ lớp học",
            Status = initialStatus
        };
        var ticketRepo = new FakeSupportTicketRepository(ticket);
        var uow = new FakeUow();
        SupportTicketService service = CreateSupportTicketService(
            ticketRepo, new FakeRoomRepository(null), new FakeEquipmentRepository(null), uow, new FakeUser(3, RoleCodes.Receptionist));

        await Assert.ThrowsAsync<BusinessException>(() =>
            service.UpdateStatusAsync(10, new UpdateTicketStatusRequest { Status = nextStatus }));

        Assert.Equal(initialStatus, ticket.Status);
        Assert.Equal(0, uow.SaveCalls);
        Assert.Empty(ticketRepo.AddedNotifications);
    }

    private static SupportTicketService CreateSupportTicketService(
        ISupportTicketRepository ticketRepository,
        IRoomRepository roomRepository,
        IEquipmentRepository equipmentRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        SupportTicketChanges? changes = null)
    {
        return new SupportTicketService(
            ticketRepository,
            roomRepository,
            equipmentRepository,
            unitOfWork,
            currentUser,
            new CreateSupportTicketRequestValidator(),
            new CreateTicketReplyRequestValidator(),
            new UpdateTicketStatusRequestValidator(),
            NullLogger<SupportTicketService>.Instance,
            changes ?? new SupportTicketChanges());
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

    private sealed class FakeSupportTicketRepository : ISupportTicketRepository
    {
        private readonly SupportTicket? _existing;

        public FakeSupportTicketRepository(SupportTicket? existing = null)
        {
            _existing = existing;
        }

        public List<SupportTicket> AddedTickets { get; } = [];
        public List<SupportTicketReply> AddedReplies { get; } = [];
        public List<Notification> AddedNotifications { get; } = [];

        public Task<(IReadOnlyList<SupportTicket> Items, int TotalCount)> GetPagedAsync(
            string? status, string? category, int? ownerId, int page, int pageSize, CancellationToken ct = default) =>
            Task.FromResult<(IReadOnlyList<SupportTicket>, int)>(([], 0));

        public Task<SupportTicket?> GetByIdDetailAsync(int id, CancellationToken ct = default) =>
            Task.FromResult(_existing?.Id == id ? _existing : AddedTickets.FirstOrDefault(t => t.Id == id));

        public Task<SupportTicket?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) =>
            Task.FromResult(_existing?.Id == id ? _existing : null);

        public Task<bool> UserExistsAsync(int userId, CancellationToken ct = default) => Task.FromResult(true);

        public Task<SupportTicketReply?> GetReplyDetailAsync(int replyId, CancellationToken ct = default) =>
            Task.FromResult<SupportTicketReply?>(null);

        public void Add(SupportTicket ticket) => AddedTickets.Add(ticket);

        public void AddReply(SupportTicketReply reply) => AddedReplies.Add(reply);

        public void AddNotification(Notification notification) => AddedNotifications.Add(notification);
    }

    private sealed class FakeRoomRepository : IRoomRepository
    {
        private readonly Room? _room;

        public FakeRoomRepository(Room? room)
        {
            _room = room;
        }

        public Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(
            string? search, int? sportId, string? status, int? minCapacity, int page, int pageSize, CancellationToken ct = default) =>
            Task.FromResult<(IReadOnlyList<Room>, int)>(([], 0));

        public Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default) =>
            Task.FromResult(_room?.Id == id ? _room : null);

        public Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default) => Task.FromResult<Room?>(null);

        public Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default) => Task.FromResult<Room?>(null);

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);

        public Task<IReadOnlyList<string>> GetCapacityConflictClassNamesAsync(int roomId, short newCapacity, CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<string>>([]);

        public Task<IReadOnlyList<string>> GetRemovedSportConflictClassNamesAsync(int roomId, IReadOnlyCollection<int> removedSportIds, CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<string>>([]);

        public void Add(Room room) { }

        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeEquipmentRepository : IEquipmentRepository
    {
        private readonly Equipment? _equipment;

        public FakeEquipmentRepository(Equipment? equipment)
        {
            _equipment = equipment;
        }

        public Task<(IReadOnlyList<Equipment> Items, int TotalCount)> GetPagedAsync(
            string? search, string? category, int page, int pageSize, CancellationToken ct = default) =>
            Task.FromResult<(IReadOnlyList<Equipment>, int)>(([], 0));

        public Task<Equipment?> GetByIdAsync(int id, CancellationToken ct = default) =>
            Task.FromResult(_equipment?.Id == id ? _equipment : null);

        public Task<Equipment?> GetByIdReadOnlyAsync(int id, CancellationToken ct = default) =>
            Task.FromResult(_equipment?.Id == id ? _equipment : null);

        public Task<HashSet<int>> GetExistingIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default) =>
            Task.FromResult(new HashSet<int>());

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);

        public Task<bool> IsAssignedToAnyRoomAsync(int id, CancellationToken ct = default) => Task.FromResult(false);

        public Task<bool> HasSupportTicketsAsync(int id, CancellationToken ct = default) => Task.FromResult(false);

        public void Add(Equipment equipment) { }

        public void AddAuditLog(AuditLog log) { }
    }
}

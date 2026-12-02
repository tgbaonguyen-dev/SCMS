using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Room
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string RoomType { get; set; } = null!;

    public short Capacity { get; set; }

    public decimal? AreaM2 { get; set; }

    public string? Location { get; set; }

    public string? Description { get; set; }

    public List<string>? ImageUrls { get; set; }

    public string Status { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual ICollection<Class> Classes { get; set; } = new List<Class>();

    public virtual ICollection<RoomClosure> RoomClosures { get; set; } = new List<RoomClosure>();

    public virtual ICollection<RoomEquipment> RoomEquipments { get; set; } = new List<RoomEquipment>();

    public virtual ICollection<Session> Sessions { get; set; } = new List<Session>();

    public virtual ICollection<SupportTicket> SupportTickets { get; set; } = new List<SupportTicket>();

    public virtual ICollection<Sport> Sports { get; set; } = new List<Sport>();
}

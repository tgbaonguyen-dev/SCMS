using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class RoomEquipment
{
    public int RoomId { get; set; }

    public int EquipmentId { get; set; }

    public int TotalQty { get; set; }

    public int BrokenQty { get; set; }

    public virtual Equipment Equipment { get; set; } = null!;

    public virtual Room Room { get; set; } = null!;
}

namespace SCMS.Domain.Entities;

public interface ICatalogOption
{
    int Id { get; }
    string Name { get; set; }
    static abstract int MaxLength { get; }
    static abstract string EntityType { get; }
}

public sealed class RoomType : ICatalogOption
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public static int MaxLength => 150;
    public static string EntityType => "ROOM_TYPE";
}

public sealed class EquipmentUnit : ICatalogOption
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public static int MaxLength => 50;
    public static string EntityType => "EQUIPMENT_UNIT";
}

using SCMS.Data.Repositories.Payments;

namespace SCMS.Business.Services.Payments;

public sealed record RefundHistoryItemDto(
    int Id,
    string SourceType,
    int SourceId,
    string SourceCode,
    int? MemberId,
    string? MemberName,
    string? MemberCode,
    long Amount,
    DateOnly TransferDate,
    string ReferenceCode,
    string? Note,
    int RecordedBy,
    string RecordedByName,
    DateTime CreatedAt)
{
    public static RefundHistoryItemDto From(RefundHistoryRow row) => new(
        row.Id,
        row.SourceType,
        row.SourceId,
        row.SourceCode,
        row.MemberId,
        row.MemberName,
        row.MemberCode,
        row.Amount,
        row.TransferDate,
        row.ReferenceCode,
        row.Note,
        row.RecordedBy,
        row.RecordedByName,
        row.CreatedAt);
}

namespace SCMS.Data.Repositories.Payments;

public sealed record RefundHistoryRow(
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
    DateTime CreatedAt);

namespace SCMS.Business.Services.Payments;

public sealed record RefundDto(int Id, string SourceType, int SourceId, long Amount,
    DateOnly TransferDate, string ReferenceCode, int RecordedBy, DateTime CreatedAt);

namespace SCMS.Business.Services.Payments;

public sealed record InvoiceDetailDto(InvoiceDto Invoice, IReadOnlyList<InvoiceDto> Revisions, bool HasVoid);

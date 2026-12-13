using Hangfire;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Payments;
using SCMS.Data.Repositories.Payments;

namespace SCMS.Api.Email;

public sealed class PaymentReceiptEmailJob
{
    private readonly IPaymentRepository _payments;
    private readonly IEmailSender _sender;

    public PaymentReceiptEmailJob(IPaymentRepository payments, IEmailSender sender)
    {
        _payments = payments;
        _sender = sender;
    }

    [AutomaticRetry(Attempts = 5)]
    public async Task DeliverAsync(int invoiceId, CancellationToken ct = default)
    {
        InvoiceReadModel? invoice = await _payments.GetInvoiceAsync(invoiceId, ct);
        if (invoice == null || invoice.Kind != "ORIGINAL")
        {
            return;
        }

        var detail = new InvoiceDetailDto(InvoiceDto.From(invoice), [], await _payments.HasVoidInvoiceAsync(invoiceId, ct));
        var receipt = new ReceiptPresentation(detail);
        byte[] pdf = InvoicePdfRenderer.Render(receipt);
        await _sender.SendReceiptAsync(invoice.MemberEmail, receipt, pdf, ct);
    }
}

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

        byte[] pdf = InvoicePdfRenderer.Render(new InvoiceDetailDto(InvoiceDto.From(invoice), [], false));
        await _sender.SendReceiptAsync(invoice.MemberEmail, invoice.ReceiptNo, invoice.Amount, pdf, ct);
    }
}

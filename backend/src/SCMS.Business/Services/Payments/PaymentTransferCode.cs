namespace SCMS.Business.Services.Payments;

public static class PaymentTransferCode
{
    private const string _digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    public static string FromOrderId(int orderId)
    {
        if (orderId <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(orderId));
        }

        int remaining = orderId;
        var characters = new Stack<char>();
        while (remaining > 0)
        {
            characters.Push(_digits[remaining % 36]);
            remaining /= 36;
        }

        return "DH" + new string(characters.ToArray());
    }
}

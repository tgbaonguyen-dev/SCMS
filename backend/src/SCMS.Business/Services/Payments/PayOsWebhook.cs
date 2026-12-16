using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace SCMS.Business.Services.Payments;

internal static class PayOsWebhook
{
    /// <summary>
    /// Detects payOS's documented confirm-webhook connectivity probe so the endpoint returns 200 OK
    /// as a strict no-op without weakening HMAC validation for real payment webhooks.
    /// </summary>
    internal static bool IsVerificationProbe(JsonElement payload)
    {
        if (payload.ValueKind != JsonValueKind.Object ||
            !payload.TryGetProperty("data", out JsonElement data) || data.ValueKind != JsonValueKind.Object ||
            !data.TryGetProperty("orderCode", out JsonElement orderCode) || orderCode.ValueKind != JsonValueKind.Number ||
            !orderCode.TryGetInt64(out long code) || code != 123 ||
            !data.TryGetProperty("description", out JsonElement description) || description.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        return string.Equals(description.GetString(), "VQRIO123", StringComparison.Ordinal);
    }

    internal static bool TryRead(JsonElement payload, string checksumKey, out IncomingPayment? payment)
    {
        payment = null;
        if (string.IsNullOrEmpty(checksumKey) || payload.ValueKind != JsonValueKind.Object ||
            !IsSuccessfulEnvelope(payload) ||
            !payload.TryGetProperty("data", out JsonElement data) || data.ValueKind != JsonValueKind.Object ||
            !payload.TryGetProperty("signature", out JsonElement signature) || signature.ValueKind != JsonValueKind.String ||
            !data.TryGetProperty("orderCode", out JsonElement orderCode) || orderCode.ValueKind != JsonValueKind.Number ||
            !orderCode.TryGetInt64(out long orderId) || orderId <= 0)
        {
            return false;
        }

        string signed = string.Join("&", data.EnumerateObject()
            .OrderBy(property => property.Name, StringComparer.Ordinal)
            .Select(property => $"{property.Name}={SignatureValue(property.Value)}"));
        string expected = Sign(signed, checksumKey);
        string supplied = signature.GetString()!;
        if (supplied.Length != expected.Length || !CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(supplied.ToLowerInvariant()), Encoding.ASCII.GetBytes(expected)))
        {
            return false;
        }

        string? providerRef = null;
        if (data.TryGetProperty("paymentLinkId", out JsonElement link))
        {
            if (link.ValueKind != JsonValueKind.String || string.IsNullOrWhiteSpace(link.GetString()))
            {
                return false;
            }
            providerRef = link.GetString();
        }
        return TryReadTransaction(orderId, data, out payment, providerRef);
    }

    internal static bool TryReadTransaction(long orderId, JsonElement data, out IncomingPayment? payment, string? providerRef = null)
    {
        payment = null;
        if (data.ValueKind != JsonValueKind.Object ||
            !data.TryGetProperty("reference", out JsonElement reference) || reference.ValueKind != JsonValueKind.String ||
            string.IsNullOrWhiteSpace(reference.GetString()) ||
            !data.TryGetProperty("amount", out JsonElement amount) || amount.ValueKind != JsonValueKind.Number ||
            !amount.TryGetInt64(out long value) || value <= 0)
        {
            return false;
        }

        DateTime receivedAt = DateTime.UtcNow;
        if (data.TryGetProperty("transactionDateTime", out JsonElement date))
        {
            if (date.ValueKind != JsonValueKind.String || !DateTime.TryParse(date.GetString(),
                CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out DateTime timestamp))
            {
                return false;
            }

            // payOS timestamps without an offset use Vietnam local time.
            if (timestamp.Kind == DateTimeKind.Unspecified)
            {
                if (timestamp < DateTime.MinValue.AddHours(7))
                {
                    return false;
                }

                receivedAt = DateTime.SpecifyKind(timestamp.AddHours(-7), DateTimeKind.Utc);
            }
            else
            {
                receivedAt = timestamp.ToUniversalTime();
            }
        }

        payment = new IncomingPayment(orderId, reference.GetString()!, value, receivedAt, data.GetRawText(), providerRef);
        return true;
    }

    internal static string Sign(string data, string checksumKey)
    {
        byte[] digest = HMACSHA256.HashData(Encoding.UTF8.GetBytes(checksumKey), Encoding.UTF8.GetBytes(data));
        return Convert.ToHexStringLower(digest);
    }

    private static bool IsSuccessfulEnvelope(JsonElement payload)
    {
        if (payload.TryGetProperty("success", out JsonElement success))
        {
            return success.ValueKind == JsonValueKind.True;
        }

        return payload.TryGetProperty("code", out JsonElement code) &&
            code.ValueKind == JsonValueKind.String &&
            string.Equals(code.GetString(), "00", StringComparison.Ordinal);
    }

    private static string SignatureValue(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.String => value.GetString() is null or "null" or "undefined" ? string.Empty : value.GetString()!,
        JsonValueKind.Null => string.Empty,
        _ => value.GetRawText()
    };
}

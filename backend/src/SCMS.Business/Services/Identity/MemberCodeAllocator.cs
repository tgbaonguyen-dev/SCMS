using System.Globalization;
using System.Security.Cryptography;
using SCMS.Data.Repositories.Identity;

namespace SCMS.Business.Services.Identity;

internal static class MemberCodeAllocator
{
    internal static async Task<string> AllocateAsync(AccountRepository accounts, CancellationToken ct)
    {
        await accounts.LockMemberCodeAllocationAsync(ct);
        for (int attempt = 0; attempt < 32; attempt++)
        {
            int number = RandomNumberGenerator.GetInt32(1, 1_000_000);
            string code = "M" + number.ToString("D6", CultureInfo.InvariantCulture);
            if (!await accounts.MemberCodeExistsAsync(code, ct))
            {
                return code;
            }
        }

        throw new AuthException(503, "MEMBER_CODE_UNAVAILABLE", "Chưa thể tạo mã thành viên, vui lòng thử lại sau.");
    }
}

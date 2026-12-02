using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public sealed class AuthPasswordHasher
{
    private readonly PasswordHasher<User> _hasher;
    private readonly User _dummyAccount = new User();

    public AuthPasswordHasher()
    {
        _hasher = new PasswordHasher<User>(Options.Create(new PasswordHasherOptions { IterationCount = 210_000 }));
        _dummyAccount.PasswordHash = _hasher.HashPassword(_dummyAccount, Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
    }

    public string Hash(User user, string password)
    {
        return _hasher.HashPassword(user, password);
    }

    public PasswordVerificationResult Verify(User? user, string password)
    {
        if (string.IsNullOrEmpty(user?.PasswordHash))
        {
            // Give an unknown account similar password verification work.
            _hasher.VerifyHashedPassword(_dummyAccount, _dummyAccount.PasswordHash!, password);
            return PasswordVerificationResult.Failed;
        }

        try
        {
            return _hasher.VerifyHashedPassword(user, user.PasswordHash, password);
        }
        catch (FormatException)
        {
            return PasswordVerificationResult.Failed;
        }
    }
}

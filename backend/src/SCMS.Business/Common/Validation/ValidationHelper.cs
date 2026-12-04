using FluentValidation;
using FluentValidation.Results;
using ValidationException = SCMS.Business.Common.Exceptions.ValidationException;

namespace SCMS.Business.Common.Validation;

public static class ValidationHelper
{
    public static async Task ValidateAndThrowAsync<T>(
        IValidator<T> validator,
        T instance,
        CancellationToken ct = default)
    {
        ValidationResult result = await validator.ValidateAsync(instance, ct);
        if (!result.IsValid)
        {
            var errors = result.ToDictionary()
                .ToDictionary(
                    kvp => ToCamelCaseKey(kvp.Key),
                    kvp => kvp.Value);
            throw new ValidationException(errors);
        }
    }

    private static string ToCamelCaseKey(string key)
    {
        if (string.IsNullOrEmpty(key))
        {
            return key;
        }

        string[] parts = key.Split('.');
        for (int i = 0; i < parts.Length; i++)
        {
            string part = parts[i];
            if (part.Length > 0 && char.IsUpper(part[0]))
            {
                parts[i] = char.ToLowerInvariant(part[0]) + part[1..];
            }
        }

        return string.Join('.', parts);
    }
}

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
            throw new ValidationException(result.ToDictionary());
        }
    }
}

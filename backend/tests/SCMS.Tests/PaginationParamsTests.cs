using SCMS.Business.Common.Pagination;

namespace SCMS.Tests;

public class PaginationParamsTests
{
    [Theory]
    [InlineData(null, null, 1, 20)]
    [InlineData(0, 0, 1, 20)]
    [InlineData(-5, -10, 1, 20)]
    [InlineData(3, 50, 3, 50)]
    [InlineData(2, 500, 2, 100)]
    public void NormalizeClampsInvalidValues(int? page, int? pageSize, int expectedPage, int expectedSize)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        Assert.Equal(expectedPage, safePage);
        Assert.Equal(expectedSize, safePageSize);
    }
}

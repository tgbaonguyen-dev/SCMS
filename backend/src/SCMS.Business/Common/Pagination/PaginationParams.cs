namespace SCMS.Business.Common.Pagination;

public static class PaginationParams
{
    public const int DefaultPage = 1;
    public const int MaxPage = 100_000;
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;

    public static (int Page, int PageSize) Normalize(int? page, int? pageSize)
    {
        int safePage = page.HasValue && page.Value >= 1
            ? Math.Min(page.Value, MaxPage)
            : DefaultPage;

        int safeSize = pageSize.HasValue && pageSize.Value >= 1
            ? Math.Min(pageSize.Value, MaxPageSize)
            : DefaultPageSize;

        return (safePage, safeSize);
    }
}

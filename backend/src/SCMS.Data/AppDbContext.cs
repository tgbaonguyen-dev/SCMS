using Microsoft.EntityFrameworkCore;
using SCMS.Data.Common;

namespace SCMS.Data;

/// <summary>EF Core context for the SCMS PostgreSQL database; also the unit of work.</summary>
public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options), IUnitOfWork
{
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}

using Microsoft.EntityFrameworkCore;
using SCMS.Data.Common;

namespace SCMS.Data;

/// <summary>
/// Connects to the PostgreSQL database.
/// It is also our Unit of Work: SaveChangesAsync saves every change in one transaction.
/// </summary>
public class AppDbContext : DbContext, IUnitOfWork
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    // Add one DbSet per table here, for example:
    // public DbSet<Room> Rooms { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Loads every IEntityTypeConfiguration class in this project.
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}

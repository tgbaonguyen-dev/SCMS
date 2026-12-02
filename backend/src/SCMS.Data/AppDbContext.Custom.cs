using Microsoft.EntityFrameworkCore;
using SCMS.Data.Common;
using SCMS.Domain.Entities;

namespace SCMS.Data;

/// <summary>
/// Hand-written extensions to the scaffolded AppDbContext.
/// Kept in a separate partial file so re-running "dotnet ef dbcontext scaffold --force"
/// never overwrites IUnitOfWork, xmin concurrency tokens, soft-delete filters, or UpdatedAt tracking.
/// </summary>
public partial class AppDbContext : IUnitOfWork
{
    partial void OnModelCreatingPartial(ModelBuilder modelBuilder)
    {
        // Optimistic concurrency via PostgreSQL system column "xmin"
        modelBuilder.Entity<Class>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<Order>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<Payment>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<SystemSetting>().Property<uint>("xmin").IsRowVersion();

        // Global soft-delete filters only for leaf entities (no required child FKs).
        // Parent catalog tables (Sport, Course, MembershipPlan, Class) intentionally filter
        // "DeletedAt == null" explicitly in catalog queries so historical JOINs (Memberships,
        // Enrollments, Sessions) are never silently dropped when a parent is soft-deleted.
        modelBuilder.Entity<HolidayClosure>().HasQueryFilter(e => e.DeletedAt == null);
        modelBuilder.Entity<ProgressNote>().HasQueryFilter(e => e.DeletedAt == null);
        modelBuilder.Entity<BodyMeasurement>().HasQueryFilter(e => e.DeletedAt == null);
    }

    /// <summary>
    /// Automatically refreshes UpdatedAt (UTC) on modified entities before saving.
    /// </summary>
    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        DateTime utcNow = DateTime.UtcNow;

        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State != EntityState.Modified)
            {
                continue;
            }

            var updatedAtProperty = entry.Properties.FirstOrDefault(p => p.Metadata.Name == "UpdatedAt");
            if (updatedAtProperty != null)
            {
                updatedAtProperty.CurrentValue = utcNow;
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }
}

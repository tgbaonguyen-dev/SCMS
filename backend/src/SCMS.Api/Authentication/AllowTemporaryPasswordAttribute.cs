namespace SCMS.Api.Authentication;

[AttributeUsage(AttributeTargets.Method)]
internal sealed class AllowTemporaryPasswordAttribute : Attribute
{
    public bool AllowRevokedSession { get; set; }
}

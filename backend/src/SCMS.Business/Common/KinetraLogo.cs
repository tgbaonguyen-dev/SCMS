namespace SCMS.Business.Common;

public static class KinetraLogo
{
    public static readonly byte[] Png = LoadLogo();

    private static byte[] LoadLogo()
    {
        using var source = typeof(KinetraLogo).Assembly.GetManifestResourceStream("Kinetra.Logo")
            ?? throw new InvalidOperationException("Missing embedded Kinetra logo.");
        using var buffer = new MemoryStream();
        source.CopyTo(buffer);
        return buffer.ToArray();
    }
}

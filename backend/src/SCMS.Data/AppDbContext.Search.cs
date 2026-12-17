using Microsoft.EntityFrameworkCore;

namespace SCMS.Data;

public partial class AppDbContext
{
    internal const string Accents = "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ";
    internal const string Letters = "aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd";

    [DbFunction("translate", IsBuiltIn = true)]
    public static string Translate(string value, string from, string to)
    {
        for (int i = 0; i < from.Length; i++)
        {
            value = value.Replace(from[i], to[i]);
        }
        return value;
    }
}

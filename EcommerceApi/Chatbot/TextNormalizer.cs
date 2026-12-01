using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace EcommerceApi.Chatbot
{
    // Chuẩn hoá câu tiếng Việt trước khi đưa vào mô hình (dùng chung cho lúc train và lúc dự đoán):
    // chữ thường -> bỏ dấu (đ -> d) -> bỏ ký tự đặc biệt -> thay teencode/viết tắt.
    // Nhờ vậy "Giá bao nhiêu?", "gia bao nhieu", "gia bn" đều về cùng một dạng "gia bao nhieu".
    public static class TextNormalizer
    {
        private static readonly Dictionary<string, string> Teencode = new()
        {
            ["k"] = "khong", ["ko"] = "khong", ["kh"] = "khong", ["hok"] = "khong", ["khum"] = "khong",
            ["bn"] = "bao nhieu", ["bnh"] = "bao nhieu", ["nhiu"] = "nhieu",
            ["sz"] = "size", ["sp"] = "san pham", ["dc"] = "duoc", ["j"] = "gi",
            ["ntn"] = "nhu the nao", ["dh"] = "don hang", ["ck"] = "chuyen khoan",
            ["tks"] = "thanks", ["thank"] = "thanks", ["thx"] = "thanks",
            ["mk"] = "minh", ["mik"] = "minh", ["ad"] = "admin", ["r"] = "roi", ["vs"] = "voi",
            ["oke"] = "ok", ["oki"] = "ok", ["okie"] = "ok", ["nv"] = "nhan vien",
            ["sdt"] = "so dien thoai", ["fs"] = "freeship", ["trc"] = "truoc", ["ib"] = "inbox",
        };

        private static readonly Regex NonWord = new(@"[^a-z0-9\s]", RegexOptions.Compiled);
        private static readonly Regex Spaces = new(@"\s+", RegexOptions.Compiled);

        public static string Normalize(string? text)
        {
            if (string.IsNullOrWhiteSpace(text)) return string.Empty;

            var s = NonWord.Replace(RemoveDiacritics(text.ToLowerInvariant()), " ");
            var words = Spaces.Split(s.Trim())
                .Where(w => w.Length > 0)
                .Select(w => Teencode.TryGetValue(w, out var full) ? full : w);
            return string.Join(' ', words);
        }

        public static string RemoveDiacritics(string text)
        {
            var decomposed = text.Replace('đ', 'd').Replace('Đ', 'D').Normalize(NormalizationForm.FormD);
            var sb = new StringBuilder(decomposed.Length);
            foreach (var c in decomposed)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                    sb.Append(c);
            }
            return sb.ToString().Normalize(NormalizationForm.FormC);
        }
    }
}

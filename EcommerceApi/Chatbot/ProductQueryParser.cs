using System.Globalization;
using System.Text.RegularExpressions;

namespace EcommerceApi.Chatbot
{
    public enum ProductSort { Popular, PriceAsc, PriceDesc }

    // Điều kiện tách được từ câu hỏi của khách: loại sản phẩm, khoảng giá, size, cách sắp xếp, chỉ hàng đang giảm giá
    public record ProductQuery(string? Category, int? MinPrice, int? MaxPrice, string? Size, ProductSort Sort, bool OnSale = false)
    {
        public bool HasPrice => MinPrice != null || MaxPrice != null;

        // Đủ rõ để tìm sản phẩm kể cả khi ML.NET không chắc ý định: có loại sản phẩm + (giá hoặc size)
        public bool IsProductSearch => Category != null && (HasPrice || Size != null);
    }

    // Tách thông tin (entity) trong câu sau khi ML.NET đã xác định ý định.
    // Ví dụ "có áo khoác nào dưới 400k size L không" -> Category = AoKhoac, MaxPrice = 400000, Size = L
    public static class ProductQueryParser
    {
        private static readonly CultureInfo Vi = new("vi-VN");

        // Từ khoá (đã bỏ dấu) -> mã danh mục trong bảng Products. Duyệt theo thứ tự: cụm cụ thể đứng trước
        // ("ao khoac" trước "jean" để "áo khoác jean" là áo khoác; "quan short" trước "kaki" để "quần short kaki" là quần short).
        // "ao" / "quan" đứng cuối: chỉ biết là áo hay quần nói chung (lọc theo tiền tố Ao* / Quan*).
        private static readonly (string Keyword, string Category)[] CategoryKeywords =
        {
            ("ao khoac", "AoKhoac"), ("hoodie", "AoKhoac"), ("bomber", "AoKhoac"), ("cardigan", "AoKhoac"), ("jacket", "AoKhoac"),
            ("so mi", "AoSoMi"), ("somi", "AoSoMi"),
            ("ao thun", "AoThun"), ("ao phong", "AoThun"), ("polo", "AoThun"), ("ba lo", "AoThun"), ("t shirt", "AoThun"),
            ("quan jean", "QuanJean"), ("quan bo", "QuanJean"), ("jeans", "QuanJean"),
            ("quan short", "QuanShort"), ("quan dui", "QuanShort"), ("quan sooc", "QuanShort"), ("short", "QuanShort"),
            ("quan tay", "QuanTay"), ("quan au", "QuanTay"), ("kaki", "QuanTay"), ("jogger", "QuanTay"), ("chinos", "QuanTay"),
            ("cargo", "QuanTay"), ("jean", "QuanJean"),
            ("ao", "Ao"), ("quan", "Quan"),
        };

        private static readonly Dictionary<string, string> CategoryLabels = new()
        {
            ["AoThun"] = "áo thun", ["AoSoMi"] = "áo sơ mi", ["AoKhoac"] = "áo khoác", ["QuanJean"] = "quần jean",
            ["QuanShort"] = "quần short", ["QuanTay"] = "quần tây", ["Ao"] = "áo", ["Quan"] = "quần",
        };

        // 300k, 300 nghìn, 1tr5, 1,2 triệu, 300.000đ, 300000
        private static readonly Regex MillionRegex = new(@"(\d+(?:[.,]\d+)?)\s?(?:tr|trieu|cu)(?![a-z])\s?(\d)?(?!\d)", RegexOptions.Compiled);
        private static readonly Regex ThousandRegex = new(@"(\d+(?:[.,]\d+)?)\s?(?:k|nghin|ngan)(?![a-z])", RegexOptions.Compiled);
        private static readonly Regex FullAmountRegex = new(@"(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d{5,8})(?![\d.,])", RegexOptions.Compiled);
        private static readonly Regex SizeRegex = new(@"\bsize\s?(xxl|xl|s|m|l|\d{2})\b|\b(xxl|xl)\b", RegexOptions.Compiled);

        public static ProductQuery Parse(string message)
        {
            var normalized = TextNormalizer.Normalize(message);
            // Giữ lại dấu chấm, phẩy, gạch ngang để đọc được số tiền "300.000", "1,5tr", "200-300k"
            var plain = TextNormalizer.RemoveDiacritics(message.ToLowerInvariant());
            var (min, max) = ParsePriceRange(plain);
            return new ProductQuery(ParseCategory(normalized), min, max, ParseSize(normalized), ParseSort(normalized), ParseOnSale(normalized));
        }

        private static bool ParseOnSale(string normalized)
        {
            var padded = $" {normalized} ";
            return new[] { " sale ", " giam gia ", " khuyen mai ", " dang giam ", " xa kho ", " xa hang " }.Any(padded.Contains);
        }

        public static string? ParseCategory(string normalized)
        {
            var padded = $" {normalized} ";
            foreach (var (keyword, category) in CategoryKeywords)
            {
                if (padded.Contains($" {keyword} ")) return category;
            }
            return null;
        }

        // Size khách hỏi cụ thể: "co size xl khong", "size 30"
        public static string? ParseSize(string normalized)
        {
            var m = SizeRegex.Match(normalized);
            if (!m.Success) return null;
            return (m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value).ToUpperInvariant();
        }

        private static ProductSort ParseSort(string normalized)
        {
            var padded = $" {normalized} ";
            if (padded.Contains(" re nhat ") || padded.Contains(" gia re ") || padded.Contains(" re re ")) return ProductSort.PriceAsc;
            if (padded.Contains(" dat nhat ") || padded.Contains(" cao cap ") || padded.Contains(" xin nhat ")) return ProductSort.PriceDesc;
            return ProductSort.Popular;
        }

        // Đọc khoảng giá: "dưới 300k", "trên 400k", "từ 200k đến 300k", "200-300k", "khoảng 300k"
        private static (int? Min, int? Max) ParsePriceRange(string plain)
        {
            var amounts = FindAmounts(plain);
            if (amounts.Count == 0) return (null, null);

            if (amounts.Count >= 2)
            {
                var (a, b) = (amounts[0].Value, amounts[1].Value);
                // "200-300k": số đầu không có đơn vị thì lấy theo đơn vị của số sau
                if (a < 1000 && b >= 1000) a *= b >= 1_000_000 ? 1_000_000 : 1000;
                return (Math.Min(a, b), Math.Max(a, b));
            }

            var (index, value) = amounts[0];
            var before = plain[..index];
            var after = plain[index..];
            // So khớp nguyên từ (tránh "hon" nằm trong "khong")
            bool Has(string text, params string[] words) =>
                words.Any(w => Regex.IsMatch(text, $@"(^|[^a-z]){Regex.Escape(w)}($|[^a-z])"));

            if (Has(before, "duoi", "<", "it hon", "nho hon", "khong qua", "toi da", "re hon", "do lai")) return (null, value);
            if (Has(before, "tren", ">", "hon", "toi thieu", "it nhat") || Has(after, "tro len", "tro di")) return (value, null);
            if (Has(after, "tro xuong", "do lai")) return (null, value);
            // "khoảng 300k" hoặc chỉ ghi một con số: lấy ±20%
            return ((int)(value * 0.8), (int)(value * 1.2));
        }

        // Các số tiền trong câu, theo thứ tự xuất hiện (vị trí, giá trị đồng)
        private static List<(int Index, int Value)> FindAmounts(string plain)
        {
            var found = new List<(int Index, int Value)>();
            var taken = new List<(int Start, int End)>();
            bool Overlaps(int start, int length) => taken.Any(t => start < t.End && t.Start < start + length);
            // Số ngay sau "size" / "sz" là size ("size 30", "size 30-32"), không phải tiền
            bool AfterSizeWord(int index) => Regex.IsMatch(plain[..index], @"(size|sz)\s*$");
            void Add(Match m, double value)
            {
                if (Overlaps(m.Index, m.Length) || value < 1000 || AfterSizeWord(m.Index)) return;
                taken.Add((m.Index, m.Index + m.Length));
                found.Add((m.Index, (int)Math.Round(value)));
            }

            foreach (Match m in MillionRegex.Matches(plain))
            {
                var value = ToNumber(m.Groups[1].Value) * 1_000_000;
                if (m.Groups[2].Success) value += int.Parse(m.Groups[2].Value) * 100_000; // 1tr5 = 1.500.000
                Add(m, value);
            }
            // "k" vừa là nghìn vừa là "không": chỉ nhận là tiền khi ra từ 10.000đ ("có 2 màu k" không phải 2.000đ)
            foreach (Match m in ThousandRegex.Matches(plain))
            {
                var thousands = ToNumber(m.Groups[1].Value);
                if (thousands >= 10) Add(m, thousands * 1000);
            }
            foreach (Match m in FullAmountRegex.Matches(plain)) Add(m, double.Parse(m.Value.Replace(".", "").Replace(",", ""), CultureInfo.InvariantCulture));

            // Số trần không đơn vị đứng ngay trước "-" (vd "200-300k") cũng tính, quy đổi ở ParsePriceRange.
            // Chỉ khi số phía sau đã được nhận là tiền: "size 30-32" hay "30-32" không phải khoảng giá
            var dash = Regex.Match(plain, @"(?<![\d.,])(\d{2,3})\s?-\s?(\d)");
            if (dash.Success && !Overlaps(dash.Groups[1].Index, dash.Groups[1].Length) && !AfterSizeWord(dash.Index)
                && found.Any(f => f.Index == dash.Groups[2].Index))
                found.Add((dash.Index, int.Parse(dash.Groups[1].Value)));

            return found.OrderBy(f => f.Index).ToList();
        }

        private static double ToNumber(string text) =>
            double.Parse(text.Replace(',', '.'), CultureInfo.InvariantCulture);

        // Mô tả điều kiện để đưa vào câu trả lời: "áo khoác dưới 400.000đ có size L"
        public static string Describe(ProductQuery q)
        {
            var parts = new List<string>();
            if (q.Category != null && CategoryLabels.TryGetValue(q.Category, out var label)) parts.Add(label);
            if (q.MinPrice != null && q.MaxPrice != null) parts.Add($"từ {Money(q.MinPrice.Value)} đến {Money(q.MaxPrice.Value)}");
            else if (q.MaxPrice != null) parts.Add($"dưới {Money(q.MaxPrice.Value)}");
            else if (q.MinPrice != null) parts.Add($"trên {Money(q.MinPrice.Value)}");
            if (q.Size != null) parts.Add($"có size {q.Size}");
            if (q.OnSale) parts.Add("đang giảm giá");
            if (q.Sort == ProductSort.PriceAsc) parts.Add("giá rẻ nhất trước");
            if (q.Sort == ProductSort.PriceDesc) parts.Add("giá cao nhất trước");
            return string.Join(" ", parts);
        }

        public static string Money(int amount) => amount.ToString("N0", Vi) + "đ";
    }
}

using System.Text.Json;
using WebApi.Models;

namespace EcommerceApi.Sizing
{
    // Size của một sản phẩm so với người mặc. Diff < 0: chật hơn size phù hợp, 0: vừa, > 0: rộng hơn
    public record SizeFit(string Size, int Diff, string Fit);

    // Gợi ý size: size nên chọn (trong số size sản phẩm có), câu giải thích, và độ vừa của từng size
    public record SizeAdvice(string? RecommendedSize, string Message, IReadOnlyList<SizeFit> Fits);

    // Đọc cột Specs của bảng Products (JSON, ví dụ {"material":"Nỉ bông","size":"M,L,XL"})
    public static class ProductSpecs
    {
        public static (string? Material, List<string> Sizes) Read(Product p)
        {
            try
            {
                using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(p.Specs) ? "{}" : p.Specs);
                var root = doc.RootElement;
                string? Get(string name) =>
                    root.ValueKind == JsonValueKind.Object && root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
                        ? v.GetString()
                        : null;

                var sizes = (Get("size") ?? string.Empty)
                    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .ToList();
                return (Get("material"), sizes);
            }
            catch (JsonException)
            {
                return (null, new List<string>());
            }
        }
    }

    // Quy đổi chiều cao / cân nặng ra size. Dùng chung cho chatbot (tư vấn size) và phòng thử đồ ảo.
    public static class SizeAdvisor
    {
        public static readonly string[] LetterSizes = { "S", "M", "L", "XL", "XXL" };

        // Cân nặng -> size áo; người cao từ 1m78 lên thêm 1 size cho đủ dài áo
        public static int RecommendLetterIndex(int? height, int weight)
        {
            var index = weight < 50 ? 0 : weight < 60 ? 1 : weight < 70 ? 2 : weight < 80 ? 3 : 4;
            if (height >= 178 && index < LetterSizes.Length - 1) index++;
            return index;
        }

        // Cân nặng -> số eo quần
        public static int RecommendWaist(int weight) =>
            weight < 50 ? 28 : weight < 56 ? 29 : weight < 62 ? 30 : weight < 68 ? 31 : weight < 75 ? 32 : 34;

        // Chọn size hợp với người mặc trong số size sản phẩm thật sự có, kèm độ vừa của từng size
        public static SizeAdvice Advise(IReadOnlyList<string> sizes, int? height, int weight)
        {
            if (sizes.Count == 0)
                return new SizeAdvice(null, "Sản phẩm chưa cập nhật size, bạn hỏi nhân viên để được tư vấn nhé", Array.Empty<SizeFit>());

            if (sizes.Any(s => s.Contains("free", StringComparison.OrdinalIgnoreCase)))
            {
                var fits = sizes.Select(s => new SizeFit(s, 0, "Vừa (free size)")).ToList();
                return new SizeAdvice(sizes[0], "free size, mặc vừa đa số dáng người", fits);
            }

            // Quần tính theo số eo: 29, 30, 31...
            if (sizes.All(s => int.TryParse(s, out _)))
            {
                var want = RecommendWaist(weight);
                var available = sizes.Select(int.Parse).OrderBy(n => n).ToList();
                var pick = available.FirstOrDefault(n => n >= want, available.Last());
                var fits = sizes.Select(s => FitOf(s, int.Parse(s) - want)).ToList();
                var message = pick == want ? $"bạn nên chọn size {pick}" : $"không có size {want}, size gần nhất là {pick}";
                return new SizeAdvice(pick.ToString(), message, fits);
            }

            // Áo tính theo chữ: S, M, L, XL...
            var wantIndex = RecommendLetterIndex(height, weight);
            int IndexOf(string s) => Array.FindIndex(LetterSizes, l => l.Equals(s, StringComparison.OrdinalIgnoreCase));
            var letters = sizes.Select(IndexOf).Where(i => i >= 0).OrderBy(i => i).ToList();
            if (letters.Count == 0)
                return new SizeAdvice(null, "bạn xem bảng size trên trang sản phẩm nhé", Array.Empty<SizeFit>());

            var pickIndex = letters.Contains(wantIndex) ? wantIndex : letters.FirstOrDefault(i => i > wantIndex, letters.Last());
            var letterFits = sizes.Where(s => IndexOf(s) >= 0).Select(s => FitOf(s, IndexOf(s) - wantIndex)).ToList();
            var letterMessage = pickIndex == wantIndex
                ? $"bạn nên chọn size {LetterSizes[wantIndex]}"
                : $"không có size {LetterSizes[wantIndex]}, size gần nhất là {LetterSizes[pickIndex]}";
            return new SizeAdvice(LetterSizes[pickIndex], letterMessage, letterFits);
        }

        private static SizeFit FitOf(string size, int diff) => new(size, diff, diff switch
        {
            <= -2 => "Chật",
            -1 => "Hơi chật",
            0 => "Vừa",
            1 => "Hơi rộng",
            _ => "Rộng",
        });
    }
}

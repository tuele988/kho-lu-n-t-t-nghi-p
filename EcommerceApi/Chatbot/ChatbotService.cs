using System.Text;
using System.Text.RegularExpressions;
using EcommerceApi.Sizing;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.Models;

namespace EcommerceApi.Chatbot
{
    // Thẻ sản phẩm / thẻ đơn hàng hiển thị trong khung chat
    public record ProductCard(Guid Id, string Name, int Price, int? OldPrice, string Img, string? Material, IReadOnlyList<string> Sizes);
    public record OrderCard(string Code, DateTime CreatedAt, int TotalAmount, string Status, string StatusText);

    // Trả lời của bot. HandOff = true nghĩa là bot không chắc chắn / khách cần người thật -> chuyển cho admin
    public record BotReply(
        string Intent,
        float Confidence,
        string Message,
        bool HandOff,
        IReadOnlyList<ProductCard>? Products = null,
        IReadOnlyList<OrderCard>? Orders = null);

    // Nhận câu hỏi -> phân loại ý định bằng ML.NET -> tách thông tin trong câu -> trả lời (mẫu có sẵn hoặc truy vấn CSDL)
    public class ChatbotService
    {
        private const string HandOffMessage = "Mình đã chuyển câu hỏi của bạn tới nhân viên CSKH, bạn chờ chút nhé! 🙏";
        private const int MaxCards = 4;

        // Từ trong tên sản phẩm nhưng quá chung, hoặc trùng với từ hay gặp trong câu hỏi sau khi bỏ dấu
        // ("cao" - mặc size nào, cao 1m70; "den" - đến/đen; "the" - thế nào/thể thao; "so" - số/sơ mi...).
        // Các từ này chỉ được tính khi khớp nguyên cụm 2 từ với tên sản phẩm (lưng cao, thể thao, sơ mi...).
        private static readonly HashSet<string> GenericWords = new()
        {
            "ao", "quan", "nam", "nu", "unisex", "cao", "den", "the", "thao", "so", "mi", "rong", "ong", "lo", "tay", "trang",
            // Bỏ dấu thì trùng với từ hay gặp trong câu hỏi: có/cổ, nhất/nhạt, đồ/đỏ/đô, tui (tôi)/túi, hợp/hộp, màu/mẫu, đứng/dùng
            "co", "nhat", "do", "tui", "hop", "mau", "dung",
        };

        private static readonly Dictionary<string, string> OrderStatusText = new(StringComparer.OrdinalIgnoreCase)
        {
            ["PENDING"] = "Chờ xử lý",
            ["SHIPPING"] = "Đang giao hàng",
            ["DELIVERED"] = "Đã giao thành công",
            ["CANCELLED"] = "Đã hủy",
        };

        private static readonly Regex HeightRegex = new(@"\b1m\s?(\d{1,2})\b|\b(1[4-9]\d)\s?cm\b|\bcao\s(1[4-9]\d)\b", RegexOptions.Compiled);
        private static readonly Regex WeightRegex = new(@"\b(\d{2,3})\s?(kg|ky|can)\b|\bnang\s(\d{2,3})\b", RegexOptions.Compiled);
        private static readonly Regex MaterialRegex = new(@"\b(chat lieu|chat vai|loai vai|vai gi|vai nao|vai la gi|lam bang gi|lam tu gi)\b", RegexOptions.Compiled);

        // Nội dung trả lời: câu chữ + thẻ sản phẩm / thẻ đơn hàng (nếu có)
        private record Answer(string Text, IReadOnlyList<ProductCard>? Products = null, IReadOnlyList<OrderCard>? Orders = null);

        private readonly IntentClassifier _classifier;
        private readonly AppDbContext _db;
        private readonly float _threshold;
        private List<Product>? _products; // danh sách sản phẩm của lần trả lời hiện tại (tải 1 lần / tin nhắn)

        public ChatbotService(IntentClassifier classifier, AppDbContext db, IConfiguration config)
        {
            _classifier = classifier;
            _db = db;
            _threshold = config.GetValue("Chatbot:ConfidenceThreshold", 0.5f);
        }

        public async Task<BotReply> ReplyAsync(string userId, string message)
        {
            // Hỏi chất liệu: bộ dữ liệu không có ý định này nên nhận ra bằng từ khoá, trả lời từ cột Specs
            if (MaterialRegex.IsMatch(TextNormalizer.Normalize(message)))
            {
                var material = await MaterialAnswerAsync(message);
                if (material != null) return new BotReply("hoi_chat_lieu (từ khoá)", 1f, material.Text, false, material.Products);
            }

            var (intent, confidence) = _classifier.Predict(message);

            // ML.NET không chắc nhưng câu có điều kiện sản phẩm rõ ràng ("áo khoác dưới 200k") -> vẫn tìm sản phẩm
            if (confidence < _threshold && intent != "gap_nhan_vien" && ProductQueryParser.Parse(message).IsProductSearch)
            {
                var search = await ProductAnswerAsync(message);
                return new BotReply("tim_san_pham (từ khoá)", confidence, search.Text, false, search.Products);
            }

            // Độ tin cậy thấp hoặc khách muốn gặp người thật -> nhường cho admin
            if (confidence < _threshold || intent == "gap_nhan_vien")
                return new BotReply(intent, confidence, HandOffMessage, true);

            // Khiếu nại, hủy/sửa đơn phải do nhân viên xử lý: bot trả lời trước rồi chuyển tiếp
            if (intent == "khieu_nai")
                return new BotReply(intent, confidence,
                    "Shop rất xin lỗi vì sự cố với đơn hàng của bạn 🙏 Bạn gửi giúp mình mã đơn và hình ảnh sản phẩm, nhân viên CSKH sẽ xử lý cho bạn ngay.", true);
            if (intent == "huy_doi_don")
                return new BotReply(intent, confidence, await CancelAnswerAsync(userId), true);

            // Sửa các câu trả lời mẫu bên dưới cho đúng chính sách thật của shop
            var answer = intent switch
            {
                "chao_hoi" => new Answer("Chào bạn 👋 Mình là trợ lý AI của shop. Bạn có thể hỏi mình về giá, size, sản phẩm, khuyến mãi, phí ship, thanh toán, đổi trả hoặc tình trạng đơn hàng nhé!"),
                "cam_on" => new Answer("Cảm ơn bạn đã ghé shop ❤️ Cần gì cứ nhắn mình nhé!"),
                "hoi_gia" => await PriceAnswerAsync(message),
                "tim_san_pham" => await ProductAnswerAsync(message),
                "khuyen_mai" => await SaleAnswerAsync(message),
                "hoi_size" => await SizeAnswerAsync(message),
                "phi_ship" => new Answer("🚚 Shop đang MIỄN PHÍ vận chuyển toàn quốc. Nội thành giao 1–2 ngày, các tỉnh 3–5 ngày. Bạn được kiểm tra hàng trước khi nhận."),
                "thanh_toan" => new Answer("💳 Shop hỗ trợ thanh toán khi nhận hàng (COD) và chuyển khoản ngân hàng. Nếu đã chuyển khoản mà chưa thấy đơn cập nhật, nhân viên sẽ kiểm tra giúp bạn."),
                "doi_tra" => new Answer("🔄 Shop hỗ trợ đổi size/đổi mẫu trong 7 ngày kể từ khi nhận hàng (sản phẩm còn tem mác, chưa giặt). Hàng lỗi do shop được đổi miễn phí hoặc hoàn tiền 100%."),
                "tra_cuu_don" => await OrderAnswerAsync(userId),
                _ => null,
            };

            return answer == null
                ? new BotReply(intent, confidence, HandOffMessage, true)
                : new BotReply(intent, confidence, answer.Text, false, answer.Products, answer.Orders);
        }

        // ---------- Tìm sản phẩm ----------

        private async Task<Answer> PriceAnswerAsync(string message)
        {
            var search = await SearchProductsAsync(message);
            if (!search.Understood)
                return new Answer("Bạn muốn hỏi giá sản phẩm nào ạ? Bạn gõ tên hoặc loại sản phẩm (ví dụ: \"giá áo hoodie\", \"quần jean dưới 400k\") để mình báo giá nhé.");
            return ProductListAnswer(search, "Giá sản phẩm bạn hỏi");
        }

        private async Task<Answer> ProductAnswerAsync(string message)
        {
            var search = await SearchProductsAsync(message);
            if (search.Understood) return ProductListAnswer(search, "Mình tìm được các sản phẩm này cho bạn");
            return new Answer("Shop có áo thun, sơ mi, áo khoác, quần jean, quần tây và quần short. Các mẫu bán chạy nhất:",
                search.Products.Select(ToCard).ToList());
        }

        private async Task<Answer> SaleAnswerAsync(string message)
        {
            var search = await SearchProductsAsync(message, onlySale: true);
            if (search.Products.Count == 0)
            {
                // Hỏi một loại hàng không có mẫu nào giảm giá: nói đúng là loại đó chưa sale, gợi ý các mẫu sale khác
                var anySale = (await AllProductsAsync()).Where(IsOnSale).OrderByDescending(Discount).Take(MaxCards).ToList();
                if (anySale.Count == 0)
                    return new Answer("Hiện shop chưa có chương trình giảm giá nào, bạn theo dõi shop để nhận thông báo sale sớm nhất nhé!");
                var kind = ProductQueryParser.Describe(new ProductQuery(search.Query.Category, null, null, null, ProductSort.Popular));
                return new Answer(
                    kind.Length > 0 ? $"Hiện {kind} chưa có mẫu nào giảm giá. Các sản phẩm khác đang sale:" : "🔥 Các sản phẩm đang giảm giá:",
                    anySale.Select(ToCard).ToList());
            }
            // Tiêu đề đã nói "đang giảm giá" nên bỏ điều kiện này khỏi phần mô tả
            return ProductListAnswer(search with { Query = search.Query with { OnSale = false } }, "🔥 Các sản phẩm đang giảm giá");
        }

        private record SearchResult(List<Product> Products, ProductQuery Query, bool Relaxed, bool Understood);

        // Tìm sản phẩm theo câu hỏi: ưu tiên sản phẩm khớp tên, không có thì theo danh mục; sau đó lọc theo khoảng giá / size.
        // Lọc xong không còn gì thì trả các sản phẩm gần nhất (Relaxed) để vẫn có gợi ý cho khách.
        private async Task<SearchResult> SearchProductsAsync(string message, bool onlySale = false)
        {
            var query = ProductQueryParser.Parse(message);
            onlySale |= query.OnSale; // "có quần jean nào đang sale không"
            var all = await AllProductsAsync();
            if (onlySale) all = all.Where(IsOnSale).ToList();

            var byName = MatchByName(all, message);
            List<Product> candidates;
            if (byName.Count == 1 || (byName.Count > 0 && query.Category == null))
            {
                // Gọi đúng tên sản phẩm cụ thể ("hoodie", "quần jean slim"): chỉ lấy sản phẩm đó, không ghi loại vào câu trả lời
                candidates = byName;
                query = query with { Category = null };
            }
            else if (query.Category != null)
            {
                // Gọi cả loại ("áo khoác"): lấy toàn bộ danh mục, kể cả sản phẩm tên không chứa từ đó (Áo Cardigan)
                candidates = all.Where(p => p.Category.StartsWith(query.Category, StringComparison.OrdinalIgnoreCase))
                    .Union(byName)
                    .ToList();
            }
            else
            {
                candidates = all;
            }
            var understood = byName.Count > 0 || query.Category != null || query.HasPrice || query.Size != null || query.OnSale;

            var filtered = candidates.Where(p => InPriceRange(p, query) && HasSize(p, query.Size)).ToList();
            var relaxed = filtered.Count == 0 && candidates.Count > 0;
            IEnumerable<Product> ordered = relaxed
                ? query.MinPrice != null ? candidates.OrderByDescending(p => p.Price) : candidates.OrderBy(p => p.Price)
                : query.Sort switch
                {
                    ProductSort.PriceAsc => filtered.OrderBy(p => p.Price),
                    ProductSort.PriceDesc => filtered.OrderByDescending(p => p.Price),
                    _ when onlySale => filtered.OrderByDescending(Discount), // khuyến mãi: giảm nhiều nhất lên trước
                    _ => filtered.OrderByDescending(p => p.TotalSold),
                };
            return new SearchResult(ordered.Take(MaxCards).ToList(), query, relaxed, understood);
        }

        private static Answer ProductListAnswer(SearchResult search, string title)
        {
            var condition = ProductQueryParser.Describe(search.Query);
            if (search.Products.Count == 0)
                return new Answer(condition.Length > 0 ? $"Shop chưa có sản phẩm {condition} 😢" : "Shop chưa có sản phẩm phù hợp 😢");

            var text = search.Relaxed
                ? $"Shop chưa có sản phẩm {condition}. Bạn tham khảo các mẫu gần nhất nhé:"
                : condition.Length > 0 ? $"{title} ({condition}):" : $"{title}:";
            return new Answer(text, search.Products.Select(ToCard).ToList());
        }

        private static bool IsOnSale(Product p) => p.OldPrice != null && p.OldPrice > p.Price;

        private static double Discount(Product p) => IsOnSale(p) ? 1.0 - (double)p.Price / p.OldPrice!.Value : 0;

        private static bool InPriceRange(Product p, ProductQuery q) =>
            (q.MinPrice == null || p.Price >= q.MinPrice) && (q.MaxPrice == null || p.Price <= q.MaxPrice);

        // Sản phẩm free size coi như vừa mọi size
        private static bool HasSize(Product p, string? size)
        {
            if (size == null) return true;
            var sizes = ProductSpecs.Read(p).Sizes;
            return sizes.Any(s => s.Equals(size, StringComparison.OrdinalIgnoreCase) || s.Contains("free", StringComparison.OrdinalIgnoreCase));
        }

        // Ghép từ khoá trong câu hỏi với tên sản phẩm (đều đã bỏ dấu).
        // Chọn các sản phẩm khớp nhiều từ đặc trưng nhất (hoodie, jean, bomber... và cụm 2 từ: quan tay, so mi, the thao...);
        // từ chung (ao, quan, den...) chỉ dùng để xếp thứ tự, không loại sản phẩm (tránh "đến" khớp "Đen" làm mất các quần jean khác).
        private static List<Product> MatchByName(List<Product> products, string message)
        {
            var normalized = TextNormalizer.Normalize(message);
            var words = normalized.Split(' ').ToHashSet();
            var bigrams = Bigrams(normalized).ToHashSet();
            var typed = AccentedForms(message);

            var scored = products
                .Select(p =>
                {
                    var name = TextNormalizer.Normalize(p.Name);
                    var nameForms = AccentedForms(p.Name);
                    // Khách gõ CÓ dấu thì phải khớp đúng dấu: "rẻ nhất" không khớp "Xanh Nhạt", "có" không khớp "Khoá Cổ".
                    // Gõ không dấu (hoặc từ sinh ra khi chuẩn hoá teencode) thì vẫn so như cũ
                    bool Same(string w) => !typed.TryGetValue(w, out var forms)
                        || forms.Any(f => f == TextNormalizer.RemoveDiacritics(f) || (nameForms.TryGetValue(w, out var nf) && nf.Contains(f)));
                    var nameWords = name.Split(' ').Where(w => words.Contains(w) && Same(w)).Distinct().ToList();
                    var specific = nameWords.Count(w => !GenericWords.Contains(w))
                        + Bigrams(name).Distinct().Count(b => bigrams.Contains(b) && b.Split(' ').All(Same));
                    return (Product: p, Specific: specific, Score: specific * 2 + nameWords.Count);
                })
                .Where(x => x.Specific > 0)
                .ToList();
            if (scored.Count == 0) return new List<Product>();

            var best = scored.Max(x => x.Specific);
            return scored.Where(x => x.Specific == best).OrderByDescending(x => x.Score).Select(x => x.Product).ToList();
        }

        // Từ đã bỏ dấu -> các cách viết có dấu xuất hiện trong câu ("nhat" -> {"nhất"}), để so dấu khi khách gõ có dấu
        private static Dictionary<string, HashSet<string>> AccentedForms(string text)
        {
            var map = new Dictionary<string, HashSet<string>>();
            foreach (var token in Regex.Split(text.ToLowerInvariant(), @"[^\p{L}\p{N}]+"))
            {
                if (token.Length == 0) continue;
                var key = TextNormalizer.RemoveDiacritics(token);
                if (!map.TryGetValue(key, out var set)) map[key] = set = new HashSet<string>();
                set.Add(token);
            }
            return map;
        }

        // Tối đa 3 sản phẩm khớp tên nhất (dùng cho hỏi size, chất liệu)
        private async Task<List<Product>> FindProductsAsync(string message)
        {
            var products = await AllProductsAsync();
            return MatchByName(products, message).OrderByDescending(p => p.TotalSold).Take(3).ToList();
        }

        // ChatbotService là Scoped (một lần xử lý tin nhắn) -> mỗi tin nhắn chỉ đọc bảng Products một lần
        private async Task<List<Product>> AllProductsAsync() =>
            _products ??= await _db.Products.AsNoTracking().ToListAsync();

        private static IEnumerable<string> Bigrams(string normalized)
        {
            var w = normalized.Split(' ');
            for (var i = 0; i + 1 < w.Length; i++) yield return $"{w[i]} {w[i + 1]}";
        }

        private static ProductCard ToCard(Product p)
        {
            var (material, sizes) = ProductSpecs.Read(p);
            return new ProductCard(p.Id, p.Name, p.Price, IsOnSale(p) ? p.OldPrice : null, p.Img, material, sizes);
        }

        // ---------- Chất liệu, size ----------

        // Chất liệu của sản phẩm khách nhắc tới; không rõ sản phẩm nào thì trả null để ML.NET xử lý như bình thường
        private async Task<Answer?> MaterialAnswerAsync(string message)
        {
            var products = await FindProductsAsync(message);
            if (products.Count == 0) return null;

            var sb = new StringBuilder();
            foreach (var p in products)
            {
                var material = ProductSpecs.Read(p).Material;
                sb.Append("• ").Append(p.Name).Append(": ")
                  .AppendLine(string.IsNullOrWhiteSpace(material) ? "shop chưa cập nhật chất liệu, nhân viên sẽ báo bạn sau nhé" : $"chất liệu {material}");
            }
            return new Answer(sb.ToString().TrimEnd(), products.Select(ToCard).ToList());
        }

        // Tư vấn size: khách nhắc tới sản phẩm cụ thể thì dùng size thật của sản phẩm đó, không thì tư vấn chung
        private async Task<Answer> SizeAnswerAsync(string message)
        {
            var text = TextNormalizer.Normalize(message);
            var height = ParseHeight(text);
            var weight = ParseWeight(text);
            var asked = ProductQueryParser.ParseSize(text);

            var products = await FindProductsAsync(message);
            if (products.Count == 0) return new Answer(GeneralSizeAnswer(height, weight));

            var sb = new StringBuilder();
            foreach (var p in products)
            {
                var sizes = ProductSpecs.Read(p).Sizes;
                sb.Append("• ").Append(p.Name).Append(": ");
                if (sizes.Count == 0)
                {
                    sb.AppendLine("shop chưa cập nhật size, nhân viên sẽ báo bạn sau nhé");
                    continue;
                }

                sb.Append("có size ").Append(string.Join(", ", sizes));
                if (asked != null)
                    sb.Append(sizes.Contains(asked, StringComparer.OrdinalIgnoreCase) ? $" → có size {asked} ✔" : $" → không có size {asked}");
                if (weight != null)
                    sb.Append(" → ").Append(SizeAdvisor.Advise(sizes, height, weight.Value).Message);
                sb.AppendLine();
            }
            if (weight == null && asked == null)
                sb.Append("Bạn cho mình xin chiều cao, cân nặng (ví dụ \"1m70 65kg\") để mình chọn size vừa nhất nhé.");
            return new Answer(sb.ToString().TrimEnd(), products.Select(ToCard).ToList());
        }

        // Không rõ sản phẩm: gợi ý theo bảng quy đổi chung
        private static string GeneralSizeAnswer(int? height, int? weight)
        {
            if (weight == null)
            {
                return "Bạn cho mình xin chiều cao, cân nặng và tên sản phẩm (ví dụ: \"hoodie 1m70 65kg\") để tư vấn size chính xác nhé.\n" +
                       "Tham khảo nhanh: S < 50kg · M 50–59kg · L 60–69kg · XL 70–79kg · XXL ≥ 80kg.";
            }

            var who = height != null ? $"cao {height}cm, nặng {weight}kg" : $"nặng {weight}kg";
            return $"Với {who}, bạn nên chọn size {SizeAdvisor.LetterSizes[SizeAdvisor.RecommendLetterIndex(height, weight.Value)]} cho áo " +
                   $"và size {SizeAdvisor.RecommendWaist(weight.Value)} cho quần jean/quần tây. Nếu thích mặc rộng (oversize) thì lên thêm 1 size nhé.";
        }

        private static int? ParseHeight(string text)
        {
            var m = HeightRegex.Match(text);
            if (!m.Success) return null;
            if (m.Groups[1].Success)
            {
                var cm = m.Groups[1].Value;
                return 100 + int.Parse(cm.Length == 1 ? cm + "0" : cm); // 1m7 -> 170, 1m65 -> 165
            }
            return int.Parse(m.Groups[2].Success ? m.Groups[2].Value : m.Groups[3].Value);
        }

        private static int? ParseWeight(string text)
        {
            var m = WeightRegex.Match(text);
            if (!m.Success) return null;
            return int.Parse(m.Groups[1].Success ? m.Groups[1].Value : m.Groups[3].Value);
        }

        // ---------- Đơn hàng ----------

        private async Task<Answer> OrderAnswerAsync(string userId)
        {
            if (!Guid.TryParse(userId, out var uid))
                return new Answer("Bạn vui lòng đăng nhập để mình tra cứu đơn hàng nhé. Nếu đặt hàng khi chưa đăng nhập, bạn gửi mã đơn để nhân viên kiểm tra giúp.");

            var orders = await _db.Orders.AsNoTracking()
                .Where(o => o.UserId == uid)
                .OrderByDescending(o => o.CreatedAt)
                .Take(3)
                .Select(o => new { o.Id, o.Status, o.TotalAmount, o.CreatedAt })
                .ToListAsync();
            if (orders.Count == 0)
                return new Answer("Mình chưa thấy đơn hàng nào trong tài khoản của bạn.");

            var cards = orders
                .Select(o => new OrderCard(OrderCode(o.Id), o.CreatedAt, o.TotalAmount, o.Status.ToUpperInvariant(),
                    OrderStatusText.TryGetValue(o.Status, out var s) ? s : o.Status))
                .ToList();
            return new Answer("Các đơn hàng gần nhất của bạn:", Orders: cards);
        }

        // Bot không tự hủy/sửa đơn, chỉ cho khách biết đơn gần nhất còn hủy được không rồi chuyển nhân viên
        private async Task<string> CancelAnswerAsync(string userId)
        {
            const string forward = " Mình đã chuyển yêu cầu cho nhân viên CSKH, bạn chờ chút nhé!";
            if (!Guid.TryParse(userId, out var uid))
                return "Bạn gửi giúp mình mã đơn hàng cần hủy/sửa nhé." + forward;

            var order = await _db.Orders.AsNoTracking()
                .Where(o => o.UserId == uid)
                .OrderByDescending(o => o.CreatedAt)
                .Select(o => new { o.Id, o.Status })
                .FirstOrDefaultAsync();
            if (order == null)
                return "Mình chưa thấy đơn hàng nào trong tài khoản của bạn." + forward;

            var code = OrderCode(order.Id);
            return order.Status.ToUpperInvariant() switch
            {
                "PENDING" => $"Đơn #{code} đang chờ xử lý nên vẫn hủy được: bạn vào mục \"Đơn hàng\" ở đầu trang rồi bấm \"Hủy đơn\" nhé. Cần sửa địa chỉ hay số lượng thì cứ nhắn, nhân viên CSKH sẽ hỗ trợ bạn.",
                "SHIPPING" => $"Đơn #{code} đang được giao nên không hủy được nữa, bạn có thể đổi/trả sau khi nhận hàng.{forward}",
                _ => $"Đơn gần nhất #{code} đang ở trạng thái \"{(OrderStatusText.TryGetValue(order.Status, out var s) ? s : order.Status)}\".{forward}",
            };
        }

        private static string OrderCode(Guid id) => id.ToString().Substring(0, 8).ToUpperInvariant();
    }
}

// Kiểm tra các lỗi đã sửa sau đợt rà soát code: chatbot ghép nhầm tên / đọc nhầm giá / trả lời sale,
// API sản phẩm nhận dữ liệu sai, đăng ký bấm đúp, một khách đánh giá nhiều lần
using System.Net;
using System.Text.Json;
using EcommerceApi.Tests.Infrastructure;
using Microsoft.AspNetCore.SignalR.Client;

namespace EcommerceApi.Tests.Suites;

public static class BugFixTests
{
    public static async Task Run(TestApi api, Accounts acc)
    {
        var Str = TestApi.Str;
        var Check = api.Check;
        var uid = Str(acc.User, "id");
        var products = (await api.Send(HttpMethod.Get, "/api/products")).Body.EnumerateArray().ToList();
        List<string> CardNames(JsonElement reply) =>
            reply.ValueKind == JsonValueKind.Object && reply.TryGetProperty("products", out var ps) && ps.ValueKind == JsonValueKind.Array
                ? ps.EnumerateArray().Select(p => Str(p, "name")).ToList() : new();

        // ===== Chatbot (hỏi qua SignalR như khách thật) =====
        var chat = api.Hub("/chatHub", acc.UserToken);
        await chat.StartAsync();
        await chat.InvokeAsync<JsonElement>("JoinChat", uid, "User");

        // "rẻ nhất" trước đây khớp "Xanh Nhạt" (bỏ dấu đều là "nhat") -> chỉ xét vài mẫu có chữ Nhạt
        var cheapest = products.Min(p => int.Parse(Str(p, "price")));
        var r1 = await api.AskBot(chat, uid, "Sản phẩm nào rẻ nhất vậy shop?");
        var first = CardNames(r1).FirstOrDefault();
        var firstPrice = products.FirstOrDefault(p => Str(p, "name") == first);
        Check("\"Sản phẩm nào rẻ nhất?\" → gợi ý đúng mẫu rẻ nhất shop (không bị khớp nhầm \"Nhạt\")",
            first != null && firstPrice.ValueKind == JsonValueKind.Object && int.Parse(Str(firstPrice, "price")) == cheapest,
            $"bot: {string.Join(", ", CardNames(r1))}; rẻ nhất shop {cheapest:N0}đ");

        // "tui" (tôi) trước đây khớp "Túi Hộp"
        var r2 = await api.AskBot(chat, uid, "tui cao 1m70 nặng 65kg thì mặc size gì");
        Check("\"tui cao 1m70...\" → không tư vấn nhầm các mẫu \"Túi Hộp\"", !CardNames(r2).Any(n => n.Contains("Túi")),
            $"bot: {Str(r2, "message").Split('\n')[0]}");

        // Khách gõ có dấu "có" không còn khớp "Khoá Cổ" / "Có Mũ"
        var r3 = await api.AskBot(chat, uid, "quần tây ống đứng đen có giảm giá không");
        Check("\"quần tây ... có giảm giá không\" → không lẫn Hoodie Khoá Cổ / Áo Gió Có Mũ",
            !CardNames(r3).Any(n => n.Contains("Cổ") || n.Contains("Có Mũ")), $"bot: {string.Join(", ", CardNames(r3))}");

        // "30 k" (k = không) và "30-32" (size) trước đây bị đọc thành giá 24.000đ–36.000đ
        var r4 = await api.AskBot(chat, uid, "quần jean size 30-32 còn không shop");
        Check("\"quần jean size 30-32\" → không bị hiểu thành khoảng giá", !Str(r4, "message").Contains("đến 36"), Str(r4, "message").Split('\n')[0]);

        // Loại hàng không có mẫu nào sale: trước đây bot nói "shop chưa có chương trình giảm giá nào"
        var adminProducts = (await api.Send(HttpMethod.Get, "/api/admin/products", token: acc.AdminToken)).Body.EnumerateArray()
            .Where(p => Str(p, "category") == "QuanShort").ToList();
        foreach (var p in adminProducts.Where(p => Str(p, "oldPrice").Length > 0))
        {
            var dict = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(p.GetRawText())!;
            dict["oldPrice"] = JsonSerializer.SerializeToElement<int?>(null);
            await api.Send(HttpMethod.Put, $"/api/admin/products/{Str(p, "id")}", dict, acc.AdminToken);
        }
        var r5 = await api.AskBot(chat, uid, "quần short có đang sale không shop");
        Check("Hỏi sale một loại không có mẫu giảm giá → nói đúng loại đó, vẫn gợi ý mẫu đang sale khác",
            Str(r5, "message").Contains("quần short") && !Str(r5, "message").Contains("chưa có chương trình giảm giá nào") && CardNames(r5).Count > 0,
            Str(r5, "message").Split('\n')[0]);
        await chat.StopAsync();

        // ===== API sản phẩm =====
        // Chỉ gửi các trường có giá trị (Id kiểu Guid không nhận null)
        object NewProduct(object? specs, Guid? id = null, object? comments = null)
        {
            var body = new Dictionary<string, object?>
            {
                ["name"] = "Áo Test BugFix", ["category"] = "AoThun", ["img"] = "/img/x.jpg", ["desc"] = "x",
                ["price"] = 199000, ["stock"] = 5, ["specs"] = specs,
            };
            if (id != null) body["id"] = id;
            if (comments != null) body["comments"] = comments;
            return body;
        }
        var badSpecs = await api.Send(HttpMethod.Post, "/api/admin/products", NewProduct("M,L"), acc.AdminToken);
        Check("Tạo sản phẩm specs không phải JSON → 400 (trước đây 500)", badSpecs.Code == HttpStatusCode.BadRequest, Str(badSpecs.Body, "message"));
        var existingId = Guid.Parse(Str(products[0], "id"));
        var withId = await api.Send(HttpMethod.Post, "/api/admin/products", NewProduct("{\"size\":\"M,L\"}", existingId), acc.AdminToken);
        Check("Tạo sản phẩm gửi kèm Id đã tồn tại → server tự sinh Id mới (trước đây 500)",
            withId.Code == HttpStatusCode.Created && Str(withId.Body, "id") != existingId.ToString(), "");
        var injected = await api.Send(HttpMethod.Post, "/api/admin/products",
            NewProduct("{}", null, new[] { new { userId = Str(acc.User2, "id"), content = "Bình luận giả", rating = 1 } }), acc.AdminToken);
        // Chặn ở bước kiểm tra dữ liệu (400) hoặc tạo sản phẩm nhưng bỏ mảng comments – miễn là không có bình luận giả
        var injectedComments = injected.Code == HttpStatusCode.Created
            ? (await api.Send(HttpMethod.Get, $"/api/products/{Str(injected.Body, "id")}/comments")).Body.GetArrayLength()
            : 0;
        Check("Body tạo sản phẩm kèm \"comments\" → không tạo được bình luận đứng tên người khác",
            (injected.Code == HttpStatusCode.Created || injected.Code == HttpStatusCode.BadRequest) && injectedComments == 0,
            $"{(int)injected.Code}, {injectedComments} bình luận");

        // ===== Đăng ký bấm đúp =====
        var email = $"double.{Guid.NewGuid().ToString("N")[..6]}@gmail.com";
        var both = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ =>
            api.Send(HttpMethod.Post, "/api/auth/register", new { email, password = "123456", name = "Bấm Đúp" })));
        Check("Đăng ký cùng email 2 lần cùng lúc → 1 thành công, 1 báo \"Email đã tồn tại\" (không lỗi 500)",
            both.Count(b => b.Code == HttpStatusCode.Created) == 1 && both.Count(b => b.Code == HttpStatusCode.BadRequest) == 1,
            string.Join(", ", both.Select(b => (int)b.Code)));

        // ===== Mỗi khách 1 đánh giá / sản phẩm =====
        var product = Str(products[5], "id");
        var c1 = await api.Send(HttpMethod.Post, "/api/comments", new { productId = product, content = "Lần 1", rating = 1 }, acc.User2Token);
        var c2 = await api.Send(HttpMethod.Post, "/api/comments", new { productId = product, content = "Lần 2, đổi ý", rating = 5 }, acc.User2Token);
        var mine = (await api.Send(HttpMethod.Get, $"/api/products/{product}/comments")).Body.EnumerateArray()
            .Where(c => Str(c, "id") == Str(c1.Body, "id")).ToList();
        Check("Khách đánh giá lại cùng sản phẩm → sửa đánh giá cũ, không thêm đánh giá thứ hai",
            c1.Code == HttpStatusCode.Created && c2.Code == HttpStatusCode.OK && Str(c2.Body, "id") == Str(c1.Body, "id")
            && mine.Count == 1 && Str(mine[0], "rating") == "5",
            $"{(int)c1.Code} → {(int)c2.Code}, số sao hiện tại {(mine.Count == 1 ? Str(mine[0], "rating") : "?")}");
    }
}

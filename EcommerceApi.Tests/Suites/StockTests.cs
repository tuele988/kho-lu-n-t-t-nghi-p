// Kiểm tra tồn kho + tranh chấp khi nhiều người mua cùng lúc (chạy trên PostgreSQL thật)
using System.Net;
using System.Text.Json;
using EcommerceApi.Tests.Infrastructure;

using SendFn = System.Func<System.Net.Http.HttpMethod, string, object?, string?, System.Threading.Tasks.Task<(System.Net.HttpStatusCode Code, System.Text.Json.JsonElement Body)>>;

namespace EcommerceApi.Tests.Suites;

public static class StockTests
{
    public static async Task Run(
        SendFn send, Func<JsonElement, string, string> str, Action<string, bool, string> check,
        Func<string, string, Task<(string Token, JsonElement User)>> login,
        string adminToken, string userToken, string user2Token)
    {
        TestLog.Write("\n===== TỒN KHO =====");

        async Task<JsonElement> Product(string name)
        {
            var list = (await send(HttpMethod.Get, "/api/admin/products", null, adminToken)).Body;
            return list.EnumerateArray().First(p => str(p, "name") == name);
        }
        int Int(JsonElement e, string prop) => int.Parse(str(e, prop));

        // Admin sửa tồn kho qua API (gửi kèm version đang thấy)
        async Task<(HttpStatusCode Code, JsonElement Body)> SetStock(JsonElement product, int stock)
        {
            var dict = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(product.GetRawText())!;
            dict["stock"] = JsonSerializer.SerializeToElement(stock);
            return await send(HttpMethod.Put, $"/api/admin/products/{str(product, "id")}", dict, adminToken);
        }

        object Order(params (JsonElement Product, int Qty, string Size)[] lines) => new
        {
            address = "1 Nguyễn Huệ", phone = "0901234567",
            items = lines.Select(l => new { productId = str(l.Product, "id"), quantity = l.Qty, price = 0, size = l.Size, color = (string?)null }).ToArray(),
        };

        // 1. Seed có tồn kho; sản phẩm hết hàng / còn 1 đúng như dữ liệu mẫu
        var soldOut = await Product("Áo Polo Phối Màu Trắng Xám");
        var lastOne = await Product("Áo Khoác Lông Cừu Xanh Navy");
        check("Seed: sản phẩm hết hàng = 0, sản phẩm demo còn đúng 1", Int(soldOut, "stock") == 0 && Int(lastOne, "stock") == 1,
            $"stock {Int(soldOut, "stock")} / {Int(lastOne, "stock")}, version (xmin) = {str(lastOne, "version")}");

        // 2. Hết hàng thì không bán được
        var r = await send(HttpMethod.Post, "/api/orders", Order((soldOut, 1, "M")), userToken);
        check("Đặt sản phẩm hết hàng → 409", r.Code == HttpStatusCode.Conflict, str(r.Body, "message"));

        // 3. Đặt nhiều hơn số còn lại; tách 2 dòng khác size của cùng sản phẩm cũng bị gộp lại để kiểm tra
        r = await send(HttpMethod.Post, "/api/orders", Order((lastOne, 2, "L")), userToken);
        check("Đặt 2 khi kho còn 1 → 409", r.Code == HttpStatusCode.Conflict, str(r.Body, "message"));
        r = await send(HttpMethod.Post, "/api/orders", Order((lastOne, 1, "M"), (lastOne, 1, "L")), userToken);
        check("Tách 2 dòng size M + L (tổng 2) khi kho còn 1 → 409", r.Code == HttpStatusCode.Conflict, str(r.Body, "message"));
        var noChange = await Product("Áo Khoác Lông Cừu Xanh Navy");
        check("Đơn bị từ chối không trừ kho", Int(noChange, "stock") == 1, "");

        // 4. Đơn gồm 2 sản phẩm, 1 sản phẩm thiếu hàng → không trừ kho sản phẩm còn lại (rollback cả đơn)
        var bomber = await Product("Áo Khoác Bomber Varsity Đen");
        r = await send(HttpMethod.Post, "/api/orders", Order((bomber, 1, "L"), (soldOut, 1, "M")), userToken);
        var bomberAfter = await Product("Áo Khoác Bomber Varsity Đen");
        check("Đơn 2 sản phẩm có 1 dòng hết hàng → 409, sản phẩm kia giữ nguyên kho", r.Code == HttpStatusCode.Conflict && Int(bomberAfter, "stock") == Int(bomber, "stock"), str(r.Body, "message"));

        // 5. Đặt thành công: kho giảm, đã bán tăng
        r = await send(HttpMethod.Post, "/api/orders", Order((bomber, 3, "L")), userToken);
        var orderId = str(r.Body, "id");
        bomberAfter = await Product("Áo Khoác Bomber Varsity Đen");
        check("Đặt 3 cái: tồn kho -3, đã bán +3", r.Code == HttpStatusCode.OK
            && Int(bomberAfter, "stock") == Int(bomber, "stock") - 3 && Int(bomberAfter, "totalSold") == Int(bomber, "totalSold") + 3,
            $"stock {Int(bomber, "stock")} → {Int(bomberAfter, "stock")}, totalSold {Int(bomber, "totalSold")} → {Int(bomberAfter, "totalSold")}");

        // 6. Hủy đơn → trả kho; hủy lần nữa không cộng thêm; mở lại → trừ kho lại
        object Status(string s) => new { address = "1 Nguyễn Huệ", phone = "0901234567", status = s, totalAmount = 0 };
        await send(HttpMethod.Put, $"/api/orders/{orderId}", Status("CANCELLED"), adminToken);
        var afterCancel = Int(await Product("Áo Khoác Bomber Varsity Đen"), "stock");
        await send(HttpMethod.Put, $"/api/orders/{orderId}", Status("CANCELLED"), adminToken);
        var afterCancel2 = Int(await Product("Áo Khoác Bomber Varsity Đen"), "stock");
        check("Hủy đơn trả 3 cái về kho, hủy lần 2 không cộng thêm", afterCancel == Int(bomber, "stock") && afterCancel2 == afterCancel, $"{afterCancel} / {afterCancel2}");
        r = await send(HttpMethod.Put, $"/api/orders/{orderId}", Status("PENDING"), adminToken);
        check("Mở lại đơn đã hủy → trừ kho lại", r.Code == HttpStatusCode.OK && Int(await Product("Áo Khoác Bomber Varsity Đen"), "stock") == Int(bomber, "stock") - 3, "");

        // 7. Hai admin cùng bấm Hủy một lúc → chỉ trả kho 1 lần (khoá dòng đơn bằng FOR UPDATE)
        var cancels = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ =>
            send(HttpMethod.Put, $"/api/orders/{orderId}", Status("CANCELLED"), adminToken)));
        var afterRace = Int(await Product("Áo Khoác Bomber Varsity Đen"), "stock");
        check("10 request Hủy cùng lúc: kho chỉ cộng 3 một lần", cancels.All(c => c.Code == HttpStatusCode.OK) && afterRace == Int(bomber, "stock"),
            $"stock = {afterRace} (mong đợi {Int(bomber, "stock")})");

        // 8. Mở lại đơn đã hủy khi kho không còn đủ → 409, đơn vẫn hủy
        await SetStock(await Product("Áo Khoác Bomber Varsity Đen"), 2);
        r = await send(HttpMethod.Put, $"/api/orders/{orderId}", Status("PENDING"), adminToken);
        var stillCancelled = await send(HttpMethod.Get, $"/api/orders/{orderId}", null, adminToken);
        check("Mở lại đơn (cần 3) khi kho còn 2 → 409, đơn vẫn CANCELLED", r.Code == HttpStatusCode.Conflict && str(stillCancelled.Body, "status") == "CANCELLED", str(r.Body, "message"));

        // 9. Xóa đơn đang chờ → trả kho; xóa đơn đã giao → không trả
        await SetStock(await Product("Áo Khoác Bomber Varsity Đen"), 10);
        var o1 = await send(HttpMethod.Post, "/api/orders", Order((bomber, 2, "L")), userToken);
        await send(HttpMethod.Delete, $"/api/orders/{str(o1.Body, "id")}", null, adminToken);
        var afterDeletePending = Int(await Product("Áo Khoác Bomber Varsity Đen"), "stock");
        var o2 = await send(HttpMethod.Post, "/api/orders", Order((bomber, 2, "L")), userToken);
        await send(HttpMethod.Put, $"/api/orders/{str(o2.Body, "id")}", Status("DELIVERED"), adminToken);
        await send(HttpMethod.Delete, $"/api/orders/{str(o2.Body, "id")}", null, adminToken);
        var afterDeleteDelivered = Int(await Product("Áo Khoác Bomber Varsity Đen"), "stock");
        check("Xóa đơn PENDING trả kho, xóa đơn DELIVERED không trả", afterDeletePending == 10 && afterDeleteDelivered == 8, $"{afterDeletePending} / {afterDeleteDelivered}");

        // 10. Admin lưu sản phẩm với version cũ (khách vừa mua trong lúc admin đang mở form) → 409, không ghi đè
        var stale = await Product("Áo Khoác Bomber Varsity Đen");             // admin mở form: stock 8
        await send(HttpMethod.Post, "/api/orders", Order((bomber, 1, "L")), user2Token); // khách mua 1 → 7
        r = await SetStock(stale, 50);
        var afterStale = await Product("Áo Khoác Bomber Varsity Đen");
        check("Admin lưu form cũ sau khi khách vừa mua → 409, kho giữ 7", r.Code == HttpStatusCode.Conflict && Int(afterStale, "stock") == 7, str(r.Body, "message"));
        r = await SetStock(afterStale, 50);
        check("Lưu lại với số liệu mới → 200", r.Code == HttpStatusCode.OK && Int(await Product("Áo Khoác Bomber Varsity Đen"), "stock") == 50, "");
        check("Tạo sản phẩm tồn kho âm → 400", (await send(HttpMethod.Post, "/api/admin/products", new { name = "X", category = "AoThun", img = "x", desc = "x", stock = -5 }, adminToken)).Code == HttpStatusCode.BadRequest, "");

        // 11. ĐƠN CUỐI CÙNG: 30 khách cùng bấm đặt sản phẩm chỉ còn 1, lặp 5 vòng
        TestLog.Write("\n===== MUA CÙNG LÚC =====");
        var tokens = new List<string>();
        for (var i = 0; i < 30; i++)
        {
            var email = $"race{i}@gmail.com";
            await send(HttpMethod.Post, "/api/auth/register", new { email, password = "123456", name = $"Khách {i}" }, null);
            tokens.Add((await login(email, "123456")).Token);
        }
        var allRoundsOk = true;
        for (var round = 1; round <= 5; round++)
        {
            await SetStock(await Product("Áo Khoác Lông Cừu Xanh Navy"), 1);
            var before = await Product("Áo Khoác Lông Cừu Xanh Navy");
            using var gate = new SemaphoreSlim(0);
            var tasks = tokens.Select(async t => { await gate.WaitAsync(); return await send(HttpMethod.Post, "/api/orders", Order((lastOne, 1, "L")), t); }).ToList();
            gate.Release(tokens.Count); // thả cả 30 request cùng lúc
            var results = await Task.WhenAll(tasks);
            var after = await Product("Áo Khoác Lông Cừu Xanh Navy");
            int ok = results.Count(x => x.Code == HttpStatusCode.OK), conflict = results.Count(x => x.Code == HttpStatusCode.Conflict);
            var good = ok == 1 && conflict == 29 && Int(after, "stock") == 0 && Int(after, "totalSold") == Int(before, "totalSold") + 1;
            allRoundsOk &= good;
            TestLog.Write($"   Vòng {round}: {ok} thành công, {conflict} báo hết hàng, khác: {results.Length - ok - conflict}; kho còn {Int(after, "stock")}");
        }
        check("30 người mua cùng lúc món cuối cùng (5 vòng): đúng 1 người mua được, kho không âm", allRoundsOk, "");

        // 12. Đơn nhiều sản phẩm đặt theo thứ tự ngược nhau cùng lúc: không deadlock, không bán vượt
        var a = await Product("Áo Hoodie Khoá Cổ Đen");
        var b = await Product("Quần Short Jean Xanh Đậm");
        await SetStock(a, 10);
        await SetStock(b, 10);
        using (var gate = new SemaphoreSlim(0))
        {
            var tasks = tokens.Select(async (t, i) =>
            {
                await gate.WaitAsync();
                var body = i % 2 == 0 ? Order((a, 1, "L"), (b, 1, "30")) : Order((b, 1, "30"), (a, 1, "L"));
                return await send(HttpMethod.Post, "/api/orders", body, t);
            }).ToList();
            gate.Release(tokens.Count);
            var results = await Task.WhenAll(tasks);
            var sa = Int(await Product("Áo Hoodie Khoá Cổ Đen"), "stock");
            var sb = Int(await Product("Quần Short Jean Xanh Đậm"), "stock");
            int ok = results.Count(x => x.Code == HttpStatusCode.OK), conflict = results.Count(x => x.Code == HttpStatusCode.Conflict);
            check("30 đơn (áo + quần, thứ tự ngược nhau) khi mỗi món còn 10: đúng 10 đơn thành công, không lỗi 500/deadlock",
                ok == 10 && conflict == 20 && sa == 0 && sb == 0, $"{ok} thành công, {conflict} hết hàng, lỗi khác {results.Length - ok - conflict}; kho áo {sa}, quần {sb}");
        }
    }
}

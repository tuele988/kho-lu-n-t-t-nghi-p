// Kiểm tra thông báo realtime "đơn hàng mới" qua AdminHub bằng client SignalR thật
using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using EcommerceApi.Tests.Infrastructure;
using Microsoft.AspNetCore.SignalR.Client;

using SendFn = System.Func<System.Net.Http.HttpMethod, string, object?, string?, System.Threading.Tasks.Task<(System.Net.HttpStatusCode Code, System.Text.Json.JsonElement Body)>>;

namespace EcommerceApi.Tests.Suites;

public static class RealtimeTests
{
    public static async Task Run(Func<string?, HubConnection> connectAdminHub, SendFn send, Func<JsonElement, string, string> str, Action<string, bool, string> check,
        string adminToken, string userToken)
    {
        TestLog.Write("\n===== THÔNG BÁO REALTIME =====");

        HubConnection Connect(string? token) => connectAdminHub(token);

        async Task<bool> CanConnect(string? token)
        {
            var c = Connect(token);
            try { await c.StartAsync(); await c.StopAsync(); return true; }
            catch { return false; }
        }
        check("Khách (role user) không kết nối được kênh admin", !await CanConnect(userToken), "");
        check("Không có token không kết nối được kênh admin", !await CanConnect(null), "");

        // Hai admin cùng mở trang quản trị
        var inbox1 = new ConcurrentQueue<JsonElement>();
        var inbox2 = new ConcurrentQueue<JsonElement>();
        var admin1 = Connect(adminToken);
        var admin2 = Connect(adminToken);
        admin1.On<JsonElement>("OrderCreated", n => inbox1.Enqueue(n));
        admin2.On<JsonElement>("OrderCreated", n => inbox2.Enqueue(n));
        await admin1.StartAsync();
        await admin2.StartAsync();
        check("Admin kết nối kênh thông báo", admin1.State == HubConnectionState.Connected && admin2.State == HubConnectionState.Connected, "");

        async Task<JsonElement?> WaitFor(ConcurrentQueue<JsonElement> q, string orderId, int ms = 5000)
        {
            var until = DateTime.UtcNow.AddMilliseconds(ms);
            while (DateTime.UtcNow < until)
            {
                var hit = q.FirstOrDefault(n => str(n, "orderId") == orderId);
                if (hit.ValueKind != JsonValueKind.Undefined) return hit;
                await Task.Delay(50);
            }
            return null;
        }

        var products = (await send(HttpMethod.Get, "/api/admin/products", null, adminToken)).Body.EnumerateArray().ToList();
        var jean = products.First(p => str(p, "name") == "Quần Jean Ống Suông Xanh Nhạt");
        object Order(JsonElement p, int qty, string receiver) => new
        {
            receiverName = receiver, address = "12 Lý Thường Kiệt, Hà Nội", phone = "0911222333",
            items = new[] { new { productId = str(p, "id"), quantity = qty, price = 0, size = "30", color = (string?)null } },
        };

        // 1. Khách đặt hàng -> cả hai admin nhận thông báo, đúng nội dung
        var sw = System.Diagnostics.Stopwatch.StartNew();
        var created = await send(HttpMethod.Post, "/api/orders", Order(jean, 2, "Phạm Văn Nhận"), userToken);
        var id = str(created.Body, "id");
        var n1 = await WaitFor(inbox1, id);
        var ms = sw.ElapsedMilliseconds;
        var n2 = await WaitFor(inbox2, id);
        check("Khách đặt hàng → admin nhận thông báo realtime", n1 != null,
            n1 is { } a ? $"sau {ms} ms: đơn #{str(a, "code")}, {str(a, "receiverName")}, {long.Parse(str(a, "totalAmount")):N0}đ, {str(a, "itemCount")} sp" : "không nhận được");
        check("Hai admin cùng mở trang đều nhận", n2 != null, "");
        if (n1 is { } x)
            check("Nội dung thông báo khớp đơn vừa tạo",
                str(x, "code") == id[..8].ToUpperInvariant() && str(x, "totalAmount") == str(created.Body, "totalAmount")
                && str(x, "itemCount") == "2" && str(x, "firstItemName") == str(jean, "name") && str(x, "userName") == "Nguyễn Văn A", "");

        // 2. Đơn bị từ chối (hết hàng) -> không có thông báo
        var soldOut = products.First(p => int.Parse(str(p, "stock")) == 0);
        var before = inbox1.Count;
        var rejected = await send(HttpMethod.Post, "/api/orders", Order(soldOut, 1, "X"), userToken);
        await Task.Delay(800);
        check("Đơn bị từ chối (hết hàng) → không gửi thông báo", rejected.Code == HttpStatusCode.Conflict && inbox1.Count == before, "");

        // 3. Đơn làm sản phẩm rơi xuống "sắp hết" -> thông báo kèm cảnh báo tồn kho
        var dict = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(jean.GetRawText())!;
        var latest = (await send(HttpMethod.Get, "/api/admin/products", null, adminToken)).Body.EnumerateArray().First(p => str(p, "id") == str(jean, "id"));
        dict["stock"] = JsonSerializer.SerializeToElement(4);
        dict["version"] = latest.GetProperty("version");
        await send(HttpMethod.Put, $"/api/admin/products/{str(jean, "id")}", dict, adminToken);
        var o3 = await send(HttpMethod.Post, "/api/orders", Order(jean, 4, "Phạm Văn Nhận"), userToken);
        var n3 = await WaitFor(inbox1, str(o3.Body, "id"));
        var low = n3?.GetProperty("lowStock").EnumerateArray().ToList() ?? new();
        check("Mua hết 4 cái cuối → thông báo kèm cảnh báo \"vừa hết hàng\"", low.Count == 1 && str(low[0], "stock") == "0" && str(low[0], "name") == str(jean, "name"),
            low.Count > 0 ? $"{str(low[0], "name")} còn {str(low[0], "stock")}" : "không có cảnh báo");

        // 4. Admin tắt trang (ngắt kết nối) -> khách vẫn đặt hàng bình thường
        await admin1.StopAsync();
        await admin2.StopAsync();
        var hoodie = products.First(p => str(p, "name") == "Áo Khoác Bomber Varsity Đen");
        var o4 = await send(HttpMethod.Post, "/api/orders", Order(hoodie, 1, "Y"), userToken);
        check("Không có admin nào online → đặt hàng vẫn thành công", o4.Code == HttpStatusCode.OK, "");
    }
}

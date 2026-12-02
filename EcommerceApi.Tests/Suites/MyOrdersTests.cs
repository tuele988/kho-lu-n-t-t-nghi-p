// "Đơn hàng của tôi" + khách tự hủy đơn (trả hàng về kho, báo admin realtime, tranh chấp với admin đổi trạng thái)
using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using EcommerceApi.Tests.Infrastructure;
using Microsoft.AspNetCore.SignalR.Client;

namespace EcommerceApi.Tests.Suites;

public static class MyOrdersTests
{
    public static async Task Run(TestApi api, Accounts acc)
    {
        var Str = TestApi.Str;
        var Check = api.Check;
        long L(JsonElement e, string p) => long.Parse(Str(e, p));

        // 1. Xem đơn của mình
        Check("Chưa đăng nhập xem /api/orders/my → 401", (await api.Send(HttpMethod.Get, "/api/orders/my")).Code == HttpStatusCode.Unauthorized);
        var mine = (await api.Send(HttpMethod.Get, "/api/orders/my", token: acc.UserToken)).Body.EnumerateArray().ToList();
        var all = (await api.Send(HttpMethod.Get, "/api/orders", token: acc.AdminToken)).Body.EnumerateArray().ToList();
        var expectedMine = all.Count(o => Str(o, "userId") == Str(acc.User, "id"));
        Check("Khách chỉ thấy đúng các đơn của mình, mới nhất trước",
            mine.Count == expectedMine && mine.All(o => Str(o, "userId") == Str(acc.User, "id"))
            && mine.Zip(mine.Skip(1)).All(p => DateTime.Parse(Str(p.First, "createdAt")) >= DateTime.Parse(Str(p.Second, "createdAt"))),
            $"{mine.Count} / {all.Count} đơn trong hệ thống");

        // 2. Đặt đơn rồi tự hủy -> hàng trả về kho, admin nhận thông báo
        async Task<JsonElement> Product(string name) =>
            (await api.Send(HttpMethod.Get, "/api/admin/products", token: acc.AdminToken)).Body.EnumerateArray().First(p => Str(p, "name") == name);
        var polo = await Product("Áo Polo Phối Viền Đen");
        object Order(JsonElement p, int qty) => new
        {
            address = "7 Hai Bà Trưng", phone = "0909000111",
            items = new[] { new { productId = Str(p, "id"), quantity = qty, price = 0, size = "L", color = (string?)null } },
        };

        var inbox = new ConcurrentQueue<JsonElement>();
        var admin = api.Hub("/adminHub", acc.AdminToken);
        admin.On<JsonElement>("OrderCancelled", n => inbox.Enqueue(n));
        await admin.StartAsync();

        var created = await api.Send(HttpMethod.Post, "/api/orders", Order(polo, 3), acc.UserToken);
        var id = Str(created.Body, "id");
        var afterOrder = L(await Product("Áo Polo Phối Viền Đen"), "stock");
        var cancel = await api.Send(HttpMethod.Post, $"/api/orders/{id}/cancel", token: acc.UserToken);
        var afterCancel = L(await Product("Áo Polo Phối Viền Đen"), "stock");
        Check("Khách hủy đơn đang chờ xử lý → CANCELLED, 3 cái trả về kho",
            cancel.Code == HttpStatusCode.OK && Str(cancel.Body, "status") == "CANCELLED" && afterCancel == afterOrder + 3 && afterCancel == L(polo, "stock"),
            $"kho {L(polo, "stock")} → {afterOrder} → {afterCancel}");

        var until = DateTime.UtcNow.AddSeconds(5);
        while (DateTime.UtcNow < until && !inbox.Any(n => Str(n, "orderId") == id)) await Task.Delay(50);
        Check("Admin nhận thông báo realtime \"khách hủy đơn\"", inbox.Any(n => Str(n, "orderId") == id), "");
        await admin.StopAsync();

        Check("Hủy lại đơn đã hủy → 409, kho không cộng thêm",
            (await api.Send(HttpMethod.Post, $"/api/orders/{id}/cancel", token: acc.UserToken)).Code == HttpStatusCode.Conflict
            && L(await Product("Áo Polo Phối Viền Đen"), "stock") == afterCancel, "");

        // Admin bấm "Đang giao" trên màn hình cũ sau khi khách đã hủy -> 409, không mở lại đơn của khách
        var stale = await api.Send(HttpMethod.Put, $"/api/orders/{id}", new { address = "7 Hai Bà Trưng", phone = "0909000111", status = "SHIPPING", expectedStatus = "PENDING" }, acc.AdminToken);
        Check("Admin đổi trạng thái trên màn hình cũ (khách đã hủy) → 409, đơn vẫn CANCELLED",
            stale.Code == HttpStatusCode.Conflict && Str((await api.Send(HttpMethod.Get, $"/api/orders/{id}", token: acc.AdminToken)).Body, "status") == "CANCELLED",
            Str(stale.Body, "message"));

        // 3. Không hủy được đơn đang giao / đơn của người khác
        var shipping = mine.First(o => Str(o, "status") == "SHIPPING");
        var r = await api.Send(HttpMethod.Post, $"/api/orders/{Str(shipping, "id")}/cancel", token: acc.UserToken);
        Check("Hủy đơn đang giao → 409 kèm hướng dẫn liên hệ shop", r.Code == HttpStatusCode.Conflict, Str(r.Body, "message"));
        var other = await api.Send(HttpMethod.Post, "/api/orders", Order(polo, 1), acc.User2Token);
        Check("Hủy đơn của người khác → 404",
            (await api.Send(HttpMethod.Post, $"/api/orders/{Str(other.Body, "id")}/cancel", token: acc.UserToken)).Code == HttpStatusCode.NotFound, "");

        // 4. Khách bấm Hủy đúng lúc admin chuyển sang "Đang giao" (10 vòng): chỉ một bên thắng, kho luôn khớp
        var consistent = 0;
        var outcomes = new List<string>();
        for (var round = 0; round < 10; round++)
        {
            var before = L(await Product("Áo Polo Phối Viền Đen"), "stock");
            var o = await api.Send(HttpMethod.Post, "/api/orders", Order(polo, 2), acc.UserToken);
            var oid = Str(o.Body, "id");
            using var gate = new SemaphoreSlim(0);
            var userCancel = Task.Run(async () => { await gate.WaitAsync(); return await api.Send(HttpMethod.Post, $"/api/orders/{oid}/cancel", token: acc.UserToken); });
            // Admin đổi trạng thái từ màn hình đang thấy "Chờ xử lý" (gửi kèm expectedStatus như trang admin)
            var adminShip = Task.Run(async () => { await gate.WaitAsync(); return await api.Send(HttpMethod.Put, $"/api/orders/{oid}", new { address = "7 Hai Bà Trưng", phone = "0909000111", status = "SHIPPING", expectedStatus = "PENDING" }, acc.AdminToken); });
            gate.Release(2);
            await Task.WhenAll(userCancel, adminShip);
            // Đúng một bên thành công, bên kia nhận 409 (không bên nào ghi đè bên nào)
            var oneWinner = (userCancel.Result.Code == HttpStatusCode.OK) ^ (adminShip.Result.Code == HttpStatusCode.OK);

            var final = Str((await api.Send(HttpMethod.Get, $"/api/orders/{oid}", token: acc.AdminToken)).Body, "status");
            var stock = L(await Product("Áo Polo Phối Viền Đen"), "stock");
            // Hủy thắng: đơn CANCELLED, kho trả đủ. Giao thắng: đơn SHIPPING, kho vẫn bị trừ 2
            var ok = oneWinner && ((final == "CANCELLED" && stock == before) || (final == "SHIPPING" && stock == before - 2));
            if (ok) consistent++;
            outcomes.Add(final == "CANCELLED" ? "hủy" : final == "SHIPPING" ? "giao" : final);
        }
        Check("Khách hủy + admin giao cùng lúc (10 vòng): đúng một bên thắng, bên kia 409; trạng thái và tồn kho luôn khớp", consistent == 10,
            $"bên thắng: {string.Join(", ", outcomes)}");
    }
}

// Kiểm tra API thống kê trang Tổng quan: so với số liệu tự tính lại từ danh sách đơn + sản phẩm
using System.Net;
using System.Text.Json;
using EcommerceApi.Tests.Infrastructure;

using SendFn = System.Func<System.Net.Http.HttpMethod, string, object?, string?, System.Threading.Tasks.Task<(System.Net.HttpStatusCode Code, System.Text.Json.JsonElement Body)>>;

namespace EcommerceApi.Tests.Suites;

public static class StatsTests
{
    public static async Task Run(SendFn send, Func<JsonElement, string, string> str, Action<string, bool, string> check,
        string adminToken, string userToken)
    {
        TestLog.Write("\n===== THỐNG KÊ TỔNG QUAN =====");
        check("Khách gọi API thống kê → 403", (await send(HttpMethod.Get, "/api/admin/stats/overview", null, userToken)).Code == HttpStatusCode.Forbidden, "");
        check("days=15 (không hỗ trợ) → 400", (await send(HttpMethod.Get, "/api/admin/stats/overview?days=15", null, adminToken)).Code == HttpStatusCode.BadRequest, "");

        var orders = (await send(HttpMethod.Get, "/api/orders", null, adminToken)).Body.EnumerateArray().ToList();
        var products = (await send(HttpMethod.Get, "/api/admin/products", null, adminToken)).Body.EnumerateArray().ToList();
        long L(JsonElement e, string p) => long.Parse(str(e, p));

        var vnToday = (DateTime.UtcNow + TimeSpan.FromHours(7)).Date;
        foreach (var days in new[] { 7, 30, 90 })
        {
            var (code, s) = await send(HttpMethod.Get, $"/api/admin/stats/overview?days={days}", null, adminToken);
            var from = vnToday.AddDays(-(days - 1));
            bool InPeriod(JsonElement o, DateTime start, DateTime end)
            {
                var vn = DateTime.Parse(str(o, "createdAt")).ToUniversalTime() + TimeSpan.FromHours(7);
                return vn >= start && vn < end;
            }
            var cur = orders.Where(o => InPeriod(o, from, vnToday.AddDays(1))).ToList();
            var prev = orders.Where(o => InPeriod(o, from.AddDays(-days), from)).ToList();
            var notCancelled = cur.Where(o => str(o, "status") != "CANCELLED").ToList();
            long revenue = notCancelled.Sum(o => L(o, "totalAmount"));
            long delivered = cur.Where(o => str(o, "status") == "DELIVERED").Sum(o => L(o, "totalAmount"));
            long prevRevenue = prev.Where(o => str(o, "status") != "CANCELLED").Sum(o => L(o, "totalAmount"));
            long sold = notCancelled.SelectMany(o => o.GetProperty("items").EnumerateArray()).Sum(i => L(i, "quantity"));

            var r = s.GetProperty("revenue");
            var daily = s.GetProperty("dailyRevenue").EnumerateArray().ToList();
            var ok = code == HttpStatusCode.OK
                && L(r, "total") == revenue && L(r, "delivered") == delivered && L(r, "previous") == prevRevenue
                && L(s.GetProperty("orders"), "total") == cur.Count && L(s.GetProperty("orders"), "previous") == prev.Count
                && L(s.GetProperty("itemsSold"), "total") == sold
                && daily.Count == days && daily.Sum(d => L(d, "revenue")) == revenue && daily.Sum(d => L(d, "orders")) == cur.Count;
            check($"{days} ngày: doanh thu, đơn, đã bán, kỳ trước, biểu đồ theo ngày khớp số tự tính", ok,
                $"doanh thu {L(r, "total"):N0} (đã giao {L(r, "delivered"):N0}, kỳ trước {L(r, "previous"):N0}), {cur.Count} đơn, đã bán {sold}");
        }

        var (_, ov) = await send(HttpMethod.Get, "/api/admin/stats/overview?days=30", null, adminToken);
        var inv = ov.GetProperty("inventory");
        long units = products.Sum(p => L(p, "stock"));
        long value = products.Sum(p => L(p, "stock") * L(p, "price"));
        int outOfStock = products.Count(p => L(p, "stock") <= 0);
        int low = products.Count(p => L(p, "stock") is > 0 and <= 5);
        check("Tồn kho: tổng số lượng, giá trị, hết hàng, sắp hết khớp bảng sản phẩm",
            L(inv, "units") == units && L(inv, "value") == value && L(inv, "outOfStock") == outOfStock && L(inv, "lowStock") == low
            && inv.GetProperty("byCategory").EnumerateArray().Sum(c => L(c, "value")) == value,
            $"{units} sp, giá trị {value:N0}, {outOfStock} hết hàng, {low} sắp hết");
        var lowList = inv.GetProperty("lowStockProducts").EnumerateArray().Select(p => str(p, "name")).ToList();
        check("Danh sách cần nhập hàng có sản phẩm hết hàng + còn 1", lowList.Contains("Áo Polo Phối Màu Trắng Xám") && lowList.Contains("Áo Khoác Lông Cừu Xanh Navy"), string.Join(", ", lowList));

        var top = ov.GetProperty("topProducts").EnumerateArray().ToList();
        var sortedOk = top.Zip(top.Skip(1)).All(t => L(t.First, "quantity") >= L(t.Second, "quantity"));
        check("Top bán chạy sắp theo số lượng giảm dần", top.Count > 0 && sortedOk,
            string.Join(", ", top.Select(t => $"{str(t, "name")} ({str(t, "quantity")})")));
        var pending = orders.Count(o => str(o, "status") == "PENDING");
        check("Số đơn đang chờ xử lý", L(ov.GetProperty("orders"), "pendingNow") == pending, $"{pending} đơn");
    }
}

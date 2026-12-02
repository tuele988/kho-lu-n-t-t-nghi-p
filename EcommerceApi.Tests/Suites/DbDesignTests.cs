// Kiểm tra các thay đổi thiết kế CSDL (migration CleanUpSchema) qua API thật trên PostgreSQL
using System.Net;
using System.Text.Json;
using EcommerceApi.Tests.Infrastructure;

using SendFn = System.Func<System.Net.Http.HttpMethod, string, object?, string?, System.Threading.Tasks.Task<(System.Net.HttpStatusCode Code, System.Text.Json.JsonElement Body)>>;

namespace EcommerceApi.Tests.Suites;

public static class DbDesignTests
{
    public static async Task Run(SendFn send, Func<JsonElement, string, string> str, Action<string, bool, string> check,
        string adminToken, string userToken)
    {
        TestLog.Write("\n===== THIẾT KẾ CSDL =====");
        var list = (await send(HttpMethod.Get, "/api/admin/products", null, adminToken)).Body;
        JsonElement P(string name) => list.EnumerateArray().First(p => str(p, "name") == name);
        var hoodie = P("Áo Hoodie Nỉ Xám Nhạt");

        check("Bảng Products không còn cột Sold (trùng nghĩa với TotalSold)", !hoodie.TryGetProperty("sold", out _), "");

        // 1. Người nhận + ghi chú được lưu
        object Order(string? receiver, string? note) => new
        {
            receiverName = receiver, note, address = "9 Trần Phú, Đà Nẵng", phone = "0905123456",
            items = new[] { new { productId = str(hoodie, "id"), quantity = 1, price = 0, size = "L", color = (string?)null } },
        };
        var o1 = await send(HttpMethod.Post, "/api/orders", Order("Lê Thị Nhận", "Giao giờ hành chính"), userToken);
        check("Đơn lưu họ tên người nhận + ghi chú nhập ở trang thanh toán",
            str(o1.Body, "receiverName") == "Lê Thị Nhận" && str(o1.Body, "note") == "Giao giờ hành chính" && str(o1.Body, "userName") == "Nguyễn Văn A",
            $"người nhận = {str(o1.Body, "receiverName")}, tài khoản = {str(o1.Body, "userName")}, ghi chú = {str(o1.Body, "note")}");
        var o2 = await send(HttpMethod.Post, "/api/orders", Order(null, "  "), userToken);
        check("Không nhập người nhận → lấy tên chủ tài khoản; ghi chú rỗng → null",
            str(o2.Body, "receiverName") == "Nguyễn Văn A" && o2.Body.GetProperty("note").ValueKind == JsonValueKind.Null, "");

        // 2. Dòng đơn lưu tên / ảnh / giá lúc mua
        var item = o1.Body.GetProperty("items")[0];
        check("Dòng đơn lưu tên + ảnh + giá lúc mua", str(item, "productName") == str(hoodie, "name") && str(item, "productImg") == str(hoodie, "img") && str(item, "price") == str(hoodie, "price"), "");

        // 3. Admin không sửa tay được tổng tiền
        var orderId = str(o1.Body, "id");
        var put = await send(HttpMethod.Put, $"/api/orders/{orderId}", new { address = "9 Trần Phú", phone = "0905123456", status = "SHIPPING", totalAmount = 1 }, adminToken);
        check("Admin gửi totalAmount = 1đ → bị bỏ qua, tổng tiền giữ đúng", str(put.Body, "totalAmount") == str(hoodie, "price"), $"{str(put.Body, "totalAmount")}đ");

        // 4. Sửa tên sản phẩm sau khi bán → đơn cũ vẫn ghi tên lúc mua
        var dict = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(hoodie.GetRawText())!;
        dict["name"] = JsonSerializer.SerializeToElement("Áo Hoodie Đổi Tên");
        var latest = (await send(HttpMethod.Get, "/api/admin/products", null, adminToken)).Body.EnumerateArray().First(p => str(p, "id") == str(hoodie, "id"));
        dict["version"] = latest.GetProperty("version");
        await send(HttpMethod.Put, $"/api/admin/products/{str(hoodie, "id")}", dict, adminToken);
        var again = await send(HttpMethod.Get, $"/api/orders/{orderId}", null, adminToken);
        check("Đổi tên sản phẩm: đơn cũ vẫn hiện tên lúc mua", str(again.Body.GetProperty("items")[0], "productName") == "Áo Hoodie Nỉ Xám Nhạt", "");

        // 5. Xóa sản phẩm đã bán → đơn cũ vẫn còn dòng đó (trước đây bị xóa lây)
        var del = await send(HttpMethod.Delete, $"/api/admin/products/{str(hoodie, "id")}", null, adminToken);
        var afterDel = await send(HttpMethod.Get, $"/api/orders/{orderId}", null, adminToken);
        var kept = afterDel.Body.GetProperty("items");
        check("Xóa sản phẩm đã bán: dòng trong đơn cũ được giữ (productId = null, còn tên + giá)",
            del.Code == HttpStatusCode.OK && kept.GetArrayLength() == 1 && str(kept[0], "productDeleted") == "True" && str(kept[0], "productName") == "Áo Hoodie Nỉ Xám Nhạt" && str(afterDel.Body, "totalAmount") == str(hoodie, "price"),
            $"{kept.GetArrayLength()} dòng, productDeleted = {str(kept[0], "productDeleted")}");
        // Hủy đơn có sản phẩm đã xóa: không lỗi (không còn kho để trả)
        var cancel = await send(HttpMethod.Put, $"/api/orders/{orderId}", new { address = "9 Trần Phú", phone = "0905123456", status = "CANCELLED" }, adminToken);
        check("Hủy đơn chứa sản phẩm đã xóa → 200, bỏ qua dòng không còn kho", cancel.Code == HttpStatusCode.OK, "");

        // 6. Kiểm tra dữ liệu sản phẩm
        object NewProduct(int price, int? oldPrice) => new { name = "Áo Test", category = "AoThun", img = "/img/x.jpg", desc = "x", price, oldPrice, stock = 5 };
        var bad = await send(HttpMethod.Post, "/api/admin/products", NewProduct(300000, 250000), adminToken);
        check("Giá cũ ≤ giá bán → 400", bad.Code == HttpStatusCode.BadRequest, str(bad.Body, "message"));
        check("Giá âm → 400", (await send(HttpMethod.Post, "/api/admin/products", NewProduct(-1, null), adminToken)).Code == HttpStatusCode.BadRequest, "");
        check("Giá cũ > giá bán → 201", (await send(HttpMethod.Post, "/api/admin/products", NewProduct(250000, 300000), adminToken)).Code == HttpStatusCode.Created, "");
    }
}

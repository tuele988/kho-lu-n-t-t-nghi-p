// Seed dữ liệu, đăng ký / đăng nhập, phân quyền đơn hàng, chống sửa giá, bình luận
using System.Net;
using EcommerceApi.Tests.Infrastructure;

namespace EcommerceApi.Tests.Suites;

public static class AuthOrderTests
{
    public static async Task Run(TestApi api)
    {
        var Send = api.Send;
        var Str = TestApi.Str;
        var Check = api.Check;

        // ===== SEED =====
        Check("GET /api/seed?reset=true không xoá dữ liệu (→ 400)", (await Send(HttpMethod.Get, "/api/seed?reset=true", null, null)).Code == HttpStatusCode.BadRequest);
        Check("Xoá + tạo lại dữ liệu khi chưa đăng nhập → 401", (await Send(HttpMethod.Post, "/api/seed/reset", null, null)).Code == HttpStatusCode.Unauthorized);
        var (adminForSeed, _) = await api.Login("admin@gmail.com", "admin123");
        var (userForSeed, _) = await api.Login("user@gmail.com", "123456");
        Check("Khách gọi xoá + tạo lại dữ liệu → 403", (await Send(HttpMethod.Post, "/api/seed/reset", null, userForSeed)).Code == HttpStatusCode.Forbidden);
        var seed = await Send(HttpMethod.Post, "/api/seed/reset", null, adminForSeed);
        Check("Admin POST /api/seed/reset tạo lại sạch", seed.Code == HttpStatusCode.OK && Str(seed.Body, "addedProducts") == "30" && Str(seed.Body, "addedOrders") == "5" && Str(seed.Body, "addedComments") == "10",
            $"{Str(seed.Body, "addedProducts")} sản phẩm, {Str(seed.Body, "addedOrders")} đơn, {Str(seed.Body, "addedComments")} bình luận");
        var seed2 = await Send(HttpMethod.Get, "/api/seed", null, null);
        Check("Seed lần 2 không nhân bản dữ liệu", Str(seed2.Body, "addedProducts") == "0", Str(seed2.Body, "message"));

        var productList = (await Send(HttpMethod.Get, "/api/products", null, null)).Body.EnumerateArray().ToList();
        var imgDir = Path.Combine(api.RepoRoot, "tech-zone-shop", "public");
        var missingImg = productList.Where(p => !File.Exists(imgDir + Str(p, "img"))).Select(p => Str(p, "name")).ToList();
        Check("30 sản phẩm đều có ảnh tồn tại trong tech-zone-shop/public/img", productList.Count == 30 && missingImg.Count == 0,
            missingImg.Count > 0 ? string.Join(", ", missingImg) : $"ví dụ {Str(productList[0], "name")} → {Str(productList[0], "img")}");

        // ===== ĐĂNG KÝ / ĐĂNG NHẬP =====
        Check("Đăng ký email sai định dạng bị chặn", (await Send(HttpMethod.Post, "/api/auth/register", new { email = "abc", password = "123456", name = "X" }, null)).Code == HttpStatusCode.BadRequest);
        Check("Đăng ký mật khẩu < 6 ký tự bị chặn", (await Send(HttpMethod.Post, "/api/auth/register", new { email = "new@gmail.com", password = "123", name = "X" }, null)).Code == HttpStatusCode.BadRequest);
        Check("Đăng ký trùng email khác hoa thường bị chặn", (await Send(HttpMethod.Post, "/api/auth/register", new { email = "USER@Gmail.com", password = "123456", name = "X" }, null)).Code == HttpStatusCode.BadRequest);
        // Email có chữ hoa + khoảng trắng: server phải chuẩn hoá về chữ thường (đuôi ngẫu nhiên để chạy lại test không trùng)
        var email = $" New.User.{Guid.NewGuid().ToString("N")[..6]}@Gmail.com ";
        var reg = await Send(HttpMethod.Post, "/api/auth/register", new { email, password = "abcdef", name = "Người Mới" }, null);
        Check("Đăng ký hợp lệ", reg.Code == HttpStatusCode.Created);

        var (newToken, newUser) = await api.Login(email.Trim().ToLowerInvariant(), "abcdef");
        Check("Đăng nhập email viết thường sau khi đăng ký có chữ hoa + khoảng trắng", newToken.Length > 0 && Str(newUser, "role") == "user", $"email lưu = {Str(newUser, "email")}");
        var (userToken, user) = await api.Login("User@GMAIL.com", "123456");
        Check("Đăng nhập không phân biệt hoa thường", userToken.Length > 0, $"{Str(user, "name")} / role {Str(user, "role")}");
        var (_, user2) = await api.Login("user2@gmail.com", "123456");
        var (adminToken, admin) = await api.Login("admin@gmail.com", "admin123");
        Check("Admin đăng nhập, token mang role admin", Str(admin, "role") == "admin");
        Check("Sai mật khẩu bị từ chối", (await Send(HttpMethod.Post, "/api/auth/login", new { email = "user@gmail.com", password = "sai" }, null)).Code == HttpStatusCode.Unauthorized);

        // ===== ĐƠN HÀNG: PHÂN QUYỀN =====
        Check("Xem tất cả đơn khi chưa đăng nhập → 401", (await Send(HttpMethod.Get, "/api/orders", null, null)).Code == HttpStatusCode.Unauthorized);
        Check("Khách xem tất cả đơn → 403", (await Send(HttpMethod.Get, "/api/orders", null, userToken)).Code == HttpStatusCode.Forbidden);
        var all = await Send(HttpMethod.Get, "/api/orders", null, adminToken);
        Check("Admin xem tất cả đơn", all.Code == HttpStatusCode.OK && all.Body.GetArrayLength() == 5,
            "trạng thái: " + string.Join(", ", all.Body.EnumerateArray().Select(o => Str(o, "status"))));

        var user2Order = all.Body.EnumerateArray().First(o => Str(o, "userId") == Str(user2, "id"));
        var userOrder = all.Body.EnumerateArray().First(o => Str(o, "userId") == Str(user, "id"));
        Check("Khách xem đơn của người khác → 404", (await Send(HttpMethod.Get, $"/api/orders/{Str(user2Order, "id")}", null, userToken)).Code == HttpStatusCode.NotFound);
        Check("Khách xem đơn của mình", (await Send(HttpMethod.Get, $"/api/orders/{Str(userOrder, "id")}", null, userToken)).Code == HttpStatusCode.OK);

        // Đặt hàng: giả mạo giá 1đ, tổng 1đ, userId của người khác
        var p1 = productList.First(p => Str(p, "name") == "Áo Khoác Bomber Varsity Đen");
        var fake = new
        {
            userId = Str(user2, "id"), totalAmount = 1, address = "1 Nguyễn Huệ", phone = "0901234567",
            items = new[] { new { productId = Str(p1, "id"), quantity = 2, price = 1, size = "L", color = (string?)null } },
        };
        Check("Đặt hàng khi chưa đăng nhập → 401", (await Send(HttpMethod.Post, "/api/orders", fake, null)).Code == HttpStatusCode.Unauthorized);
        var created = await Send(HttpMethod.Post, "/api/orders", fake, userToken);
        var expected = int.Parse(Str(p1, "price")) * 2;
        Check("Đặt hàng: giá & tổng tiền tính lại từ DB, người đặt lấy từ token",
            created.Code == HttpStatusCode.OK && Str(created.Body, "totalAmount") == expected.ToString() && Str(created.Body, "userId") == Str(user, "id") && Str(created.Body, "status") == "PENDING",
            $"gửi giá 1đ → lưu {Str(created.Body, "totalAmount")}đ, userId = {(Str(created.Body, "userId") == Str(user, "id") ? "người đăng nhập" : "SAI")}, status {Str(created.Body, "status")}");
        Check("Đặt hàng giỏ trống bị chặn", (await Send(HttpMethod.Post, "/api/orders", new { totalAmount = 0, address = "x", phone = "x", items = Array.Empty<object>() }, userToken)).Code == HttpStatusCode.BadRequest);
        Check("Đặt số lượng 0 bị chặn", (await Send(HttpMethod.Post, "/api/orders", new { totalAmount = 0, address = "x", phone = "x", items = new[] { new { productId = Str(p1, "id"), quantity = 0, price = 0 } } }, userToken)).Code == HttpStatusCode.BadRequest);

        var orderId = Str(created.Body, "id");
        var update = new { address = "1 Nguyễn Huệ", phone = "0901234567", status = "shipping", totalAmount = expected };
        Check("Khách tự đổi trạng thái đơn → 403", (await Send(HttpMethod.Put, $"/api/orders/{orderId}", update, userToken)).Code == HttpStatusCode.Forbidden);
        Check("Admin đặt trạng thái không hợp lệ → 400", (await Send(HttpMethod.Put, $"/api/orders/{orderId}", update with { status = "abc" }, adminToken)).Code == HttpStatusCode.BadRequest);
        var upd = await Send(HttpMethod.Put, $"/api/orders/{orderId}", update, adminToken);
        Check("Admin đổi trạng thái (chữ thường → chuẩn hoá)", Str(upd.Body, "status") == "SHIPPING", Str(upd.Body, "status"));
        Check("Khách xoá đơn → 403", (await Send(HttpMethod.Delete, $"/api/orders/{orderId}", null, userToken)).Code == HttpStatusCode.Forbidden);
        Check("Admin xoá đơn", (await Send(HttpMethod.Delete, $"/api/orders/{orderId}", null, adminToken)).Code == HttpStatusCode.OK);

        // ===== BÌNH LUẬN =====
        Check("Bình luận 9 sao bị chặn", (await Send(HttpMethod.Post, "/api/comments", new { productId = Str(p1, "id"), content = "ok", rating = 9 }, userToken)).Code == HttpStatusCode.BadRequest);
        Check("Bình luận rỗng bị chặn", (await Send(HttpMethod.Post, "/api/comments", new { productId = Str(p1, "id"), content = "   ", rating = 5 }, userToken)).Code == HttpStatusCode.BadRequest);
        Check("Bình luận sản phẩm không tồn tại → 404", (await Send(HttpMethod.Post, "/api/comments", new { productId = Guid.NewGuid(), content = "ok", rating = 5 }, userToken)).Code == HttpStatusCode.NotFound);
        Check("Bình luận hợp lệ", (await Send(HttpMethod.Post, "/api/comments", new { productId = Str(p1, "id"), content = "Áo đẹp", rating = 5 }, userToken)).Code == HttpStatusCode.Created);
        Check("Khách xem trang quản lý bình luận → 403", (await Send(HttpMethod.Get, "/api/comments", null, userToken)).Code == HttpStatusCode.Forbidden);
        Check("Khách thêm sản phẩm → 403", (await Send(HttpMethod.Post, "/api/admin/products", new { name = "x" }, userToken)).Code == HttpStatusCode.Forbidden);
    }
}

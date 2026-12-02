using BCrypt.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.Models;

namespace WebApi.Controllers
{
    // Tạo dữ liệu mẫu cho môi trường dev:
    //   GET /api/seed              – thêm tài khoản mẫu; thêm sản phẩm + đơn hàng + bình luận nếu chưa có sản phẩm
    //   GET /api/seed?reset=true   – xoá sản phẩm, đơn hàng, bình luận cũ rồi tạo lại (giữ nguyên tài khoản)
    // Chỉ chạy khi ASPNETCORE_ENVIRONMENT = Development, trên server thật trả 404.
    [ApiController]
    [Route("api/seed")]
    public class SeedController : ControllerBase
    {
        private static readonly SemaphoreSlim _lock = new(1, 1);
        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _env;

        public SeedController(AppDbContext context, IWebHostEnvironment env)
        {
            _context = context;
            _env = env;
        }

        // GET /api/seed: chỉ THÊM dữ liệu mẫu khi chưa có (không xoá gì) -> mở trình duyệt gọi được, kể cả lúc DB trống chưa có admin
        [HttpGet]
        public async Task<IActionResult> Seed([FromQuery] bool reset = false)
        {
            if (!_env.IsDevelopment()) return NotFound();
            // Xoá dữ liệu không được làm bằng GET: một trang web lạ chỉ cần <img src=".../api/seed?reset=true"> là xoá sạch
            if (reset)
                return BadRequest(new { message = "Muốn xoá dữ liệu cũ và tạo lại, gọi POST /api/seed/reset bằng tài khoản admin." });
            return await RunSeedAsync(reset: false);
        }

        // POST /api/seed/reset (admin): xoá sản phẩm, đơn hàng, bình luận rồi tạo lại dữ liệu mẫu
        [Authorize(Roles = "admin")]
        [HttpPost("reset")]
        public async Task<IActionResult> Reset()
        {
            if (!_env.IsDevelopment()) return NotFound();
            return await RunSeedAsync(reset: true);
        }

        private async Task<IActionResult> RunSeedAsync(bool reset)
        {

            // Chặn 2 request seed chạy cùng lúc
            if (!await _lock.WaitAsync(0))
                return Conflict(new { message = "Seed đang chạy, vui lòng đợi." });

            try
            {
                if (reset) await ClearShopDataAsync();

                var users = await SeedUsersAsync();
                var products = await SeedProductsAsync();
                // Đơn hàng / bình luận mẫu chỉ tạo cùng lúc với sản phẩm mới (tránh nhân bản khi gọi seed nhiều lần)
                var orders = products.Count > 0 ? await SeedOrdersAsync(users, products) : 0;
                var comments = products.Count > 0 ? await SeedCommentsAsync(users, products) : 0;

                return Ok(new
                {
                    message = products.Count > 0
                        ? "✅ Seed data thành công!"
                        : "Đã có sản phẩm nên không tạo lại. Muốn xoá dữ liệu cũ và tạo lại: POST /api/seed/reset (tài khoản admin).",
                    addedProducts = products.Count,
                    addedOrders = orders,
                    addedComments = comments,
                    accounts = new[]
                    {
                        "admin@gmail.com / admin123 (quản trị)",
                        "user@gmail.com / 123456 (khách hàng)",
                        "user2@gmail.com / 123456 (khách hàng)",
                    },
                });
            }
            catch (DbUpdateException ex)
            {
                return StatusCode(500, new
                {
                    message = "Seed thất bại",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
            finally
            {
                _lock.Release();
            }
        }

        private async Task ClearShopDataAsync()
        {
            _context.OrderItems.RemoveRange(_context.OrderItems);
            _context.Orders.RemoveRange(_context.Orders);
            _context.Comments.RemoveRange(_context.Comments);
            _context.Products.RemoveRange(_context.Products);
            await _context.SaveChangesAsync();
        }

        // Tài khoản mẫu: tạo nếu chưa có, trả về theo email
        private async Task<Dictionary<string, User>> SeedUsersAsync()
        {
            var accounts = new[]
            {
                (Email: "admin@gmail.com", Password: "admin123", Name: "Administrator", Phone: (string?)null, Role: "admin"),
                (Email: "user@gmail.com", Password: "123456", Name: "Nguyễn Văn A", Phone: (string?)"0987654321", Role: "user"),
                (Email: "user2@gmail.com", Password: "123456", Name: "Trần Thị B", Phone: (string?)"0912345678", Role: "user"),
            };

            var result = new Dictionary<string, User>();
            foreach (var a in accounts)
            {
                var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == a.Email);
                if (user == null)
                {
                    user = new User
                    {
                        Email = a.Email,
                        Password = BCrypt.Net.BCrypt.HashPassword(a.Password),
                        Name = a.Name,
                        Phone = a.Phone,
                        Role = a.Role,
                        Address = a.Role == "user" ? "123 Lê Lợi, Quận 1, TP.HCM" : null,
                    };
                    _context.Users.Add(user);
                }
                result[a.Email] = user;
            }
            await _context.SaveChangesAsync();
            return result;
        }

        // 30 sản phẩm khớp với 30 ảnh trong tech-zone-shop/public/img (tên, màu, kiểu dáng theo đúng ảnh).
        // Ảnh "lookbook" (người mẫu mặc, chụp ngoài trời): Ao_Khoac_4, Ao_Khoac_7, Ao_Khoac_9.
        private async Task<Dictionary<string, Product>> SeedProductsAsync()
        {
            if (await _context.Products.AnyAsync()) return new Dictionary<string, Product>();

            static Product P(string name, string category, string img, int price, int? oldPrice, int totalSold, int views,
                bool bestSeller, string material, string sizes, string desc) => new()
            {
                Name = name,
                Category = category,
                Img = $"/img/{img}.jpg",
                Price = price,
                OldPrice = oldPrice,
                TotalSold = totalSold,
                Views = views,
                IsBestSeller = bestSeller,
                Stock = 15 + totalSold % 36, // 15–50 cái, mỗi sản phẩm một số khác nhau
                Specs = $"{{\"material\":\"{material}\",\"size\":\"{sizes}\",\"origin\":\"Việt Nam\"}}",
                Desc = desc,
            };

            var products = new List<Product>
            {
                // ===== ÁO KHOÁC / HOODIE =====
                P("Áo Khoác Bomber Varsity Đen", "AoKhoac", "Ao_Khoac/Ao_Khoac_1", 459000, 549000, 280, 950, true, "Nỉ dày, bo len sọc", "M,L,XL",
                    "Bomber varsity đen, bo cổ, bo tay và gấu áo phối sọc xanh trắng, hàng nút bấm phía trước."),
                P("Áo Khoác Kaki Túi Hộp Xám", "AoKhoac", "Ao_Khoac/Ao_Khoac_4", 429000, null, 150, 620, false, "Kaki cotton", "M,L,XL",
                    "Áo khoác kaki dáng rộng, hai túi hộp trước ngực, phối được với jean và quần short."),
                P("Áo Hoodie Khoá Cổ Xanh Navy", "AoKhoac", "Ao_Khoac/Ao_Khoac_5", 389000, 449000, 210, 870, true, "Nỉ bông", "M,L,XL",
                    "Hoodie có mũ, khoá kéo ngắn ở cổ, màu xanh navy dễ phối đồ."),
                P("Áo Hoodie Khoá Cổ Đen", "AoKhoac", "Ao_Khoac/Ao_Khoac_6", 389000, null, 320, 1300, true, "Nỉ bông", "M,L,XL,XXL",
                    "Hoodie đen có mũ, khoá kéo ngắn ở cổ, dày dặn giữ ấm tốt."),
                P("Áo Hoodie Nỉ Xám Nhạt", "AoKhoac", "Ao_Khoac/Ao_Khoac_7", 349000, null, 140, 560, false, "Nỉ da cá", "M,L,XL",
                    "Hoodie xám nhạt mặc đi chơi, dã ngoại; chất nỉ da cá mềm, thoáng."),
                P("Áo Khoác Gió Có Mũ Xám Nhạt", "AoKhoac", "Ao_Khoac/Ao_Khoac_8", 379000, 449000, 130, 670, false, "Dù chống nước nhẹ", "M,L,XL,XXL",
                    "Áo khoác gió khoá kéo, có mũ, nhẹ và chống gió, gấp gọn mang theo được."),
                P("Áo Khoác Lông Cừu Xanh Navy", "AoKhoac", "Ao_Khoac/Ao_Khoac_9", 499000, 599000, 95, 480, false, "Lông cừu nhân tạo (fleece)", "M,L,XL",
                    "Áo khoác fleece xanh navy giữ ấm tốt, hợp đi phượt, leo núi."),
                P("Áo Hoodie Khoá Kéo Đen", "AoKhoac", "Ao_Khoac/Ao_Khoac_10", 419000, null, 260, 1100, true, "Nỉ bông", "M,L,XL",
                    "Hoodie khoá kéo dáng rộng màu đen, mặc khoác ngoài hoặc mặc riêng đều đẹp."),

                // ===== ÁO SƠ MI =====
                P("Áo Sơ Mi Khoác Túi Hộp Be", "AoSoMi", "Ao_Khoac/Ao_Khoac_2", 359000, 419000, 170, 760, false, "Kaki mềm", "S,M,L,XL",
                    "Sơ mi khoác (overshirt) màu be, hai túi hộp có nắp, mặc ngoài áo thun rất hợp."),
                P("Áo Sơ Mi Khoác Túi Hộp Đen", "AoSoMi", "Ao_Khoac/Ao_Khoac_3", 359000, null, 190, 820, true, "Kaki mềm", "S,M,L,XL",
                    "Sơ mi khoác (overshirt) màu đen, đứng form, hai túi hộp có nắp."),

                // ===== ÁO POLO (danh mục Áo thun) =====
                P("Áo Polo Phối Viền Be", "AoThun", "Ao_Polo/Ao_Polo_1", 259000, 299000, 210, 800, false, "Cá sấu cotton", "S,M,L,XL",
                    "Polo màu be, viền xanh rêu ở vai và tay áo, lịch sự mà trẻ trung."),
                P("Áo Polo Phối Viền Xanh Rêu", "AoThun", "Ao_Polo/Ao_Polo_2", 259000, null, 180, 690, false, "Cá sấu cotton", "S,M,L,XL",
                    "Polo xanh rêu, cổ và tay viền trắng."),
                P("Áo Polo Phối Viền Đen", "AoThun", "Ao_Polo/Ao_Polo_3", 259000, 299000, 300, 1200, true, "Cá sấu cotton", "M,L,XL,XXL",
                    "Polo đen viền trắng ở cổ, vai và tay áo – mẫu bán chạy nhất."),
                P("Áo Polo Phối Màu Trắng Đỏ Đô", "AoThun", "Ao_Polo/Ao_Polo_4", 279000, null, 120, 540, false, "Cotton thun lạnh", "M,L,XL",
                    "Polo phối hai màu trắng – đỏ đô, thêu logo trước ngực."),
                P("Áo Polo Phối Màu Trắng Xám", "AoThun", "Ao_Polo/Ao_Polo_5", 279000, 319000, 110, 500, false, "Cotton thun lạnh", "M,L,XL",
                    "Polo phối hai màu trắng – xám, thêu logo trước ngực."),
                P("Áo Polo Phối Màu Đen Xám", "AoThun", "Ao_Polo/Ao_Polo_6", 279000, null, 160, 610, false, "Cotton thun lạnh", "M,L,XL,XXL",
                    "Polo phối hai màu đen – xám, cổ viền trắng, thêu logo."),
                P("Áo Polo Phối Màu Đen Trắng", "AoThun", "Ao_Polo/Ao_Polo_7", 279000, 329000, 230, 900, true, "Cotton thun lạnh", "M,L,XL",
                    "Polo phối hai màu đen – trắng, cổ viền trắng, thêu logo."),
                P("Áo Polo Basic Xám", "AoThun", "Ao_Polo/Ao_Polo_8", 229000, null, 140, 580, false, "Cá sấu cotton", "S,M,L,XL",
                    "Polo trơn màu xám, form regular, mặc đi làm hằng ngày."),
                P("Áo Polo Chỉ Nổi Đen", "AoThun", "Ao_Polo/Ao_Polo_9", 249000, null, 150, 600, false, "Cá sấu cotton", "M,L,XL,XXL",
                    "Polo đen đường may chỉ nổi màu trắng, điểm nhấn tinh tế."),
                P("Áo Polo Oversize Trắng", "AoThun", "Ao_Polo/Ao_Polo_10", 269000, 309000, 200, 850, true, "Cotton 100%", "Free size",
                    "Polo trắng dáng oversize, đường may chỉ nổi, mặc thoải mái."),

                // ===== QUẦN JEAN =====
                P("Quần Jean Ống Suông Xanh Nhạt", "QuanJean", "Quan/Quan_3", 399000, 479000, 280, 1150, true, "Denim cotton", "29,30,31,32,34",
                    "Jean ống suông màu xanh nhạt, wash nhẹ, dễ phối với áo thun, polo."),
                P("Quần Jean Ống Suông Xanh Đậm", "QuanJean", "Quan/Quan_4", 399000, null, 230, 980, true, "Denim cotton", "29,30,31,32,34",
                    "Jean ống suông màu xanh đậm (raw), lịch sự, mặc đi làm được."),
                P("Quần Jean Ống Suông Đen", "QuanJean", "Quan/Quan_5", 419000, null, 190, 820, false, "Denim co giãn", "29,30,31,32,34",
                    "Jean đen ống suông, co giãn nhẹ, đứng dáng."),
                P("Quần Jean Baggy Rách Gối", "QuanJean", "Quan/Quan_8", 449000, 529000, 150, 700, false, "Denim cotton", "28,30,32,34",
                    "Jean baggy ống rộng màu xanh nhạt, rách nhẹ ở gối, phong cách đường phố."),

                // ===== QUẦN SHORT =====
                P("Quần Short Jean Wash Xanh Nhạt", "QuanShort", "Quan/Quan_6", 299000, 349000, 200, 840, true, "Denim cotton", "29,30,31,32",
                    "Short jean wash bạc màu xanh nhạt, dài qua gối, phong cách đường phố."),
                P("Quần Short Jean Xanh Đậm", "QuanShort", "Quan/Quan_7", 289000, null, 170, 720, false, "Denim cotton", "29,30,31,32",
                    "Short jean xanh đậm, dài qua gối, dễ phối đồ."),
                P("Quần Short Jean Ống Rộng", "QuanShort", "Quan/Quan_10", 309000, 359000, 140, 600, false, "Denim cotton", "29,30,31,32,34",
                    "Short jean ống rộng màu xanh nhạt, wash bạc, mặc mùa hè mát mẻ."),

                // ===== QUẦN DÀI (danh mục Quần tây) =====
                P("Quần Jogger Nỉ Xám", "QuanTay", "Quan/Quan_1", 289000, 339000, 210, 780, false, "Nỉ da cá", "M,L,XL",
                    "Jogger nỉ xám, cạp chun có dây rút, viền đen dọc ống quần."),
                P("Quần Jogger Nỉ Đen Viền Trắng", "QuanTay", "Quan/Quan_2", 289000, null, 180, 690, false, "Nỉ da cá", "M,L,XL",
                    "Jogger nỉ đen, cạp chun xám có dây rút, viền trắng dọc ống quần."),
                P("Quần Tây Ống Đứng Đen", "QuanTay", "Quan/Quan_9", 359000, null, 260, 900, true, "Vải tây co giãn", "29,30,31,32,34",
                    "Quần tây đen ống đứng, ít nhăn, mặc đi làm hoặc đi tiệc."),
            };

            // Hai sản phẩm để demo tồn kho: một cái chỉ còn đúng 1 (thử 2 người cùng mua), một cái đã hết hàng
            products.Single(p => p.Name == "Áo Khoác Lông Cừu Xanh Navy").Stock = 1;
            products.Single(p => p.Name == "Áo Polo Phối Màu Trắng Xám").Stock = 0;

            _context.Products.AddRange(products);
            await _context.SaveChangesAsync();
            return products.ToDictionary(p => p.Name);
        }

        // Đơn hàng mẫu đủ 4 trạng thái (để thử trang admin, chatbot tra cứu / huỷ đơn)
        private async Task<int> SeedOrdersAsync(Dictionary<string, User> users, Dictionary<string, Product> products)
        {
            var now = DateTime.UtcNow;
            var samples = new[]
            {
                (User: "user@gmail.com", Status: OrderStatus.Delivered, DaysAgo: 20, Items: new[] { ("Áo Polo Phối Viền Đen", 1, "L"), ("Quần Jean Ống Suông Xanh Nhạt", 1, "30") }),
                (User: "user@gmail.com", Status: OrderStatus.Shipping, DaysAgo: 2, Items: new[] { ("Áo Hoodie Khoá Cổ Đen", 1, "L") }),
                (User: "user@gmail.com", Status: OrderStatus.Pending, DaysAgo: 0, Items: new[] { ("Áo Khoác Bomber Varsity Đen", 1, "L"), ("Quần Short Jean Wash Xanh Nhạt", 2, "30") }),
                (User: "user2@gmail.com", Status: OrderStatus.Delivered, DaysAgo: 12, Items: new[] { ("Áo Polo Oversize Trắng", 2, "Free size") }),
                (User: "user2@gmail.com", Status: OrderStatus.Cancelled, DaysAgo: 5, Items: new[] { ("Quần Jean Baggy Rách Gối", 1, "28") }),
            };

            foreach (var s in samples)
            {
                var user = users[s.User];
                var order = new Order
                {
                    UserId = user.Id,
                    ReceiverName = user.Name,
                    Address = user.Address ?? "123 Lê Lợi, Quận 1, TP.HCM",
                    Phone = user.Phone ?? "0900000000",
                    Status = s.Status,
                    CreatedAt = now.AddDays(-s.DaysAgo),
                    Items = s.Items.Select(i => new OrderItem
                    {
                        ProductId = products[i.Item1].Id,
                        ProductName = products[i.Item1].Name,
                        ProductImg = products[i.Item1].Img,
                        Quantity = i.Item2,
                        Price = products[i.Item1].Price,
                        Size = i.Item3,
                    }).ToList(),
                };
                order.TotalAmount = order.Items.Sum(i => i.Price * i.Quantity);
                _context.Orders.Add(order);
            }
            await _context.SaveChangesAsync();
            return samples.Length;
        }

        // Bình luận mẫu đủ 1–5 sao (để thử trang quản lý đánh giá)
        private async Task<int> SeedCommentsAsync(Dictionary<string, User> users, Dictionary<string, Product> products)
        {
            var now = DateTime.UtcNow;
            var samples = new[]
            {
                ("user@gmail.com", "Áo Polo Phối Viền Đen", 5, "Vải mát, form đẹp, mặc đi làm rất ổn. Sẽ mua thêm màu khác."),
                ("user@gmail.com", "Quần Jean Ống Suông Xanh Nhạt", 4, "Quần đẹp, đúng size 30, chỉ hơi dài một chút."),
                ("user@gmail.com", "Áo Hoodie Khoá Cổ Đen", 5, "Nỉ dày, ấm, mặc mùa đông rất hợp."),
                ("user2@gmail.com", "Áo Polo Oversize Trắng", 5, "Áo trắng tinh, chất cotton mềm, giao hàng nhanh."),
                ("user2@gmail.com", "Quần Jean Baggy Rách Gối", 2, "Quần hơi rộng so với mình, phải đổi size."),
                ("user2@gmail.com", "Áo Khoác Bomber Varsity Đen", 4, "Bo sọc đẹp như hình, nút bấm chắc chắn."),
                ("user@gmail.com", "Quần Short Jean Xanh Đậm", 3, "Màu đẹp nhưng vải hơi cứng lúc mới mua."),
                ("user2@gmail.com", "Áo Polo Phối Màu Trắng Đỏ Đô", 1, "Áo bị lem màu đỏ sang phần trắng sau lần giặt đầu."),
                ("user@gmail.com", "Áo Sơ Mi Khoác Túi Hộp Be", 4, "Mặc khoác ngoài áo thun rất đẹp, vải không nhăn."),
                ("user2@gmail.com", "Quần Tây Ống Đứng Đen", 5, "Quần đứng dáng, mặc đi làm lịch sự."),
            };

            var day = 0;
            foreach (var (email, productName, rating, content) in samples)
            {
                _context.Comments.Add(new Comment
                {
                    UserId = users[email].Id,
                    ProductId = products[productName].Id,
                    Rating = rating,
                    Content = content,
                    CreatedAt = now.AddDays(-(++day)),
                });
            }
            await _context.SaveChangesAsync();
            return samples.Length;
        }
    }
}

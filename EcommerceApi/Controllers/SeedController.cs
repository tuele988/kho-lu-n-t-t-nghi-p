using BCrypt.Net;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.Models;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("api/seed")]
    public class SeedController : ControllerBase
    {
        private static readonly SemaphoreSlim _lock = new(1, 1);
        private readonly AppDbContext _context;

        public SeedController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> Seed()
        {
            // Chặn 2 request seed chạy cùng lúc
            if (!await _lock.WaitAsync(0))
                return Conflict(new { message = "Seed đang chạy, vui lòng đợi." });

            try
            {
                var addedUsers = await SeedUsersAsync();
                var addedProducts = await SeedProductsAsync();

                return Ok(new
                {
                    message = "✅ Seed data thành công!",
                    addedUsers,
                    addedProducts,
                    admin = "admin@gmail.com / admin123",
                    user = "user@gmail.com / 123456"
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

        private async Task<int> SeedUsersAsync()
        {
            var count = 0;

            if (!await _context.Users.AnyAsync(u => u.Email == "admin@gmail.com"))
            {
                _context.Users.Add(new User
                {
                    Email = "admin@gmail.com",
                    Password = BCrypt.Net.BCrypt.HashPassword("admin123"),
                    Name = "Administrator",
                    Role = "admin"
                });
                count++;
            }

            if (!await _context.Users.AnyAsync(u => u.Email == "user@gmail.com"))
            {
                _context.Users.Add(new User
                {
                    Email = "user@gmail.com",
                    Password = BCrypt.Net.BCrypt.HashPassword("123456"),
                    Name = "Nguyễn Văn A",
                    Phone = "0987654321",
                    Role = "user"
                });
                count++;
            }

            if (count > 0) await _context.SaveChangesAsync(); // lưu users riêng
            return count;
        }

        private async Task<int> SeedProductsAsync()
        {
            if (await _context.Products.AnyAsync()) return 0;

            var products = new List<Product>
            {
            // ===== ÁO THUN =====
            new() { Name = "Áo Thun Cotton Basic Trắng", Category = "AoThun", Price = 189000, OldPrice = 229000, Sold = 320, TotalSold = 450, Views = 1200, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Cotton 100%\",\"size\":\"S,M,L,XL\"}", Desc = "Áo thun basic form regular." },
            new() { Name = "Áo Thun Local Brand Oversize", Category = "AoThun", Price = 259000, Sold = 275, TotalSold = 380, Views = 980, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Cotton 2 chiều\",\"size\":\"M,L,XL\"}", Desc = "Form oversize chuẩn streetwear." },
            new() { Name = "Áo Thun Polo Nam Basic", Category = "AoThun", Price = 229000, OldPrice = 279000, Sold = 210, TotalSold = 300, Views = 850, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Cá sấu cotton\",\"size\":\"M,L,XL,XXL\"}", Desc = "Polo cổ bẻ lịch sự, thoáng mát." },
            new() { Name = "Áo Thun Tay Lỡ Unisex", Category = "AoThun", Price = 199000, Sold = 180, TotalSold = 260, Views = 720, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Cotton compact\",\"size\":\"Free size\"}", Desc = "Tay lỡ form rộng, mặc đi chơi hoặc đi học." },
            new() { Name = "Áo Thun Ba Lỗ Thể Thao", Category = "AoThun", Price = 149000, OldPrice = 179000, Sold = 95, TotalSold = 140, Views = 430, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Thun lạnh\",\"size\":\"M,L,XL\"}", Desc = "Ba lỗ co giãn, thấm hút mồ hôi tốt." },
            new() { Name = "Áo Thun In Hình Graphic", Category = "AoThun", Price = 239000, Sold = 150, TotalSold = 220, Views = 690, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Cotton 100%\",\"size\":\"S,M,L,XL\"}", Desc = "Họa tiết in graphic cá tính, không bong tróc." },

            // ===== ÁO SƠ MI =====
            new() { Name = "Áo Sơ Mi Trắng Công Sở", Category = "AoSoMi", Price = 299000, OldPrice = 349000, Sold = 260, TotalSold = 400, Views = 1100, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Cotton lụa\",\"size\":\"S,M,L,XL\"}", Desc = "Sơ mi trắng form slim fit, ít nhăn." },
            new() { Name = "Áo Sơ Mi Sọc Caro Flannel", Category = "AoSoMi", Price = 329000, Sold = 120, TotalSold = 190, Views = 600, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Flannel\",\"size\":\"M,L,XL\"}", Desc = "Họa tiết caro trẻ trung, mặc layer đẹp." },
            new() { Name = "Áo Sơ Mi Linen Tay Ngắn", Category = "AoSoMi", Price = 279000, OldPrice = 319000, Sold = 140, TotalSold = 210, Views = 640, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Linen\",\"size\":\"M,L,XL\"}", Desc = "Vải linen mát nhẹ, phù hợp mùa hè." },
            new() { Name = "Áo Sơ Mi Oxford Xanh Nhạt", Category = "AoSoMi", Price = 319000, Sold = 110, TotalSold = 170, Views = 520, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Oxford cotton\",\"size\":\"S,M,L,XL\"}", Desc = "Vải oxford dày dặn, đứng form." },
            new() { Name = "Áo Sơ Mi Denim Nam", Category = "AoSoMi", Price = 389000, OldPrice = 459000, Sold = 85, TotalSold = 130, Views = 480, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Denim mềm\",\"size\":\"M,L,XL\"}", Desc = "Sơ mi denim phong cách phóng khoáng." },

            // ===== ÁO KHOÁC =====
            new() { Name = "Áo Khoác Bomber Nam", Category = "AoKhoac", Price = 459000, OldPrice = 549000, Sold = 190, TotalSold = 280, Views = 950, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Dù 2 lớp\",\"size\":\"M,L,XL\"}", Desc = "Bomber form ngắn, bo gấu ôm gọn." },
            new() { Name = "Áo Khoác Hoodie Nỉ Bông", Category = "AoKhoac", Price = 349000, Sold = 300, TotalSold = 420, Views = 1300, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Nỉ bông\",\"size\":\"M,L,XL\"}", Desc = "Hoodie dày dặn, giữ ấm tốt." },
            new() { Name = "Áo Khoác Jean Unisex", Category = "AoKhoac", Price = 429000, Sold = 100, TotalSold = 160, Views = 560, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Denim\",\"size\":\"M,L,XL\"}", Desc = "Khoác jean phối được nhiều phong cách." },
            new() { Name = "Áo Khoác Gió Chống Nước", Category = "AoKhoac", Price = 379000, OldPrice = 449000, Sold = 130, TotalSold = 200, Views = 670, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Dù chống nước\",\"size\":\"M,L,XL,XXL\"}", Desc = "Nhẹ, chống gió, chống nước nhẹ." },
            new() { Name = "Áo Cardigan Len Mỏng", Category = "AoKhoac", Price = 319000, Sold = 90, TotalSold = 135, Views = 410, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Len cotton\",\"size\":\"Free size\"}", Desc = "Cardigan mỏng nhẹ, khoác ngoài văn phòng." },

            // ===== QUẦN JEAN =====
            new() { Name = "Quần Jean Slim Fit Xanh Đậm", Category = "QuanJean", Price = 399000, OldPrice = 479000, Sold = 280, TotalSold = 410, Views = 1150, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Denim co giãn\",\"size\":\"29,30,31,32,34\"}", Desc = "Jean slim fit ôm vừa, co giãn thoải mái." },
            new() { Name = "Quần Jean Ống Rộng Baggy", Category = "QuanJean", Price = 429000, Sold = 210, TotalSold = 310, Views = 890, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Denim cotton\",\"size\":\"28,30,32,34\"}", Desc = "Baggy ống rộng, style đường phố." },
            new() { Name = "Quần Jean Rách Gối", Category = "QuanJean", Price = 449000, OldPrice = 529000, Sold = 120, TotalSold = 190, Views = 640, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Denim\",\"size\":\"29,30,31,32\"}", Desc = "Phong cách cá tính với chi tiết rách nhẹ." },
            new() { Name = "Quần Jean Đen Straight", Category = "QuanJean", Price = 419000, Sold = 150, TotalSold = 230, Views = 720, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Denim co giãn\",\"size\":\"29,30,31,32,34\"}", Desc = "Form suông đứng dáng, dễ phối đồ." },
            new() { Name = "Quần Jean Nữ Lưng Cao", Category = "QuanJean", Price = 389000, OldPrice = 459000, Sold = 230, TotalSold = 340, Views = 980, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Denim co giãn\",\"size\":\"S,M,L\"}", Desc = "Lưng cao tôn dáng, tôn chân dài." },

            // ===== QUẦN TÂY / KAKI =====
            new() { Name = "Quần Tây Công Sở Đen", Category = "QuanTay", Price = 359000, Sold = 170, TotalSold = 260, Views = 780, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Vải tây cao cấp\",\"size\":\"29,30,31,32,34\"}", Desc = "Quần tây ống đứng, ít nhăn, dễ giặt ủi." },
            new() { Name = "Quần Kaki Chinos Be", Category = "QuanTay", Price = 329000, OldPrice = 389000, Sold = 190, TotalSold = 290, Views = 830, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Kaki co giãn\",\"size\":\"29,30,31,32,34\"}", Desc = "Chinos lịch sự, mặc đi làm hay đi chơi đều hợp." },
            new() { Name = "Quần Jogger Kaki Nam", Category = "QuanTay", Price = 299000, Sold = 140, TotalSold = 210, Views = 610, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Kaki\",\"size\":\"M,L,XL\"}", Desc = "Jogger bo gấu năng động." },
            new() { Name = "Quần Culottes Nữ Ống Rộng", Category = "QuanTay", Price = 289000, OldPrice = 339000, Sold = 110, TotalSold = 170, Views = 520, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Tuyết mưa\",\"size\":\"S,M,L\"}", Desc = "Ống rộng thoáng mát, che khuyết điểm tốt." },
            new() { Name = "Quần Kaki Túi Hộp Cargo", Category = "QuanTay", Price = 369000, Sold = 160, TotalSold = 240, Views = 760, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Kaki dày\",\"size\":\"M,L,XL\"}", Desc = "Cargo nhiều túi, phong cách workwear." },

            // ===== QUẦN SHORT =====
            new() { Name = "Quần Short Kaki Nam", Category = "QuanShort", Price = 229000, OldPrice = 269000, Sold = 200, TotalSold = 300, Views = 840, IsBestSeller = true, Img = "", Specs = "{\"material\":\"Kaki co giãn\",\"size\":\"M,L,XL\"}", Desc = "Short kaki dài ngang gối, dễ phối." },
            new() { Name = "Quần Short Jean Rách", Category = "QuanShort", Price = 249000, Sold = 130, TotalSold = 190, Views = 580, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Denim\",\"size\":\"29,30,31,32\"}", Desc = "Short jean cá tính, mặc mùa hè." },
            new() { Name = "Quần Short Thể Thao Dù", Category = "QuanShort", Price = 169000, OldPrice = 199000, Sold = 250, TotalSold = 370, Views = 910, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Dù thun\",\"size\":\"M,L,XL,XXL\"}", Desc = "Nhẹ, khô nhanh, phù hợp tập gym và chạy bộ." },
            new() { Name = "Quần Short Đùi Nỉ Unisex", Category = "QuanShort", Price = 189000, Sold = 120, TotalSold = 180, Views = 500, IsBestSeller = false, Img = "", Specs = "{\"material\":\"Nỉ da cá\",\"size\":\"Free size\"}", Desc = "Mặc ở nhà hoặc đi chơi đều thoải mái." },
        };

            _context.Products.AddRange(products);
            await _context.SaveChangesAsync(); // lưu products riêng
            return products.Count;
        }
    }
}
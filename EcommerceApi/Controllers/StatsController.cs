using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.Models;

namespace WebApi.Controllers
{
    // Số liệu cho trang "Tổng quan" của admin (báo cáo nhanh: doanh thu, đơn hàng, đã bán, tồn kho)
    [ApiController]
    [Route("api/admin/stats")]
    [Authorize(Roles = "admin")]
    public class StatsController : ControllerBase
    {
        public const int LowStockThreshold = 5;            // còn <= 5 cái thì cảnh báo "sắp hết" (dùng chung với thông báo đơn mới)
        private static readonly TimeSpan VnOffset = TimeSpan.FromHours(7); // giờ Việt Nam (UTC+7, không đổi giờ)
        private static readonly int[] AllowedDays = { 7, 30, 90 };

        private readonly AppDbContext _context;

        public StatsController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/admin/stats/overview?days=30
        // Quy ước:
        // - Doanh thu = tổng tiền các đơn KHÔNG bị hủy (gồm chờ xử lý, đang giao, đã giao); "đã giao" tách riêng.
        // - Đã bán = tổng số lượng trong các đơn không bị hủy (tính từ đơn hàng thật, không dùng con số TotalSold admin nhập).
        // - Kỳ trước = khoảng thời gian dài bằng kỳ đang xem, ngay trước đó (để so sánh tăng / giảm).
        // - Tồn kho = số liệu HIỆN TẠI, không phụ thuộc kỳ.
        [HttpGet("overview")]
        public async Task<IActionResult> Overview([FromQuery] int days = 30)
        {
            if (!AllowedDays.Contains(days))
                return BadRequest(new { message = $"days chỉ nhận {string.Join(", ", AllowedDays)}" });

            // Mốc thời gian tính theo ngày Việt Nam: kỳ gồm `days` ngày, tính cả hôm nay
            var nowVn = DateTime.UtcNow + VnOffset;
            var fromVn = nowVn.Date.AddDays(-(days - 1));
            var from = DateTime.SpecifyKind(fromVn - VnOffset, DateTimeKind.Utc);
            var prevFrom = from.AddDays(-days);

            // Đơn trong 2 kỳ (đang xem + kỳ trước): chỉ lấy vài cột, nhóm theo ngày ở C# để đúng múi giờ VN
            var orders = await _context.Orders.AsNoTracking()
                .Where(o => o.CreatedAt >= prevFrom)
                .Select(o => new { o.Id, o.CreatedAt, o.Status, o.TotalAmount })
                .ToListAsync();
            var current = orders.Where(o => o.CreatedAt >= from).ToList();
            var previous = orders.Where(o => o.CreatedAt < from).ToList();
            static bool Counted(string status) => status != OrderStatus.Cancelled;

            var dailyRevenue = Enumerable.Range(0, days)
                .Select(i => fromVn.AddDays(i))
                .Select(day => new
                {
                    Date = day.ToString("yyyy-MM-dd"),
                    Revenue = current.Where(o => Counted(o.Status) && (o.CreatedAt + VnOffset).Date == day).Sum(o => (long)o.TotalAmount),
                    Orders = current.Count(o => (o.CreatedAt + VnOffset).Date == day),
                })
                .ToList();

            // Số lượng bán + doanh thu theo sản phẩm (đơn không hủy trong kỳ). Nhóm theo tên đã lưu lúc mua
            // để sản phẩm đã bị xóa vẫn được tính
            var soldItems = _context.OrderItems.AsNoTracking()
                .Where(i => i.Order.CreatedAt >= from && i.Order.Status != OrderStatus.Cancelled);
            var prevSold = await _context.OrderItems.AsNoTracking()
                .Where(i => i.Order.CreatedAt >= prevFrom && i.Order.CreatedAt < from && i.Order.Status != OrderStatus.Cancelled)
                .SumAsync(i => (int?)i.Quantity) ?? 0;
            var byProduct = await soldItems
                .GroupBy(i => new { i.ProductId, i.ProductName })
                .Select(g => new
                {
                    g.Key.ProductId,
                    Name = g.Key.ProductName,
                    Quantity = g.Sum(i => i.Quantity),
                    Revenue = g.Sum(i => (long)i.Price * i.Quantity),
                })
                .ToListAsync();

            var productImgs = await _context.Products.AsNoTracking()
                .Select(p => new { p.Id, p.Img, p.Stock })
                .ToDictionaryAsync(p => p.Id);
            var topProducts = byProduct
                .OrderByDescending(p => p.Quantity).ThenByDescending(p => p.Revenue)
                .Take(5)
                .Select(p => new
                {
                    p.ProductId,
                    p.Name,
                    Img = p.ProductId is Guid id && productImgs.TryGetValue(id, out var info) ? info.Img : null,
                    Stock = p.ProductId is Guid sid && productImgs.TryGetValue(sid, out var sinfo) ? sinfo.Stock : (int?)null,
                    p.Quantity,
                    p.Revenue,
                })
                .ToList();

            // Tồn kho hiện tại (giá trị tồn = số lượng x giá bán, dùng long để không tràn int)
            var byCategory = await _context.Products.AsNoTracking()
                .GroupBy(p => p.Category)
                .Select(g => new
                {
                    Category = g.Key,
                    Products = g.Count(),
                    Units = g.Sum(p => p.Stock),
                    Value = g.Sum(p => (long)p.Stock * p.Price),
                    OutOfStock = g.Count(p => p.Stock <= 0),
                })
                .OrderByDescending(c => c.Value)
                .ToListAsync();

            var lowStock = await _context.Products.AsNoTracking()
                .Where(p => p.Stock <= LowStockThreshold)
                .OrderBy(p => p.Stock).ThenByDescending(p => p.TotalSold)
                .Select(p => new { p.Id, p.Name, p.Img, p.Category, p.Stock })
                .Take(8)
                .ToListAsync();

            var ratingCount = await _context.Comments.CountAsync();
            var ratingAvg = ratingCount == 0 ? 0 : Math.Round(await _context.Comments.AverageAsync(c => (double)c.Rating), 1);

            return Ok(new
            {
                Days = days,
                From = fromVn.ToString("yyyy-MM-dd"),
                To = nowVn.ToString("yyyy-MM-dd"),
                Revenue = new
                {
                    Total = current.Where(o => Counted(o.Status)).Sum(o => (long)o.TotalAmount),
                    Delivered = current.Where(o => o.Status == OrderStatus.Delivered).Sum(o => (long)o.TotalAmount),
                    Previous = previous.Where(o => Counted(o.Status)).Sum(o => (long)o.TotalAmount),
                },
                Orders = new
                {
                    Total = current.Count,
                    Previous = previous.Count,
                    // Đơn đang chờ xử lý (mọi thời điểm, không theo kỳ) – việc admin cần làm ngay
                    PendingNow = await _context.Orders.CountAsync(o => o.Status == OrderStatus.Pending),
                    ByStatus = OrderStatus.All.Select(s => new { Status = s, Count = current.Count(o => o.Status == s) }),
                },
                ItemsSold = new { Total = byProduct.Sum(p => p.Quantity), Previous = prevSold },
                Inventory = new
                {
                    Products = byCategory.Sum(c => c.Products),
                    Units = byCategory.Sum(c => c.Units),
                    Value = byCategory.Sum(c => c.Value),
                    OutOfStock = byCategory.Sum(c => c.OutOfStock),
                    LowStock = await _context.Products.CountAsync(p => p.Stock > 0 && p.Stock <= LowStockThreshold),
                    LowStockThreshold,
                    ByCategory = byCategory,
                    LowStockProducts = lowStock,
                },
                Rating = new { Average = ratingAvg, Count = ratingCount },
                DailyRevenue = dailyRevenue,
                TopProducts = topProducts,
            });
        }
    }
}

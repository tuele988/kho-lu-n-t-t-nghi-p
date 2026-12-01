using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.DTOs;
using WebApi.Models;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("api/orders")]
    [Authorize] // mọi thao tác với đơn hàng đều phải đăng nhập
    public class OrdersController : ControllerBase
    {
        private const string AdminRoles = "Admin,admin";
        private const int MaxQuantity = 99;

        private readonly AppDbContext _context;

        public OrdersController(AppDbContext context)
        {
            _context = context;
        }

        private Guid? CurrentUserId =>
            Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

        private bool IsAdmin => User.IsInRole("admin") || User.IsInRole("Admin");

        // POST: api/orders (Khách đặt hàng)
        // Người đặt lấy từ token; giá từng sản phẩm và tổng tiền tính lại từ bảng Products,
        // không tin giá / userId client gửi lên (tránh sửa giá thành 0đ hoặc đặt hàng dưới tên người khác)
        [HttpPost]
        public async Task<IActionResult> CreateOrder(CreateOrderDto dto)
        {
            if (CurrentUserId is not Guid userId)
                return Unauthorized(new { message = "Vui lòng đăng nhập để đặt hàng" });
            if (string.IsNullOrWhiteSpace(dto.Address) || string.IsNullOrWhiteSpace(dto.Phone))
                return BadRequest(new { message = "Vui lòng nhập địa chỉ và số điện thoại" });

            var items = dto.Items ?? new List<CreateOrderItemDto>();
            if (items.Count == 0)
                return BadRequest(new { message = "Giỏ hàng trống" });
            if (items.Any(i => i.Quantity < 1 || i.Quantity > MaxQuantity))
                return BadRequest(new { message = $"Số lượng mỗi sản phẩm phải từ 1 đến {MaxQuantity}" });

            var productIds = items.Select(i => i.ProductId).Distinct().ToList();
            var products = await _context.Products.AsNoTracking()
                .Where(p => productIds.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id);
            if (products.Count != productIds.Count)
                return BadRequest(new { message = "Có sản phẩm trong giỏ không còn tồn tại, vui lòng tải lại giỏ hàng" });

            // Gộp số lượng theo sản phẩm: cùng một áo nhưng khác size vẫn trừ chung một kho
            var needed = ToStockLines(items.Select(i => (i.ProductId, i.Quantity)));

            // Kiểm tra sớm theo dữ liệu vừa đọc để báo cho khách mọi dòng thiếu hàng trong một lần.
            // Bước này CHƯA chống được tranh chấp; việc đó do câu UPDATE có điều kiện bên dưới đảm nhận
            var shortages = needed
                .Where(n => products[n.ProductId].Stock < n.Quantity)
                .Select(n => new StockShortage(n.ProductId, products[n.ProductId].Name, products[n.ProductId].Stock))
                .ToList();
            if (shortages.Count > 0)
                return OutOfStock(shortages);

            var order = new Order
            {
                UserId = userId,
                Address = dto.Address.Trim(),
                Phone = dto.Phone.Trim(),
                Status = OrderStatus.Pending,
                CreatedAt = DateTime.UtcNow,
                Items = items.Select(i => new OrderItem
                {
                    ProductId = i.ProductId,
                    Quantity = i.Quantity,
                    Price = products[i.ProductId].Price,
                    Size = string.IsNullOrWhiteSpace(i.Size) ? null : i.Size.Trim(),
                    Color = string.IsNullOrWhiteSpace(i.Color) ? null : i.Color.Trim(),
                }).ToList(),
            };
            order.TotalAmount = order.Items.Sum(i => i.Price * i.Quantity);

            // Trừ kho + tạo đơn trong CÙNG một transaction: thiếu hàng ở bất kỳ dòng nào thì huỷ toàn bộ
            await using var tx = await _context.Database.BeginTransactionAsync();

            var failed = await TryTakeStockAsync(needed);
            if (failed != null)
            {
                await tx.RollbackAsync();
                // Có người khác vừa mua mất phần hàng cuối cùng giữa lúc kiểm tra và lúc trừ kho
                var available = await _context.Products.Where(p => p.Id == failed.Value)
                    .Select(p => p.Stock).FirstAsync();
                return OutOfStock(new[] { new StockShortage(failed.Value, products[failed.Value].Name, available) });
            }

            _context.Orders.Add(order);
            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            return await GetOrder(order.Id);
        }

        // GET: api/orders/{id} – admin xem mọi đơn, khách chỉ xem đơn của mình
        [HttpGet("{id:guid}")]
        public async Task<IActionResult> GetOrder(Guid id)
        {
            var order = await (
                from o in _context.Orders
                where o.Id == id
                join user in _context.Users on o.UserId equals user.Id into userGroup
                from user in userGroup.DefaultIfEmpty()
                select new
                {
                    o.Id,
                    o.UserId,
                    UserName = user != null ? user.Name : null,
                    o.TotalAmount,
                    o.Status,
                    o.Address,
                    o.Phone,
                    o.CreatedAt,
                    Items = (
                        from oi in _context.OrderItems
                        where oi.OrderId == o.Id
                        join p in _context.Products on oi.ProductId equals p.Id into prodGroup
                        from p in prodGroup.DefaultIfEmpty()
                        select new
                        {
                            oi.Id,
                            oi.ProductId,
                            ProductName = p != null ? p.Name : "Sản phẩm đã xóa",
                            ProductImg = p != null ? p.Img : null,
                            oi.Quantity,
                            oi.Price,
                            oi.Size,
                            oi.Color
                        }
                    ).ToList()
                }
            ).FirstOrDefaultAsync();

            // Đơn của người khác: báo "không tìm thấy" (không tiết lộ là đơn có tồn tại)
            if (order == null || (!IsAdmin && order.UserId != CurrentUserId))
                return NotFound(new { message = "Không tìm thấy đơn hàng" });
            return Ok(order);
        }

        // GET: api/orders (Admin: tất cả đơn hàng + chi tiết)
        [Authorize(Roles = AdminRoles)]
        [HttpGet]
        public async Task<IActionResult> GetAllOrders()
        {
            var orders = await (
                from o in _context.Orders
                join user in _context.Users on o.UserId equals user.Id into userGroup
                from user in userGroup.DefaultIfEmpty()
                orderby o.CreatedAt descending
                select new
                {
                    o.Id,
                    o.UserId,
                    UserName = user != null ? user.Name : null,
                    o.TotalAmount,
                    o.Status,
                    o.Address,
                    o.Phone,
                    o.CreatedAt,
                    Items = (
                        from oi in _context.OrderItems
                        where oi.OrderId == o.Id
                        join p in _context.Products on oi.ProductId equals p.Id into prodGroup
                        from p in prodGroup.DefaultIfEmpty()
                        select new
                        {
                            oi.Id,
                            oi.ProductId,
                            ProductName = p != null ? p.Name : "Sản phẩm đã xóa",
                            ProductImg = p != null ? p.Img : null,
                            oi.Quantity,
                            oi.Price,
                            oi.Size,
                            oi.Color
                        }
                    ).ToList()
                }
            ).ToListAsync();

            return Ok(orders);
        }

        // PUT: api/orders/{id} (Admin cập nhật đơn hàng)
        // Chuyển sang "Đã hủy" -> trả hàng về kho; mở lại đơn đã hủy -> trừ kho lại (không đủ hàng thì 409)
        [Authorize(Roles = AdminRoles)]
        [HttpPut("{id:guid}")]
        public async Task<IActionResult> UpdateOrder(Guid id, UpdateOrderDto dto)
        {
            var status = OrderStatus.Normalize(dto.Status);
            if (status == null)
                return BadRequest(new { message = $"Trạng thái không hợp lệ, chỉ nhận: {string.Join(", ", OrderStatus.All)}" });
            if (string.IsNullOrWhiteSpace(dto.Address) || string.IsNullOrWhiteSpace(dto.Phone))
                return BadRequest(new { message = "Địa chỉ và số điện thoại không được để trống" });
            if (dto.TotalAmount < 0)
                return BadRequest(new { message = "Tổng tiền không hợp lệ" });

            await using var tx = await _context.Database.BeginTransactionAsync();

            // Khoá dòng đơn hàng: 2 admin bấm "Hủy" cùng lúc thì người sau phải chờ người trước xong
            // rồi mới đọc trạng thái -> hàng không bị cộng lại kho 2 lần
            var order = await LockOrderAsync(id);
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng" });

            var wasCancelled = OrderStatus.Normalize(order.Status) == OrderStatus.Cancelled;
            var nowCancelled = status == OrderStatus.Cancelled;

            if (!wasCancelled && nowCancelled)
            {
                await ReturnStockAsync(id);
            }
            else if (wasCancelled && !nowCancelled)
            {
                var failed = await TryTakeStockAsync(await OrderStockLinesAsync(id));
                if (failed != null)
                {
                    await tx.RollbackAsync();
                    var product = await _context.Products.AsNoTracking().FirstAsync(p => p.Id == failed.Value);
                    return Conflict(new
                    {
                        message = $"Không mở lại được đơn: \"{product.Name}\" chỉ còn {product.Stock} sản phẩm trong kho",
                        items = new[] { new StockShortage(product.Id, product.Name, product.Stock) },
                    });
                }
            }

            order.Address = dto.Address.Trim();
            order.Phone = dto.Phone.Trim();
            order.Status = status;
            order.TotalAmount = dto.TotalAmount;

            await _context.SaveChangesAsync();
            await tx.CommitAsync();
            return await GetOrder(id);
        }

        // DELETE: api/orders/{id} (Admin xóa đơn hàng & chi tiết đơn hàng)
        // Đơn đang chờ xử lý / đang giao bị xóa thì trả hàng về kho (đơn đã hủy đã trả rồi, đơn đã giao thì hàng đã đi)
        [Authorize(Roles = AdminRoles)]
        [HttpDelete("{id:guid}")]
        public async Task<IActionResult> DeleteOrder(Guid id)
        {
            await using var tx = await _context.Database.BeginTransactionAsync();

            var order = await LockOrderAsync(id);
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng" });

            var status = OrderStatus.Normalize(order.Status);
            if (status == OrderStatus.Pending || status == OrderStatus.Shipping)
                await ReturnStockAsync(id);

            // Xóa toàn bộ OrderItems liên quan trước
            var relatedItems = await _context.OrderItems.Where(oi => oi.OrderId == id).ToListAsync();
            _context.OrderItems.RemoveRange(relatedItems);

            _context.Orders.Remove(order);
            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            return Ok(new { message = "Đã xoá đơn hàng thành công", deletedOrderId = id });
        }

        // ===== Tồn kho =====

        private record StockLine(Guid ProductId, int Quantity);

        // Trả về cho client để giỏ hàng biết dòng nào thiếu và còn bao nhiêu
        private record StockShortage(Guid ProductId, string Name, int Available);

        // Gộp theo sản phẩm và sắp theo Id: mọi request khoá các dòng Products theo cùng một thứ tự
        // -> hai đơn cùng chứa áo A và quần B không thể chờ khoá lẫn nhau (deadlock)
        private static List<StockLine> ToStockLines(IEnumerable<(Guid ProductId, int Quantity)> items) =>
            items.GroupBy(i => i.ProductId)
                .Select(g => new StockLine(g.Key, g.Sum(i => i.Quantity)))
                .OrderBy(l => l.ProductId)
                .ToList();

        private async Task<List<StockLine>> OrderStockLinesAsync(Guid orderId)
        {
            var rows = await _context.OrderItems.AsNoTracking()
                .Where(oi => oi.OrderId == orderId)
                .Select(oi => new { oi.ProductId, oi.Quantity })
                .ToListAsync();
            return ToStockLines(rows.Select(r => (r.ProductId, r.Quantity)));
        }

        // Trừ kho từng sản phẩm bằng MỘT câu lệnh có điều kiện:
        //   UPDATE "Products" SET "Stock" = "Stock" - @q ... WHERE "Id" = @id AND "Stock" >= @q
        // PostgreSQL khoá dòng khi UPDATE; request thứ hai phải chờ, rồi kiểm tra lại điều kiện trên dữ liệu
        // MỚI NHẤT (Stock đã về 0) -> 0 dòng bị sửa -> biết là hết hàng. Không có khoảng hở "đọc rồi mới ghi".
        // Trả về Id sản phẩm không đủ hàng (gọi trong transaction, caller tự rollback), null nếu trừ được hết
        private async Task<Guid?> TryTakeStockAsync(IEnumerable<StockLine> lines)
        {
            foreach (var line in lines)
            {
                var qty = line.Quantity;
                var updated = await _context.Products
                    .Where(p => p.Id == line.ProductId && p.Stock >= qty)
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(p => p.Stock, p => p.Stock - qty)
                        .SetProperty(p => p.Sold, p => p.Sold + qty)
                        .SetProperty(p => p.TotalSold, p => p.TotalSold + qty));
                if (updated == 0) return line.ProductId;
            }
            return null;
        }

        // Trả hàng của đơn về kho (hủy / xóa đơn); số đã bán giảm tương ứng, không xuống dưới 0
        private async Task ReturnStockAsync(Guid orderId)
        {
            foreach (var line in await OrderStockLinesAsync(orderId))
            {
                var qty = line.Quantity;
                await _context.Products
                    .Where(p => p.Id == line.ProductId)
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(p => p.Stock, p => p.Stock + qty)
                        .SetProperty(p => p.Sold, p => p.Sold > qty ? p.Sold - qty : 0)
                        .SetProperty(p => p.TotalSold, p => p.TotalSold > qty ? p.TotalSold - qty : 0));
            }
        }

        // SELECT ... FOR UPDATE: giữ khoá dòng đơn hàng tới khi transaction kết thúc.
        // Dùng ToListAsync (không FirstOrDefault) để EF gửi nguyên câu SQL, không bọc thành subquery
        private async Task<Order?> LockOrderAsync(Guid id) =>
            (await _context.Orders
                .FromSqlInterpolated($@"SELECT * FROM ""Orders"" WHERE ""Id"" = {id} FOR UPDATE")
                .ToListAsync())
            .FirstOrDefault();

        private ConflictObjectResult OutOfStock(IReadOnlyCollection<StockShortage> shortages)
        {
            var detail = string.Join(", ", shortages.Select(s =>
                s.Available > 0 ? $"\"{s.Name}\" chỉ còn {s.Available}" : $"\"{s.Name}\" đã hết hàng"));
            return Conflict(new { message = $"Không đủ hàng: {detail}. Vui lòng cập nhật giỏ hàng.", items = shortages });
        }
    }
}

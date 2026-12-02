using System.Security.Claims;
using EcommerceApi.SignalR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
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
        private readonly IHubContext<AdminHub> _adminHub;
        private readonly ILogger<OrdersController> _logger;

        public OrdersController(AppDbContext context, IHubContext<AdminHub> adminHub, ILogger<OrdersController> logger)
        {
            _context = context;
            _adminHub = adminHub;
            _logger = logger;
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

            var receiverName = dto.ReceiverName?.Trim();
            if (string.IsNullOrEmpty(receiverName))
                receiverName = await _context.Users.Where(u => u.Id == userId).Select(u => u.Name).FirstOrDefaultAsync();
            if (string.IsNullOrEmpty(receiverName))
                return BadRequest(new { message = "Vui lòng nhập họ tên người nhận" });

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
                ReceiverName = receiverName,
                Address = dto.Address.Trim(),
                Phone = dto.Phone.Trim(),
                Note = string.IsNullOrWhiteSpace(dto.Note) ? null : dto.Note.Trim(),
                Status = OrderStatus.Pending,
                CreatedAt = DateTime.UtcNow,
                Items = items.Select(i => new OrderItem
                {
                    ProductId = i.ProductId,
                    // Lưu lại tên, ảnh, giá lúc mua (sau này sửa / xóa sản phẩm không làm sai đơn cũ)
                    ProductName = products[i.ProductId].Name,
                    ProductImg = products[i.ProductId].Img,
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

            // Đơn đã lưu xong mới báo cho admin (báo trước khi commit thì đơn có thể bị rollback)
            await NotifyAdminsAsync(order, needed);

            return await GetOrder(order.Id);
        }

        // Đơn hàng trả về cho client (dùng chung cho xem 1 đơn và danh sách đơn).
        // Tên / ảnh / giá sản phẩm lấy từ chính dòng đơn (đã lưu lúc mua), không join bảng Products
        private IQueryable<object> OrderView(IQueryable<Order> orders) =>
            from o in orders
            join user in _context.Users on o.UserId equals user.Id into userGroup
            from user in userGroup.DefaultIfEmpty()
            orderby o.CreatedAt descending
            select new
            {
                o.Id,
                o.UserId,
                UserName = user != null ? user.Name : null,
                o.ReceiverName,
                o.TotalAmount,
                o.Status,
                o.Address,
                o.Phone,
                o.Note,
                o.CreatedAt,
                Items = _context.OrderItems
                    .Where(oi => oi.OrderId == o.Id)
                    .Select(oi => new
                    {
                        oi.Id,
                        oi.ProductId,
                        oi.ProductName,
                        oi.ProductImg,
                        ProductDeleted = oi.ProductId == null,
                        oi.Quantity,
                        oi.Price,
                        oi.Size,
                        oi.Color
                    })
                    .ToList()
            };

        // GET: api/orders/{id} – admin xem mọi đơn, khách chỉ xem đơn của mình
        [HttpGet("{id:guid}")]
        public async Task<IActionResult> GetOrder(Guid id)
        {
            // Đơn của người khác: báo "không tìm thấy" (không tiết lộ là đơn có tồn tại)
            var query = _context.Orders.Where(o => o.Id == id);
            if (!IsAdmin) query = query.Where(o => o.UserId == CurrentUserId);

            var order = await OrderView(query).FirstOrDefaultAsync();
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng" });
            return Ok(order);
        }

        // GET: api/orders/my – khách xem lịch sử đơn hàng của chính mình (mới nhất trước)
        [HttpGet("my")]
        public async Task<IActionResult> GetMyOrders()
        {
            if (CurrentUserId is not Guid userId)
                return Unauthorized(new { message = "Vui lòng đăng nhập" });
            return Ok(await OrderView(_context.Orders.Where(o => o.UserId == userId)).ToListAsync());
        }

        // POST: api/orders/{id}/cancel – khách tự hủy đơn của mình khi đơn còn "Chờ xử lý".
        // Đơn đã giao cho đơn vị vận chuyển (SHIPPING) trở đi thì phải liên hệ shop.
        [HttpPost("{id:guid}/cancel")]
        public async Task<IActionResult> CancelMyOrder(Guid id)
        {
            if (CurrentUserId is not Guid userId)
                return Unauthorized(new { message = "Vui lòng đăng nhập" });

            await using var tx = await _context.Database.BeginTransactionAsync();

            // Khoá dòng đơn: khách bấm Hủy đúng lúc admin chuyển sang "Đang giao" thì một trong hai phải chờ,
            // người sau đọc trạng thái mới -> không có chuyện vừa giao vừa trả hàng về kho
            var order = await LockOrderAsync(id);
            if (order == null || order.UserId != userId)
                return NotFound(new { message = "Không tìm thấy đơn hàng" });

            var status = OrderStatus.Normalize(order.Status);
            if (status == OrderStatus.Cancelled)
                return Conflict(new { message = "Đơn hàng đã được hủy trước đó" });
            if (status != OrderStatus.Pending)
                return Conflict(new { message = "Đơn hàng đã được giao cho đơn vị vận chuyển nên không tự hủy được nữa. Vui lòng liên hệ shop (chat ở góc màn hình)." });

            await ReturnStockAsync(id);
            order.Status = OrderStatus.Cancelled;
            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            try
            {
                await _adminHub.Clients.Group(AdminHub.Group).SendAsync("OrderCancelled", new OrderCancelledNotification(
                    order.Id, order.Id.ToString()[..8].ToUpperInvariant(), order.ReceiverName, order.TotalAmount, DateTime.UtcNow));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Không gửi được thông báo hủy đơn {OrderId}", order.Id);
            }

            return await GetOrder(id);
        }

        // GET: api/orders (Admin: tất cả đơn hàng + chi tiết)
        [Authorize(Roles = AdminRoles)]
        [HttpGet]
        public async Task<IActionResult> GetAllOrders()
        {
            var orders = await OrderView(_context.Orders).ToListAsync();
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

            await using var tx = await _context.Database.BeginTransactionAsync();

            // Khoá dòng đơn hàng: 2 admin bấm "Hủy" cùng lúc thì người sau phải chờ người trước xong
            // rồi mới đọc trạng thái -> hàng không bị cộng lại kho 2 lần
            var order = await LockOrderAsync(id);
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng" });

            // Admin đang xem trạng thái cũ (vd khách vừa tự hủy đơn): không ghi đè, báo để tải lại
            if (dto.ExpectedStatus != null && OrderStatus.Normalize(dto.ExpectedStatus) != OrderStatus.Normalize(order.Status))
            {
                await tx.RollbackAsync();
                return Conflict(new
                {
                    message = $"Đơn vừa được cập nhật ở nơi khác (hiện là {OrderStatus.Normalize(order.Status) ?? order.Status}). Danh sách đã được tải lại, vui lòng kiểm tra.",
                    currentStatus = OrderStatus.Normalize(order.Status) ?? order.Status,
                });
            }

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
            // Không cho sửa tay TotalAmount: tổng tiền phải luôn khớp với các dòng của đơn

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

        // ===== Thông báo realtime =====

        // Gửi sự kiện "OrderCreated" tới mọi admin đang mở trang quản trị.
        // Lỗi gửi thông báo chỉ ghi log: không được làm hỏng đơn hàng đã đặt thành công
        private async Task NotifyAdminsAsync(Order order, List<StockLine> lines)
        {
            try
            {
                var ids = lines.Select(l => l.ProductId).ToList();
                var lowStock = await _context.Products.AsNoTracking()
                    .Where(p => ids.Contains(p.Id) && p.Stock <= StatsController.LowStockThreshold)
                    .OrderBy(p => p.Stock)
                    .Select(p => new LowStockAlert(p.Id, p.Name, p.Stock))
                    .ToListAsync();
                var userName = await _context.Users.Where(u => u.Id == order.UserId).Select(u => u.Name).FirstOrDefaultAsync();
                var first = order.Items.First();

                await _adminHub.Clients.Group(AdminHub.Group).SendAsync("OrderCreated", new NewOrderNotification(
                    order.Id,
                    order.Id.ToString()[..8].ToUpperInvariant(),
                    order.ReceiverName,
                    userName,
                    order.TotalAmount,
                    order.Items.Sum(i => i.Quantity),
                    first.ProductName,
                    first.ProductImg,
                    order.CreatedAt,
                    lowStock));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Không gửi được thông báo đơn mới {OrderId}", order.Id);
            }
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
            // Dòng của sản phẩm đã bị xóa (ProductId = null) không còn kho để trả / trừ
            var rows = await _context.OrderItems.AsNoTracking()
                .Where(oi => oi.OrderId == orderId && oi.ProductId != null)
                .Select(oi => new { ProductId = oi.ProductId!.Value, oi.Quantity })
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

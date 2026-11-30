using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.DTOs;
using WebApi.Models;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("api/orders")]
    public class OrdersController : ControllerBase
    {
        private readonly AppDbContext _context;

        public OrdersController(AppDbContext context)
        {
            _context = context;
        }

        // POST: api/orders (Tạo đơn hàng mới cùng với OrderItems)
        [HttpPost]
        public async Task<IActionResult> CreateOrder(CreateOrderDto dto)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var order = new Order
                {
                    UserId = dto.UserId,
                    TotalAmount = dto.TotalAmount,
                    Address = dto.Address,
                    Phone = dto.Phone,
                    Status = "Pending",
                    CreatedAt = DateTime.UtcNow
                };

                _context.Orders.Add(order);
                await _context.SaveChangesAsync();

                // Lưu danh sách sản phẩm trong đơn hàng
                if (dto.Items != null && dto.Items.Any())
                {
                    var orderItems = dto.Items.Select(item => new OrderItem
                    {
                        OrderId = order.Id,
                        ProductId = item.ProductId,
                        Quantity = item.Quantity,
                        Price = item.Price,
                        Size = item.Size,
                        Color = item.Color
                    }).ToList();

                    _context.OrderItems.AddRange(orderItems);
                    await _context.SaveChangesAsync();
                }

                await transaction.CommitAsync();

                return await GetOrder(order.Id);
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Lỗi khi tạo đơn hàng", error = ex.Message });
            }
        }

        // GET: api/orders/{id} (Lấy thông tin 1 đơn hàng + Chi tiết Items)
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

            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng" });
            return Ok(order);
        }

        // GET: api/orders (Lấy tất cả đơn hàng + Chi tiết Items)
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

        // PUT: api/orders/{id} (Cập nhật đơn hàng)
        [HttpPut("{id:guid}")]
        public async Task<IActionResult> UpdateOrder(Guid id, UpdateOrderDto dto)
        {
            var order = await _context.Orders.FindAsync(id);
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng" });

            order.Address = dto.Address;
            order.Phone = dto.Phone;
            order.Status = dto.Status;
            order.TotalAmount = dto.TotalAmount;

            await _context.SaveChangesAsync();
            return await GetOrder(id);
        }

        // DELETE: api/orders/{id} (Xóa đơn hàng & chi tiết đơn hàng)
        [HttpDelete("{id:guid}")]
        public async Task<IActionResult> DeleteOrder(Guid id)
        {
            var order = await _context.Orders.FindAsync(id);
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng" });

            // Xóa toàn bộ OrderItems liên quan trước
            var relatedItems = await _context.OrderItems.Where(oi => oi.OrderId == id).ToListAsync();
            _context.OrderItems.RemoveRange(relatedItems);

            _context.Orders.Remove(order);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Đã xoá đơn hàng thành công", deletedOrderId = id });
        }
    }
}
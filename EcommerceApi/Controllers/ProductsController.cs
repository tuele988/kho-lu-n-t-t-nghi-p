using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.Models;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("api")]
    public class ProductsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ProductsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("products")]
        public async Task<IActionResult> GetProducts()
        {
            var products = await _context.Products.OrderBy(p => p.Id).ToListAsync();
            return Ok(products);
        }

        [HttpGet("products/bestsellers")]
        public async Task<IActionResult> GetBestsellers()
        {
            var bestsellers = await _context.Products
                .Where(p => p.TotalSold >= 50 || p.IsBestSeller)
                .OrderByDescending(p => p.TotalSold)
                .Take(8)
                .ToListAsync();

            return Ok(bestsellers);
        }

        [Authorize(Roles = "admin")]
        [HttpGet("admin/products")]
        public async Task<IActionResult> GetAdminProducts()
        {
            return Ok(await _context.Products.ToListAsync());
        }

        [Authorize(Roles = "admin")]
        [HttpPost("admin/products")]
        public async Task<IActionResult> CreateProduct([FromBody] Product product)
        {
            if (Validate(product) is string error)
                return BadRequest(new { message = error });

            // Id do server sinh (client gửi Id trùng sẽ lỗi khoá chính); bỏ dữ liệu lồng client gửi kèm
            // (vd "comments": [...] sẽ tạo bình luận đứng tên người khác)
            product.Id = Guid.NewGuid();
            product.Comments = new List<Comment>();
            product.OrderItems = new List<OrderItem>();
            product.CreatedAt = product.UpdatedAt = DateTime.UtcNow;


            _context.Products.Add(product);
            await _context.SaveChangesAsync();
            return StatusCode(201, product);
        }

        [Authorize(Roles = "admin")]
        [HttpPut("admin/products/{id:guid}")]
        public async Task<IActionResult> UpdateProduct(Guid id, [FromBody] Product input)
        {
            if (Validate(input) is string error)
                return BadRequest(new { message = error });

            var product = await _context.Products.FirstOrDefaultAsync(p => p.Id == id);
            if (product == null) return NotFound();

            // Khoá lạc quan: chỉ lưu nếu dòng trong DB vẫn đúng phiên bản (xmin) mà admin đã mở để sửa.
            // Nếu trong lúc đó có khách đặt hàng (tồn kho/đã bán đổi) thì UPDATE ... WHERE xmin = @cũ không khớp dòng nào
            _context.Entry(product).Property(p => p.Version).OriginalValue = input.Version;

            product.Name = input.Name;
            product.Category = input.Category;
            product.Price = input.Price;
            product.OldPrice = input.OldPrice;
            product.TotalSold = input.TotalSold;
            product.Views = input.Views;
            product.IsBestSeller = input.IsBestSeller;
            product.Stock = input.Stock;
            product.Img = input.Img;
            product.Specs = input.Specs;
            product.Desc = input.Desc;
            product.UpdatedAt = DateTime.UtcNow;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                var latest = await _context.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id);
                if (latest == null) return NotFound();
                return Conflict(new
                {
                    message = "Sản phẩm vừa được cập nhật ở nơi khác (có khách đặt hàng hoặc admin khác sửa). " +
                              "Số liệu mới đã được tải lại, vui lòng kiểm tra rồi lưu lại.",
                    current = latest,
                });
            }
            return Ok(product);
        }

        // Xóa sản phẩm: bình luận của sản phẩm bị xóa theo; các dòng trong đơn hàng cũ được GIỮ LẠI
        // (ProductId = null, tên / ảnh / giá đã lưu sẵn trong dòng đơn)
        [Authorize(Roles = "admin")]
        [HttpDelete("admin/products/{id:guid}")]
        public async Task<IActionResult> DeleteProduct(Guid id)
        {
            var product = await _context.Products.FirstOrDefaultAsync(p => p.Id == id);
            if (product == null) return NotFound();

            _context.Products.Remove(product);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Đã xóa" });
        }

        // Cùng điều kiện với các ràng buộc CHECK trong AppDbContext, nhưng trả lỗi 400 dễ hiểu thay vì lỗi DB
        private static string? Validate(Product p)
        {
            if (string.IsNullOrWhiteSpace(p.Name)) return "Tên sản phẩm không được để trống";
            if (string.IsNullOrWhiteSpace(p.Category)) return "Vui lòng chọn danh mục";
            // Specs là cột jsonb: chuỗi không phải JSON object -> Postgres báo lỗi 22P02 (500)
            if (string.IsNullOrWhiteSpace(p.Specs)) p.Specs = "{}";
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(p.Specs);
                if (doc.RootElement.ValueKind != System.Text.Json.JsonValueKind.Object)
                    return "Thông số (specs) phải là JSON dạng {\"size\": \"M,L\"}";
            }
            catch (System.Text.Json.JsonException)
            {
                return "Thông số (specs) phải là JSON dạng {\"size\": \"M,L\"}";
            }
            if (p.Price < 0) return "Giá bán không được âm";
            if (p.OldPrice != null && p.OldPrice <= p.Price) return "Giá cũ phải lớn hơn giá bán (hoặc để trống nếu không giảm giá)";
            if (p.Stock < 0) return "Tồn kho không được âm";
            if (p.TotalSold < 0 || p.Views < 0) return "Số đã bán / lượt xem không được âm";
            return null;
        }
    }
}
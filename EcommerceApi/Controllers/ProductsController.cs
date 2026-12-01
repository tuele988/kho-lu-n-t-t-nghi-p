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
            if (product.Stock < 0)
                return BadRequest(new { message = "Tồn kho không được âm" });

            if (product.Id == Guid.Empty)
            {
                product.Id = Guid.NewGuid();
            }

            _context.Products.Add(product);
            await _context.SaveChangesAsync();
            return StatusCode(201, product);
        }

        [Authorize(Roles = "admin")]
        [HttpPut("admin/products/{id:guid}")]
        public async Task<IActionResult> UpdateProduct(Guid id, [FromBody] Product input)
        {
            if (input.Stock < 0)
                return BadRequest(new { message = "Tồn kho không được âm" });

            var product = await _context.Products.FirstOrDefaultAsync(p => p.Id == id);
            if (product == null) return NotFound();

            // Khoá lạc quan: chỉ lưu nếu dòng trong DB vẫn đúng phiên bản (xmin) mà admin đã mở để sửa.
            // Nếu trong lúc đó có khách đặt hàng (tồn kho/đã bán đổi) thì UPDATE ... WHERE xmin = @cũ không khớp dòng nào
            _context.Entry(product).Property(p => p.Version).OriginalValue = input.Version;

            product.Name = input.Name;
            product.Category = input.Category;
            product.Price = input.Price;
            product.OldPrice = input.OldPrice;
            product.Sold = input.Sold;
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
    }
}
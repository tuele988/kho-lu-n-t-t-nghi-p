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
            var product = await _context.Products.FirstOrDefaultAsync(p => p.Id == id);
            if (product == null) return NotFound();

            product.Name = input.Name;
            product.Category = input.Category;
            product.Price = input.Price;
            product.OldPrice = input.OldPrice;
            product.Sold = input.Sold;
            product.TotalSold = input.TotalSold;
            product.Views = input.Views;
            product.IsBestSeller = input.IsBestSeller;
            product.Img = input.Img;
            product.Specs = input.Specs;
            product.Desc = input.Desc;
            product.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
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
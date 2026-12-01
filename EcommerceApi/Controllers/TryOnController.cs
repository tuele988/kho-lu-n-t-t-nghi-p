using EcommerceApi.Sizing;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;

namespace WebApi.Controllers
{
    // Phòng thử đồ ảo: gợi ý size theo chiều cao / cân nặng khách nhập (dùng chung SizeAdvisor với chatbot)
    [ApiController]
    [Route("api/tryon")]
    public class TryOnController : ControllerBase
    {
        private readonly AppDbContext _context;

        public TryOnController(AppDbContext context)
        {
            _context = context;
        }

        // GET /api/tryon/size-advice?productId=...&height=170&weight=65
        [HttpGet("size-advice")]
        public async Task<IActionResult> SizeAdvice([FromQuery] Guid productId, [FromQuery] int height, [FromQuery] int weight)
        {
            if (height < 120 || height > 220)
                return BadRequest(new { message = "Chiều cao phải từ 120 đến 220 cm" });
            if (weight < 30 || weight > 200)
                return BadRequest(new { message = "Cân nặng phải từ 30 đến 200 kg" });

            var product = await _context.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == productId);
            if (product == null)
                return NotFound(new { message = "Không tìm thấy sản phẩm" });

            var (material, sizes) = ProductSpecs.Read(product);
            var advice = SizeAdvisor.Advise(sizes, height, weight);
            return Ok(new
            {
                productId = product.Id,
                name = product.Name,
                category = product.Category,
                material,
                sizes,
                bmi = Math.Round(weight / Math.Pow(height / 100.0, 2), 1),
                recommendedSize = advice.RecommendedSize,
                message = advice.Message,
                fits = advice.Fits,
            });
        }
    }
}

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using WebApi.Data;
using WebApi.DTOs;
using WebApi.Models;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("api")]
    public class CommentsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public CommentsController(AppDbContext context)
        {
            _context = context;
        }


        // PHÍA KHÁCH HÀNG

        [HttpGet("products/{productId:guid}/comments")]
        public async Task<IActionResult> GetComments(Guid productId)
        {
            var comments = await _context.Comments
                .Where(c => c.ProductId == productId)
                .Include(c => c.User)
                .OrderByDescending(c => c.CreatedAt)
                .Select(c => new
                {
                    c.Id,
                    c.Content,
                    c.Rating,
                    c.CreatedAt,
                    c.ProductId,
                    User = new { name = c.User.Name }
                })
                .ToListAsync();

            return Ok(comments);
        }

        [Authorize]
        [HttpPost("comments")]
        public async Task<IActionResult> CreateComment([FromBody] CommentDto dto)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!Guid.TryParse(userIdStr, out var userId)) return Unauthorized();

            var content = dto.Content?.Trim() ?? string.Empty;
            if (content.Length == 0 || content.Length > 1000)
                return BadRequest(new { message = "Nội dung bình luận phải từ 1 đến 1000 ký tự" });
            if (dto.Rating < 1 || dto.Rating > 5)
                return BadRequest(new { message = "Số sao phải từ 1 đến 5" });
            if (!await _context.Products.AnyAsync(p => p.Id == dto.ProductId))
                return NotFound(new { message = "Không tìm thấy sản phẩm" });

            // Mỗi khách chỉ có 1 đánh giá cho mỗi sản phẩm (DB có unique index UserId + ProductId):
            // gửi lại thì sửa đánh giá cũ, không cộng thêm -> một người không kéo được điểm trung bình
            var comment = await _context.Comments.FirstOrDefaultAsync(c => c.UserId == userId && c.ProductId == dto.ProductId);
            var updated = comment != null;
            if (comment == null)
            {
                comment = new Comment { ProductId = dto.ProductId, UserId = userId };
                _context.Comments.Add(comment);
            }
            comment.Content = content;
            comment.Rating = dto.Rating;
            comment.CreatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var user = await _context.Users.FindAsync(userId);
            return StatusCode(updated ? 200 : 201, new
            {
                comment.Id,
                comment.Content,
                comment.Rating,
                comment.CreatedAt,
                comment.ProductId,
                Updated = updated,
                User = new { name = user?.Name }
            });
        }

        // =====================================================================
        // PHÍA ADMIN: QUẢN LÝ BÌNH LUẬN
        // =====================================================================
        [Authorize(Roles = "Admin,admin")]
        [HttpGet("comments")]
        public async Task<IActionResult> GetAllComments(
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 10,
            [FromQuery] int? rating = null,
            [FromQuery] Guid? productId = null,
            [FromQuery] string? search = null)
        {
            page = Math.Max(page, 1);
            pageSize = Math.Clamp(pageSize, 1, 100);

            // Left join: user hoặc sản phẩm bị xóa thì bình luận vẫn hiện
            var query =
                from c in _context.Comments
                join user in _context.Users on c.UserId equals user.Id into userGroup
                from user in userGroup.DefaultIfEmpty()
                join product in _context.Products on c.ProductId equals product.Id into productGroup
                from product in productGroup.DefaultIfEmpty()
                select new
                {
                    c.Id,
                    c.UserId,
                    UserName = user != null ? user.Name : null,
                    c.ProductId,
                    ProductName = product != null ? product.Name : null,
                    c.Content,
                    c.Rating,
                    c.CreatedAt
                };

            if (rating.HasValue)
                query = query.Where(x => x.Rating == rating.Value);

            if (productId.HasValue)
                query = query.Where(x => x.ProductId == productId.Value);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var pattern = $"%{search.Trim()}%";
                query = query.Where(x =>
                    EF.Functions.ILike(x.Content, pattern) ||
                    EF.Functions.ILike(x.UserName, pattern) ||
                    EF.Functions.ILike(x.ProductName, pattern));
            }

            var total = await query.CountAsync();
            var items = await query
                .OrderByDescending(x => x.CreatedAt)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            var stats = await BuildStatsAsync();

            return Ok(new { items, total, stats, page, pageSize });
        }

        // Thống kê (tổng số, điểm trung bình, số lượng theo sao) được gộp vào
        // response của GetAllComments, không cần endpoint riêng.
        private async Task<object> BuildStatsAsync()
        {
            var total = await _context.Comments.CountAsync();
            var average = total == 0
                ? 0
                : Math.Round(await _context.Comments.AverageAsync(c => (double)c.Rating), 1);

            var counts = await _context.Comments
                .GroupBy(c => c.Rating)
                .Select(g => new { rating = g.Key, count = g.Count() })
                .ToListAsync();

            // Luôn trả đủ 5 mức sao, kể cả khi bằng 0
            var byRating = Enumerable.Range(1, 5)
                .Select(star => new
                {
                    rating = star,
                    count = counts.FirstOrDefault(x => x.rating == star)?.count ?? 0
                })
                .OrderByDescending(x => x.rating)
                .ToList();

            return new { total, average, byRating };
        }

        // GET /api/comments/{id}
        [Authorize(Roles = "Admin,admin")]
        [HttpGet("comments/{id:guid}")]
        public async Task<IActionResult> GetComment(Guid id)
        {
            var comment = await (
                from c in _context.Comments
                where c.Id == id
                join user in _context.Users on c.UserId equals user.Id into userGroup
                from user in userGroup.DefaultIfEmpty()
                join product in _context.Products on c.ProductId equals product.Id into productGroup
                from product in productGroup.DefaultIfEmpty()
                select new
                {
                    c.Id,
                    c.UserId,
                    UserName = user != null ? user.Name : null,
                    c.ProductId,
                    ProductName = product != null ? product.Name : null,
                    c.Content,
                    c.Rating,
                    c.CreatedAt
                }
            ).FirstOrDefaultAsync();

            if (comment == null) return NotFound();
            return Ok(comment);
        }

        // DELETE /api/comments/{id}
        [Authorize(Roles = "Admin,admin")]
        [HttpDelete("comments/{id:guid}")]
        public async Task<IActionResult> DeleteComment(Guid id)
        {
            var comment = await _context.Comments.FindAsync(id);
            if (comment == null) return NotFound();

            _context.Comments.Remove(comment);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Đã xoá bình luận thành công", deletedComment = comment });
        }
    }
}
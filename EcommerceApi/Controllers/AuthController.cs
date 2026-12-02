using System.IdentityModel.Tokens.Jwt;
using System.Net.Mail;
using System.Security.Claims;
using System.Text;
using BCrypt.Net;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using WebApi.Data;
using WebApi.DTOs;
using WebApi.Models;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("api/auth")]
    public class AuthController : ControllerBase
    {
        private const int MinPasswordLength = 6;
        private static readonly TimeSpan TokenLifetime = TimeSpan.FromDays(7);

        private readonly AppDbContext _context;
        private readonly IConfiguration _config;

        public AuthController(AppDbContext context, IConfiguration config)
        {
            _context = context;
            _config = config;
        }

        // Email không phân biệt hoa thường: "User@Gmail.com" và "user@gmail.com" là một tài khoản
        private static string NormalizeEmail(string? email) => (email ?? string.Empty).Trim().ToLowerInvariant();

        private static bool IsValidEmail(string email) =>
            MailAddress.TryCreate(email, out var address) && address.Address == email;

        [HttpPost("register")]
        public async Task<IActionResult> Register(RegisterDto dto)
        {
            var email = NormalizeEmail(dto.Email);
            var name = dto.Name?.Trim() ?? string.Empty;
            if (name.Length == 0)
                return BadRequest(new { message = "Vui lòng nhập họ tên" });
            if (!IsValidEmail(email))
                return BadRequest(new { message = "Email không hợp lệ" });
            if ((dto.Password ?? string.Empty).Length < MinPasswordLength)
                return BadRequest(new { message = $"Mật khẩu phải có ít nhất {MinPasswordLength} ký tự" });

            if (await _context.Users.AnyAsync(u => u.Email.ToLower() == email))
                return BadRequest(new { message = "Email đã tồn tại" });

            var user = new User
            {
                Email = email,
                Password = BCrypt.Net.BCrypt.HashPassword(dto.Password),
                Name = name,
                Phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim(),
                Role = "user", // đăng ký từ web luôn là khách hàng, không tự đặt quyền admin được
            };

            _context.Users.Add(user);
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex) when (ex.InnerException is Npgsql.PostgresException { SqlState: Npgsql.PostgresErrorCodes.UniqueViolation })
            {
                // Hai request cùng email (bấm đúp nút Đăng ký) cùng qua bước kiểm tra ở trên -> unique index chặn request sau
                return BadRequest(new { message = "Email đã tồn tại" });
            }

            return StatusCode(201, new { message = "Đăng ký thành công" });
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDto dto)
        {
            var email = NormalizeEmail(dto.Email);
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
            if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password ?? string.Empty, user.Password))
                return Unauthorized(new { message = "Sai email hoặc mật khẩu" });

            var expires = DateTime.UtcNow.Add(TokenLifetime);
            var tokenHandler = new JwtSecurityTokenHandler();
            var tokenDescriptor = new SecurityTokenDescriptor
            {
                Subject = new ClaimsIdentity(new[]
                {
                    new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                    new Claim(ClaimTypes.Name, user.Name), // tên hiển thị trong khung chat
                    new Claim(ClaimTypes.Email, user.Email),
                    new Claim(ClaimTypes.Role, user.Role)
                }),
                Expires = expires,
                SigningCredentials = new SigningCredentials(
                    new SymmetricSecurityKey(Encoding.UTF8.GetBytes(JwtSecret(_config))), SecurityAlgorithms.HmacSha256Signature)
            };

            var token = tokenHandler.CreateToken(tokenDescriptor);
            return Ok(new
            {
                token = tokenHandler.WriteToken(token),
                expiresAt = expires,
                user = new { id = user.Id, name = user.Name, email = user.Email, role = user.Role }
            });
        }

        // Dùng chung với Program.cs để ký và kiểm tra token bằng cùng một khoá
        public static string JwtSecret(IConfiguration config) =>
            config["Jwt:Secret"] is { Length: >= 32 } secret
                ? secret
                : throw new InvalidOperationException("Thiếu cấu hình Jwt:Secret (tối thiểu 32 ký tự) trong appsettings.json");
    }
}

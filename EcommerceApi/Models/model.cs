using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace WebApi.Models
{
    public class User
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        [Required]
        public string Email { get; set; } = string.Empty;

        [Required]
        public string Password { get; set; } = string.Empty;

        [Required]
        public string Name { get; set; } = string.Empty;

        public string? Phone { get; set; }
        public string? Address { get; set; }
        public string Role { get; set; } = "user";
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public ICollection<Order> Orders { get; set; } = new List<Order>();
        public ICollection<Comment> Comments { get; set; } = new List<Comment>();
    }

    public class Product
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        [Required]
        public string Name { get; set; } = string.Empty;

        [Required]
        public string Category { get; set; } = string.Empty;

        public int Price { get; set; }
        public int? OldPrice { get; set; }
        public int Sold { get; set; } = 0;
        public int TotalSold { get; set; } = 0;
        public int Views { get; set; } = 0;
        public bool IsBestSeller { get; set; } = false;

        // Số lượng còn trong kho. Đặt hàng trừ kho, huỷ đơn cộng lại; DB có ràng buộc Stock >= 0
        public int Stock { get; set; } = 0;

        // Phiên bản dòng = cột hệ thống xmin của PostgreSQL (tự đổi mỗi lần dòng bị UPDATE).
        // Admin lưu sản phẩm với Version cũ (đã có người mua trong lúc đang sửa) -> 409, không ghi đè số liệu mới
        [Timestamp]
        public uint Version { get; set; }

        [Required]
        public string Img { get; set; } = string.Empty;

        [Column(TypeName = "jsonb")]
        public string Specs { get; set; } = "{}";

        [Required]
        public string Desc { get; set; } = string.Empty;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        public ICollection<Comment> Comments { get; set; } = new List<Comment>();
        public ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();
    }

    public class Order
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        public Guid UserId { get; set; }
        public User User { get; set; } = null!;

        public int TotalAmount { get; set; }
        public string Status { get; set; } = "pending";

        [Required]
        public string Address { get; set; } = string.Empty;

        [Required]
        public string Phone { get; set; } = string.Empty;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public ICollection<OrderItem> Items { get; set; } = new List<OrderItem>();
    }

    public class OrderItem
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        public Guid OrderId { get; set; }
        public Order Order { get; set; } = null!;

        public Guid ProductId { get; set; }
        public Product Product { get; set; } = null!;

        public int Quantity { get; set; }
        public int Price { get; set; }
        public string? Size { get; set; }
        public string? Color { get; set; }
    }

    public class Comment
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        public Guid UserId { get; set; }
        public User User { get; set; } = null!;

        public Guid ProductId { get; set; }
        public Product Product { get; set; } = null!;

        [Required]
        public string Content { get; set; } = string.Empty;

        public int Rating { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
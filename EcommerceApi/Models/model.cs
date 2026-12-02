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

        // Tiền VND (số nguyên). OldPrice = giá gốc trước giảm, phải lớn hơn Price hoặc để trống
        public int Price { get; set; }
        public int? OldPrice { get; set; }

        // Tổng số đã bán: đặt hàng tự cộng, hủy đơn tự trừ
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

        // Tổng tiền = tổng (Price * Quantity) của các dòng, server tự tính khi đặt hàng
        public int TotalAmount { get; set; }

        // Một trong OrderStatus.All (PENDING / SHIPPING / DELIVERED / CANCELLED), DB có ràng buộc CHECK
        public string Status { get; set; } = OrderStatus.Pending;

        // Thông tin giao hàng: người nhận có thể khác chủ tài khoản (mua tặng, giao hộ)
        [Required]
        public string ReceiverName { get; set; } = string.Empty;

        [Required]
        public string Address { get; set; } = string.Empty;

        [Required]
        public string Phone { get; set; } = string.Empty;

        public string? Note { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public ICollection<OrderItem> Items { get; set; } = new List<OrderItem>();
    }

    public class OrderItem
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        public Guid OrderId { get; set; }
        public Order Order { get; set; } = null!;

        // Sản phẩm bị xóa thì ProductId = null nhưng dòng đơn vẫn còn (lịch sử mua hàng không bị mất)
        public Guid? ProductId { get; set; }
        public Product? Product { get; set; }

        // Ảnh chụp thông tin lúc mua: đổi tên / ảnh / giá sản phẩm sau này không làm sai đơn cũ
        [Required]
        public string ProductName { get; set; } = string.Empty;
        public string? ProductImg { get; set; }

        public int Quantity { get; set; }
        public int Price { get; set; } // đơn giá tại thời điểm mua
        public string? Size { get; set; }
        public string? Color { get; set; }
    }

    // Một tin nhắn trong khung chat (khách / admin / bot). Lưu DB để khởi động lại server không mất lịch sử,
    // và để admin gán lại nhãn ý định cho câu bot hiểu sai -> dùng làm dữ liệu train thêm cho ML.NET
    public class ChatMessage
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        // Mã cuộc trò chuyện = Id khách đã đăng nhập, hoặc "guest_..." do trình duyệt khách vãng lai tự sinh
        [Required]
        public string ConversationId { get; set; } = string.Empty;

        [Required]
        public string Sender { get; set; } = string.Empty;

        [Required]
        public string Message { get; set; } = string.Empty;

        public DateTime SentAt { get; set; } = DateTime.UtcNow;
        public bool IsFromAdmin { get; set; }
        public bool IsFromBot { get; set; }

        // Tin của khách: ý định bot đoán cho câu này + độ tin cậy; tin của bot: ý định bot đã dùng để trả lời
        public string? Intent { get; set; }
        public double? Confidence { get; set; }
        public bool HandOff { get; set; } // bot không chắc / khách cần người thật -> chuyển admin

        // Thẻ sản phẩm / đơn hàng kèm câu trả lời của bot (để tải lại lịch sử hiện đúng như lúc chat)
        [Column(TypeName = "jsonb")]
        public string? Cards { get; set; }

        // Admin gán nhãn ý định ĐÚNG cho câu của khách (null = chưa gán). Dùng khi train lại mô hình
        public string? LabeledIntent { get; set; }
        public DateTime? LabeledAt { get; set; }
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
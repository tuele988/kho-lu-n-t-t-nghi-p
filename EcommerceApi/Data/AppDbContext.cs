using Microsoft.EntityFrameworkCore;
using WebApi.Models;

namespace WebApi.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public DbSet<User> Users => Set<User>();
        public DbSet<Product> Products => Set<Product>();
        public DbSet<Order> Orders => Set<Order>();
        public DbSet<OrderItem> OrderItems => Set<OrderItem>();
        public DbSet<Comment> Comments => Set<Comment>();
        public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();

        // Ràng buộc CHECK là chốt chặn cuối ở tầng DB: dữ liệu sai bị từ chối kể cả khi code / API có lỗi.
        // Controller vẫn kiểm tra trước để trả lỗi 400 dễ hiểu thay vì lỗi DB.
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<User>(e =>
            {
                e.HasIndex(u => u.Email).IsUnique();
                e.ToTable(t => t.HasCheckConstraint("CK_Users_Role", "\"Role\" IN ('user', 'admin')"));
            });

            modelBuilder.Entity<Product>(e =>
            {
                e.HasIndex(p => p.Category); // lọc theo danh mục (shop, chatbot)
                e.ToTable(t =>
                {
                    t.HasCheckConstraint("CK_Products_Stock_NonNegative", "\"Stock\" >= 0");
                    t.HasCheckConstraint("CK_Products_Price_NonNegative", "\"Price\" >= 0");
                    t.HasCheckConstraint("CK_Products_OldPrice_GreaterThanPrice", "\"OldPrice\" IS NULL OR \"OldPrice\" > \"Price\"");
                    t.HasCheckConstraint("CK_Products_Counters_NonNegative", "\"TotalSold\" >= 0 AND \"Views\" >= 0");
                });
            });

            modelBuilder.Entity<Order>(e =>
            {
                // Không cho xóa tài khoản còn đơn hàng (trước đây xóa user là mất luôn lịch sử đơn)
                e.HasOne(o => o.User).WithMany(u => u.Orders)
                    .HasForeignKey(o => o.UserId)
                    .OnDelete(DeleteBehavior.Restrict);
                e.HasIndex(o => o.CreatedAt); // danh sách đơn sắp theo ngày đặt
                e.ToTable(t =>
                {
                    t.HasCheckConstraint("CK_Orders_Status", "\"Status\" IN ('PENDING', 'SHIPPING', 'DELIVERED', 'CANCELLED')");
                    t.HasCheckConstraint("CK_Orders_TotalAmount_NonNegative", "\"TotalAmount\" >= 0");
                });
            });

            modelBuilder.Entity<OrderItem>(e =>
            {
                // Xóa đơn -> xóa các dòng của đơn đó
                e.HasOne(i => i.Order).WithMany(o => o.Items)
                    .HasForeignKey(i => i.OrderId)
                    .OnDelete(DeleteBehavior.Cascade);
                // Xóa sản phẩm -> dòng đơn cũ GIỮ LẠI (ProductId = null, tên/ảnh/giá đã lưu sẵn trong dòng)
                e.HasOne(i => i.Product).WithMany(p => p.OrderItems)
                    .HasForeignKey(i => i.ProductId)
                    .OnDelete(DeleteBehavior.SetNull);
                e.ToTable(t =>
                {
                    t.HasCheckConstraint("CK_OrderItems_Quantity_Positive", "\"Quantity\" > 0");
                    t.HasCheckConstraint("CK_OrderItems_Price_NonNegative", "\"Price\" >= 0");
                });
            });

            modelBuilder.Entity<ChatMessage>(e =>
            {
                e.HasIndex(m => new { m.ConversationId, m.SentAt }); // lịch sử của một khách
                e.HasIndex(m => m.SentAt);                            // admin xem toàn bộ theo thời gian
                e.ToTable(t => t.HasCheckConstraint("CK_ChatMessages_Confidence", "\"Confidence\" IS NULL OR (\"Confidence\" >= 0 AND \"Confidence\" <= 1)"));
            });

            modelBuilder.Entity<Comment>(e =>
            {
                e.HasIndex(c => new { c.UserId, c.ProductId }).IsUnique(); // mỗi khách 1 đánh giá / sản phẩm
                e.ToTable(t => t.HasCheckConstraint("CK_Comments_Rating", "\"Rating\" BETWEEN 1 AND 5"));
            });
        }
    }
}

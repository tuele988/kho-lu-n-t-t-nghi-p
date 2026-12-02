using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace EcommerceApi.SignalR
{
    // Kênh thông báo realtime cho trang quản trị (đơn hàng mới, hàng sắp hết...).
    // Tách khỏi ChatHub: admin nhận thông báo ở mọi trang, kể cả khi không mở khung chat.
    // Chỉ token có role admin mới kết nối được (JWT gửi qua ?access_token=, xem Program.cs).
    [Authorize(Roles = "admin")]
    public class AdminHub : Hub
    {
        public const string Group = "AdminNotifications";

        public override async Task OnConnectedAsync()
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, Group);
            await base.OnConnectedAsync();
        }
    }

    // Nội dung thông báo "có đơn hàng mới" gửi tới trình duyệt admin
    public record NewOrderNotification(
        Guid OrderId,
        string Code,
        string ReceiverName,
        string? UserName,
        int TotalAmount,
        int ItemCount,
        string FirstItemName,
        string? FirstItemImg,
        DateTime CreatedAt,
        IReadOnlyList<LowStockAlert> LowStock);

    // Khách tự hủy đơn (hàng đã được trả về kho)
    public record OrderCancelledNotification(Guid OrderId, string Code, string ReceiverName, int TotalAmount, DateTime CancelledAt);

    // Sản phẩm trong đơn vừa rơi xuống mức sắp hết / hết hàng sau khi trừ kho
    public record LowStockAlert(Guid ProductId, string Name, int Stock);
}

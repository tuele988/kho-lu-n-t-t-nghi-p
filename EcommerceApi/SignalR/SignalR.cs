using Microsoft.AspNetCore.SignalR;

namespace EcommerceApi.SignalR
{
    public class ChatHub : Hub
    {
        // Client gọi hàm này khi vừa kết nối SignalR để phân loại Room
        public async Task JoinChat(string userId, string role)
        {
            if (role == "Admin")
            {
                // Admin gia nhập nhóm hỗ trợ chung
                await Groups.AddToGroupAsync(Context.ConnectionId, "Admins");
            }
            else
            {
                // User gia nhập nhóm riêng của chính họ (tên nhóm chính là userId)
                await Groups.AddToGroupAsync(Context.ConnectionId, $"User_{userId}");
            }
        }

        // 1. Khách hàng gửi tin nhắn cho Admin
        public async Task SendUserMessage(string userId, string userName, string message)
        {
            var data = new
            {
                userId = userId,
                sender = userName,
                message = message,
                timestamp = DateTime.Now.ToString("HH:mm"),
                isFromAdmin = false
            };

            // Gửi tin nhắn tới toàn bộ đội ngũ Admin
            await Clients.Group("Admins").SendAsync("ReceiveMessage", data);

            // Gửi lại chính User để đồng bộ hiển thị màn hình User
            await Clients.Group($"User_{userId}").SendAsync("ReceiveMessage", data);
        }

        // 2. Admin trả lời một Khách hàng cụ thể
        public async Task SendAdminMessage(string targetUserId, string adminName, string message)
        {
            var data = new
            {
                userId = targetUserId,
                sender = adminName,
                message = message,
                timestamp = DateTime.Now.ToString("HH:mm"),
                isFromAdmin = true
            };

            // Gửi trực tiếp vào nhóm riêng của Khách hàng đó
            await Clients.Group($"User_{targetUserId}").SendAsync("ReceiveMessage", data);

            // Gửi tới các Admin khác để cùng theo dõi tiến trình CSKH
            await Clients.Group("Admins").SendAsync("ReceiveMessage", data);
        }
    }
}
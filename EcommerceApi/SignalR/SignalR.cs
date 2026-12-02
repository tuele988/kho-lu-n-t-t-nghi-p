using System.Collections.Concurrent;
using System.Security.Claims;
using EcommerceApi.Chatbot;
using Microsoft.AspNetCore.SignalR;

namespace EcommerceApi.SignalR
{
    public class ChatHub : Hub
    {
        private const int MaxMessageLength = 1000;
        private const int MaxNameLength = 50;

        // Admin vừa trả lời khách trong khoảng này thì bot im lặng, tránh chen ngang cuộc trò chuyện với người thật
        private static readonly TimeSpan BotPauseAfterAdmin = TimeSpan.FromMinutes(10);
        private static readonly ConcurrentDictionary<string, DateTime> LastAdminReply = new();

        private readonly ChatbotService _bot;
        private readonly ChatHistoryStore _history;
        private readonly ILogger<ChatHub> _logger;

        public ChatHub(ChatbotService bot, ChatHistoryStore history, ILogger<ChatHub> logger)
        {
            _bot = bot;
            _history = history;
            _logger = logger;
        }

        // Quyền admin lấy từ JWT gửi kèm khi kết nối, không tin giá trị role do client tự khai
        private bool IsAdmin => Context.User?.IsInRole("admin") == true || Context.User?.IsInRole("Admin") == true;

        // Khách đã đăng nhập: lấy id từ JWT (bỏ qua id client gửi lên, tránh giả danh người khác).
        // Khách vãng lai: chỉ chấp nhận mã "guest_..." do trình duyệt tự sinh.
        private string ResolveUserId(string? clientUserId)
        {
            var claimId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!string.IsNullOrEmpty(claimId)) return claimId;
            if (clientUserId != null && clientUserId.StartsWith("guest_", StringComparison.Ordinal) && clientUserId.Length <= 64)
                return clientUserId;
            throw new HubException("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
        }

        private string ResolveName(string? clientName, string fallback)
        {
            var name = Context.User?.FindFirstValue(ClaimTypes.Name) ?? clientName?.Trim();
            if (string.IsNullOrEmpty(name)) return fallback;
            return name.Length > MaxNameLength ? name[..MaxNameLength] : name;
        }

        private static string CleanMessage(string? message)
        {
            var text = message?.Trim() ?? string.Empty;
            if (text.Length == 0) throw new HubException("Tin nhắn trống.");
            if (text.Length > MaxMessageLength) throw new HubException($"Tin nhắn tối đa {MaxMessageLength} ký tự.");
            return text;
        }

        // Client gọi hàm này khi vừa kết nối: vào đúng phòng và nhận lại lịch sử chat
        public async Task<IReadOnlyList<ChatMessageDto>> JoinChat(string userId, string role)
        {
            if (role == "Admin")
            {
                if (!IsAdmin) throw new HubException("Bạn không có quyền vào kênh hỗ trợ của admin, vui lòng đăng nhập lại.");
                // Admin gia nhập nhóm hỗ trợ chung, nhận lịch sử của mọi khách
                await Groups.AddToGroupAsync(Context.ConnectionId, "Admins");
                return await _history.GetAllAsync();
            }

            // User gia nhập nhóm riêng của chính họ
            var uid = ResolveUserId(userId);
            await Groups.AddToGroupAsync(Context.ConnectionId, $"User_{uid}");
            return await _history.GetAsync(uid);
        }

        // 1. Khách hàng gửi tin nhắn cho Admin
        public async Task SendUserMessage(string userId, string userName, string message)
        {
            var uid = ResolveUserId(userId);
            var text = CleanMessage(message);
            var messageId = await Broadcast(new ChatMessageDto(uid, ResolveName(userName, "Khách hàng"), text, DateTime.UtcNow, IsFromAdmin: false));

            // Bot AI trả lời tự động (trừ khi admin đang trực tiếp chat với khách này)
            if (LastAdminReply.TryGetValue(uid, out var lastReply) && DateTime.UtcNow - lastReply < BotPauseAfterAdmin)
                return;
            await SendBotReply(uid, text, messageId);
        }

        // 2. Admin trả lời một Khách hàng cụ thể
        public async Task SendAdminMessage(string targetUserId, string adminName, string message)
        {
            if (!IsAdmin) throw new HubException("Bạn không có quyền trả lời khách hàng.");
            if (string.IsNullOrWhiteSpace(targetUserId)) throw new HubException("Chưa chọn khách hàng.");
            var text = CleanMessage(message);

            LastAdminReply[targetUserId] = DateTime.UtcNow;
            await Broadcast(new ChatMessageDto(targetUserId, ResolveName(adminName, "Admin CSKH"), text, DateTime.UtcNow, IsFromAdmin: true));
        }

        // 3. Bot phân loại ý định câu hỏi (ML.NET) rồi trả lời; không chắc chắn thì báo chuyển cho Admin
        private async Task SendBotReply(string userId, string message, Guid userMessageId)
        {
            BotReply reply;
            try
            {
                reply = await _bot.ReplyAsync(userId, message);
            }
            catch (Exception ex)
            {
                // Bot lỗi thì bỏ qua, Admin vẫn nhận được tin nhắn và trả lời như bình thường
                _logger.LogError(ex, "Chatbot lỗi khi trả lời user {UserId}", userId);
                return;
            }

            // Ghi ý định bot đoán vào chính câu của khách -> trang "Huấn luyện chatbot" lọc ra câu bot không chắc để admin gán nhãn
            await _history.SetPredictionAsync(userMessageId, reply.Intent, reply.Confidence, reply.HandOff);

            await Broadcast(new ChatMessageDto(
                userId, "Trợ lý AI", reply.Message, DateTime.UtcNow,
                IsFromAdmin: true, // tính là phía shop trả lời
                IsFromBot: true,
                Intent: reply.Intent,
                Confidence: Math.Round(reply.Confidence, 2),
                HandOff: reply.HandOff,
                Products: reply.Products,
                Orders: reply.Orders));
        }

        // Lưu lịch sử (bảng ChatMessages) rồi gửi cho khách (nhóm riêng) và toàn bộ Admin; trả về Id tin đã lưu
        private async Task<Guid> Broadcast(ChatMessageDto message)
        {
            var id = await _history.AddAsync(message);
            await Clients.Group($"User_{message.UserId}").SendAsync("ReceiveMessage", message);
            await Clients.Group("Admins").SendAsync("ReceiveMessage", message);
            return id;
        }
    }
}

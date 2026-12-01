using System.Collections.Concurrent;
using EcommerceApi.Chatbot;

namespace EcommerceApi.SignalR
{
    // Một tin nhắn trong khung chat (SignalR gửi xuống client dạng camelCase: userId, sender, message, ...).
    // Tin của bot có thể kèm thẻ sản phẩm (Products) hoặc thẻ đơn hàng (Orders).
    public record ChatMessageDto(
        string UserId,
        string Sender,
        string Message,
        DateTime SentAt,
        bool IsFromAdmin,
        bool IsFromBot = false,
        string? Intent = null,
        double? Confidence = null,
        bool HandOff = false,
        IReadOnlyList<ProductCard>? Products = null,
        IReadOnlyList<OrderCard>? Orders = null)
    {
        public string Timestamp => SentAt.ToLocalTime().ToString("HH:mm");
    }

    // Lưu lịch sử chat trong RAM (Singleton): khách / admin tải lại trang vẫn thấy tin nhắn cũ.
    // Khởi động lại server thì mất – muốn lưu lâu dài cần chuyển sang bảng trong database (thêm migration).
    public class ChatHistoryStore
    {
        private const int MaxMessagesPerUser = 200;
        private readonly ConcurrentDictionary<string, List<ChatMessageDto>> _byUser = new();

        public void Add(ChatMessageDto message)
        {
            var list = _byUser.GetOrAdd(message.UserId, _ => new List<ChatMessageDto>());
            lock (list)
            {
                list.Add(message);
                if (list.Count > MaxMessagesPerUser) list.RemoveAt(0);
            }
        }

        public IReadOnlyList<ChatMessageDto> Get(string userId)
        {
            if (!_byUser.TryGetValue(userId, out var list)) return Array.Empty<ChatMessageDto>();
            lock (list) return list.ToList();
        }

        // Toàn bộ cuộc trò chuyện (cho admin), sắp theo thời gian
        public IReadOnlyList<ChatMessageDto> GetAll()
        {
            return _byUser.Values
                .SelectMany(list => { lock (list) return list.ToList(); })
                .OrderBy(m => m.SentAt)
                .ToList();
        }
    }
}

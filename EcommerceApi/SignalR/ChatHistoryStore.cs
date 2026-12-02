using System.Text.Json;
using EcommerceApi.Chatbot;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;
using WebApi.Models;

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

    // Câu khách hỏi đã được admin gán nhãn ý định đúng -> dữ liệu train thêm
    public record LabeledSample(string Text, string Label);

    // Lịch sử chat lưu trong bảng ChatMessages (trước đây chỉ trong RAM, khởi động lại server là mất).
    // Đăng ký Singleton (ChatHub dùng), mỗi thao tác mở một DbContext riêng.
    public class ChatHistoryStore
    {
        private const int MaxMessagesPerUser = 200;   // khách mở lại khung chat: tải 200 tin gần nhất
        private const int MaxMessagesForAdmin = 1000; // admin: 1000 tin gần nhất của mọi khách
        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

        private readonly IServiceScopeFactory _scopes;

        public ChatHistoryStore(IServiceScopeFactory scopes)
        {
            _scopes = scopes;
        }

        private record CardsJson(IReadOnlyList<ProductCard>? Products, IReadOnlyList<OrderCard>? Orders);

        // Lưu tin nhắn, trả về Id để gắn dự đoán của bot vào câu của khách sau đó
        public async Task<Guid> AddAsync(ChatMessageDto m)
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var hasCards = (m.Products?.Count ?? 0) + (m.Orders?.Count ?? 0) > 0;
            var entity = new ChatMessage
            {
                ConversationId = m.UserId,
                Sender = m.Sender,
                Message = m.Message,
                SentAt = m.SentAt,
                IsFromAdmin = m.IsFromAdmin,
                IsFromBot = m.IsFromBot,
                Intent = m.Intent,
                Confidence = m.Confidence,
                HandOff = m.HandOff,
                Cards = hasCards ? JsonSerializer.Serialize(new CardsJson(m.Products, m.Orders), JsonOptions) : null,
            };
            db.ChatMessages.Add(entity);
            await db.SaveChangesAsync();
            return entity.Id;
        }

        // Ghi lại ý định bot đoán cho câu của khách (để admin xem câu nào bot hiểu sai)
        public async Task SetPredictionAsync(Guid messageId, string intent, double confidence, bool handOff)
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var conf = Math.Clamp(confidence, 0, 1);
            await db.ChatMessages.Where(m => m.Id == messageId)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(m => m.Intent, intent)
                    .SetProperty(m => m.Confidence, conf)
                    .SetProperty(m => m.HandOff, handOff));
        }

        public async Task<IReadOnlyList<ChatMessageDto>> GetAsync(string userId)
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var rows = await db.ChatMessages.AsNoTracking()
                .Where(m => m.ConversationId == userId)
                .OrderByDescending(m => m.SentAt).Take(MaxMessagesPerUser)
                .ToListAsync();
            return rows.OrderBy(m => m.SentAt).Select(ToDto).ToList();
        }

        // Toàn bộ cuộc trò chuyện (cho admin), sắp theo thời gian
        public async Task<IReadOnlyList<ChatMessageDto>> GetAllAsync()
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var rows = await db.ChatMessages.AsNoTracking()
                .OrderByDescending(m => m.SentAt).Take(MaxMessagesForAdmin)
                .ToListAsync();
            return rows.OrderBy(m => m.SentAt).Select(ToDto).ToList();
        }

        // Các câu khách hỏi đã được admin gán nhãn (dùng khi train lại mô hình)
        public static Task<List<LabeledSample>> GetLabeledSamplesAsync(AppDbContext db) =>
            db.ChatMessages.AsNoTracking()
                .Where(m => !m.IsFromAdmin && !m.IsFromBot && m.LabeledIntent != null)
                .OrderBy(m => m.LabeledAt)
                .Select(m => new LabeledSample(m.Message, m.LabeledIntent!))
                .ToListAsync();

        private static ChatMessageDto ToDto(ChatMessage m)
        {
            CardsJson? cards = null;
            if (m.Cards != null)
            {
                try { cards = JsonSerializer.Deserialize<CardsJson>(m.Cards, JsonOptions); }
                catch (JsonException) { /* thẻ hỏng thì chỉ hiện chữ */ }
            }
            return new ChatMessageDto(m.ConversationId, m.Sender, m.Message, m.SentAt, m.IsFromAdmin, m.IsFromBot,
                m.Intent, m.Confidence, m.HandOff, cards?.Products, cards?.Orders);
        }
    }
}

using EcommerceApi.Chatbot;
using EcommerceApi.SignalR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Data;

namespace WebApi.Controllers
{
    public record PredictIntentDto(string Text);
    public record LabelMessageDto(string? Intent); // null = bỏ nhãn

    [ApiController]
    [Route("api/chatbot")]
    public class ChatbotController : ControllerBase
    {
        // Câu của khách có độ tin cậy dưới ngưỡng này (hoặc bot đã chuyển cho người thật) -> đưa vào danh sách "cần xem"
        private const double ReviewThreshold = 0.7;

        private readonly IntentClassifier _classifier;
        private readonly AppDbContext _context;

        public ChatbotController(IntentClassifier classifier, AppDbContext context)
        {
            _classifier = classifier;
            _context = context;
        }

        // Thử nhanh mô hình: POST /api/chatbot/predict { "text": "áo hoodie giá bn" }
        [HttpPost("predict")]
        public IActionResult Predict(PredictIntentDto dto)
        {
            var result = _classifier.Predict(dto.Text);
            return Ok(new
            {
                text = dto.Text,
                normalized = TextNormalizer.Normalize(dto.Text),
                intent = result.Intent,
                confidence = Math.Round(result.Confidence, 4)
            });
        }

        // Train lại trên intents.tsv + các câu chat thật admin đã gán nhãn.
        // Trả về chỉ số trước / sau để thấy mô hình có tốt lên không (độ chính xác, Macro-F1, tập kiểm tra độc lập)
        [Authorize(Roles = "Admin,admin")]
        [HttpPost("train")]
        public async Task<IActionResult> Train()
        {
            var before = _classifier.LastReport;
            var feedback = (await ChatHistoryStore.GetLabeledSamplesAsync(_context))
                .Select(s => (s.Text, s.Label)).ToList();
            // Train mất vài giây (5-fold CV) -> chạy ở thread pool, không chặn luồng xử lý request
            var after = await Task.Run(() => _classifier.Train(feedback: feedback));
            return Ok(new { before, after, feedbackSamples = feedback.Count });
        }

        [Authorize(Roles = "Admin,admin")]
        [HttpGet("report")]
        public IActionResult Report()
        {
            return _classifier.LastReport == null ? NotFound() : Ok(_classifier.LastReport);
        }

        // So sánh 4 thuật toán + thử bỏ từng bước tiền xử lý trên cùng dữ liệu (chạy khoảng 1 phút).
        // Không đổi model bot đang dùng; kết quả lưu thêm ở Chatbot/intent_model.benchmark.json
        [Authorize(Roles = "Admin,admin")]
        [HttpPost("benchmark")]
        public IActionResult Benchmark()
        {
            return Ok(_classifier.Benchmark());
        }

        // ===== Học từ chat thật: admin xem câu bot hiểu sai và gán lại nhãn =====

        // GET api/chatbot/training/messages?status=review|labeled|all&search=&page=1&pageSize=20
        // review  = chưa gán nhãn và (bot chuyển cho người thật, hoặc độ tin cậy < 0.7, hoặc bot chưa đoán)
        [Authorize(Roles = "Admin,admin")]
        [HttpGet("training/messages")]
        public async Task<IActionResult> TrainingMessages(string status = "review", string? search = null, int page = 1, int pageSize = 20)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);

            var customer = _context.ChatMessages.AsNoTracking().Where(m => !m.IsFromAdmin && !m.IsFromBot);
            var review = customer.Where(m => m.LabeledIntent == null && (m.HandOff || m.Confidence == null || m.Confidence < ReviewThreshold));
            var labeled = customer.Where(m => m.LabeledIntent != null);

            var query = status switch
            {
                "labeled" => labeled,
                "all" => customer,
                _ => review,
            };
            if (!string.IsNullOrWhiteSpace(search))
            {
                var pattern = $"%{search.Trim()}%";
                query = query.Where(m => EF.Functions.ILike(m.Message, pattern));
            }

            var total = await query.CountAsync();
            var rows = await query
                .OrderByDescending(m => m.SentAt)
                .Skip((page - 1) * pageSize).Take(pageSize)
                .Select(m => new { m.Id, m.ConversationId, m.Message, m.SentAt, m.Intent, m.Confidence, m.HandOff, m.LabeledIntent, m.LabeledAt })
                .ToListAsync();

            // Câu bot chưa đoán (admin đang chat trực tiếp nên bot im) -> đoán bằng mô hình hiện tại để admin tham khảo
            var items = rows.Select(m =>
            {
                var predicted = m.Intent;
                var confidence = m.Confidence;
                var predictedNow = false;
                if (predicted == null)
                {
                    var p = _classifier.Predict(m.Message);
                    predicted = p.Intent;
                    confidence = Math.Round(p.Confidence, 4);
                    predictedNow = true;
                }
                return new
                {
                    m.Id, m.ConversationId, Text = m.Message, m.SentAt,
                    PredictedIntent = predicted, Confidence = confidence, PredictedNow = predictedNow,
                    m.HandOff, m.LabeledIntent, m.LabeledAt,
                };
            }).ToList();

            return Ok(new
            {
                items, total, page, pageSize,
                counts = new
                {
                    review = await review.CountAsync(),
                    labeled = await labeled.CountAsync(),
                    all = await customer.CountAsync(),
                },
                intents = _classifier.KnownIntents(),
                reviewThreshold = ReviewThreshold,
                model = _classifier.LastReport,
            });
        }

        // PUT api/chatbot/training/messages/{id}/label  { "intent": "phi_ship" }  (intent = null để bỏ nhãn)
        [Authorize(Roles = "Admin,admin")]
        [HttpPut("training/messages/{id:guid}/label")]
        public async Task<IActionResult> LabelMessage(Guid id, LabelMessageDto dto)
        {
            var intent = string.IsNullOrWhiteSpace(dto.Intent) ? null : dto.Intent.Trim();
            DateTime? labeledAt = intent == null ? null : DateTime.UtcNow;
            if (intent != null && !_classifier.KnownIntents().Contains(intent))
                return BadRequest(new { message = $"Ý định \"{intent}\" không có trong danh sách mô hình biết" });

            var updated = await _context.ChatMessages
                .Where(m => m.Id == id && !m.IsFromAdmin && !m.IsFromBot)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(m => m.LabeledIntent, intent)
                    .SetProperty(m => m.LabeledAt, labeledAt));
            if (updated == 0) return NotFound(new { message = "Không tìm thấy câu hỏi của khách" });
            return Ok(new { id, labeledIntent = intent });
        }
    }
}

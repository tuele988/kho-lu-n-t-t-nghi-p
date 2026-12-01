using EcommerceApi.Chatbot;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace WebApi.Controllers
{
    public record PredictIntentDto(string Text);

    [ApiController]
    [Route("api/chatbot")]
    public class ChatbotController : ControllerBase
    {
        private readonly IntentClassifier _classifier;

        public ChatbotController(IntentClassifier classifier)
        {
            _classifier = classifier;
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

        // Train lại sau khi sửa/bổ sung Chatbot/Data/intents.tsv, trả về độ chính xác + ma trận nhầm lẫn
        [Authorize(Roles = "Admin,admin")]
        [HttpPost("train")]
        public IActionResult Train()
        {
            return Ok(_classifier.Train());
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
    }
}

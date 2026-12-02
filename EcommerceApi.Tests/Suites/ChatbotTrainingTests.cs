// Chatbot học từ chat thật: lịch sử lưu DB, admin gán nhãn câu bot hiểu sai, train lại, mô hình trả lời đúng câu đó
using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using EcommerceApi.Tests.Infrastructure;
using Microsoft.AspNetCore.SignalR.Client;

namespace EcommerceApi.Tests.Suites;

public static class ChatbotTrainingTests
{
    public static async Task Run(TestApi api, Accounts acc)
    {
        var Str = TestApi.Str;
        var Check = api.Check;
        var uid = Str(acc.User, "id");
        // Câu viết tắt / không dấu kiểu khách thật, không có trong intents.tsv
        var question = $"ship ra dao pq thi tinh bn tien vay shop {Guid.NewGuid().ToString("N")[..4]}";

        // 1. Khách chat qua SignalR -> bot trả lời, tin nhắn được lưu vào bảng ChatMessages
        var received = new ConcurrentQueue<JsonElement>();
        var chat = api.Hub("/chatHub", acc.UserToken);
        chat.On<JsonElement>("ReceiveMessage", m => received.Enqueue(m));
        await chat.StartAsync();
        await chat.InvokeAsync<JsonElement>("JoinChat", uid, "User");
        await chat.InvokeAsync("SendUserMessage", uid, "Nguyễn Văn A", question);
        var until = DateTime.UtcNow.AddSeconds(10);
        while (DateTime.UtcNow < until && !received.Any(m => Str(m, "isFromBot") == "True")) await Task.Delay(50);
        var botReply = received.FirstOrDefault(m => Str(m, "isFromBot") == "True");
        Check("Khách chat → bot trả lời qua SignalR", botReply.ValueKind == JsonValueKind.Object,
            botReply.ValueKind == JsonValueKind.Object ? $"bot hiểu là \"{Str(botReply, "intent")}\" ({Str(botReply, "confidence")})" : "không có trả lời");
        await chat.StopAsync();

        // 2. Kết nối lại (như khách tải lại trang / server khởi động lại): lịch sử đọc từ DB
        var chat2 = api.Hub("/chatHub", acc.UserToken);
        await chat2.StartAsync();
        var history = await chat2.InvokeAsync<JsonElement>("JoinChat", uid, "User");
        await chat2.StopAsync();
        var historyTexts = history.EnumerateArray().Select(m => Str(m, "message")).ToList();
        Check("Lịch sử chat lưu trong database (kết nối lại vẫn thấy câu hỏi + câu trả lời)",
            historyTexts.Contains(question) && history.EnumerateArray().Any(m => Str(m, "isFromBot") == "True"), $"{historyTexts.Count} tin");

        // 3. Admin xem câu hỏi trong trang "Huấn luyện chatbot"
        Check("Khách gọi API huấn luyện → 403",
            (await api.Send(HttpMethod.Get, "/api/chatbot/training/messages", token: acc.UserToken)).Code == HttpStatusCode.Forbidden, "");
        var list = await api.Send(HttpMethod.Get, $"/api/chatbot/training/messages?status=all&search={Uri.EscapeDataString(question)}", token: acc.AdminToken);
        var item = list.Body.GetProperty("items").EnumerateArray().FirstOrDefault();
        var predictedBefore = Str(item, "predictedIntent");
        Check("Câu hỏi của khách có trong danh sách, kèm ý định bot đoán + độ tin cậy",
            list.Code == HttpStatusCode.OK && Str(item, "text") == question && predictedBefore.Length > 0 && Str(item, "confidence").Length > 0,
            $"bot đoán \"{predictedBefore}\", tin cậy {Str(item, "confidence")}");

        // 4. Gán nhãn đúng
        var id = Str(item, "id");
        Check("Gán nhãn ý định không có trong mô hình → 400",
            (await api.Send(HttpMethod.Put, $"/api/chatbot/training/messages/{id}/label", new { intent = "khong_ton_tai" }, acc.AdminToken)).Code == HttpStatusCode.BadRequest, "");
        var label = await api.Send(HttpMethod.Put, $"/api/chatbot/training/messages/{id}/label", new { intent = "phi_ship" }, acc.AdminToken);
        Check("Admin gán nhãn \"phi_ship\" cho câu khách hỏi", label.Code == HttpStatusCode.OK && Str(label.Body, "labeledIntent") == "phi_ship", "");

        // 5. Train lại: số câu tăng, mô hình học được câu này
        var train = await api.Send(HttpMethod.Post, "/api/chatbot/train", token: acc.AdminToken);
        var after = train.Body.GetProperty("after");
        var before = train.Body.GetProperty("before");
        Check("Huấn luyện lại có thêm câu chat thật đã gán nhãn",
            train.Code == HttpStatusCode.OK && int.Parse(Str(after, "feedbackSamples")) >= 1
            && int.Parse(Str(after, "samples")) == int.Parse(Str(before, "samples")) - int.Parse(Str(before, "feedbackSamples")) + int.Parse(Str(after, "feedbackSamples")),
            $"{Str(before, "samples")} → {Str(after, "samples")} câu; CV accuracy {Str(after.GetProperty("crossValidation"), "accuracy")}");

        var predict = await api.Send(HttpMethod.Post, "/api/chatbot/predict", new { text = question });
        Check("Sau khi train, mô hình phân loại đúng câu khách hỏi", Str(predict.Body, "intent") == "phi_ship",
            $"trước: \"{predictedBefore}\" → sau: \"{Str(predict.Body, "intent")}\" ({Str(predict.Body, "confidence")})");

        // 6. Bỏ nhãn -> không còn trong danh sách đã gán nhãn
        await api.Send(HttpMethod.Put, $"/api/chatbot/training/messages/{id}/label", new { intent = (string?)null }, acc.AdminToken);
        var labeled = await api.Send(HttpMethod.Get, $"/api/chatbot/training/messages?status=labeled&search={Uri.EscapeDataString(question)}", token: acc.AdminToken);
        Check("Bỏ nhãn → câu rời khỏi danh sách \"đã gán nhãn\"", labeled.Body.GetProperty("total").GetInt32() == 0, "");

        // Train lại không có câu này để các bộ test khác dùng mô hình gốc
        await api.Send(HttpMethod.Post, "/api/chatbot/train", token: acc.AdminToken);
    }
}

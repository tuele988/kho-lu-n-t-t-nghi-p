using EcommerceApi.Chatbot;
using EcommerceApi.SignalR;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using WebApi.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

// Cùng một khoá với AuthController (không dùng khoá dự phòng viết cứng: thiếu cấu hình thì báo lỗi ngay khi chạy)
var jwtSecret = WebApi.Controllers.AuthController.JwtSecret(builder.Configuration);
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
            ValidateIssuer = false,
            ValidateAudience = false
        };

        // SignalR (WebSocket) không gửi được header Authorization -> client gửi token qua ?access_token=
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var token = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(token) && (path.StartsWithSegments("/chatHub") || path.StartsWithSegments("/adminHub")))
                    context.Token = token;
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddSignalR();
builder.Services.AddSingleton<ChatHistoryStore>();
builder.Services.AddSingleton<IntentClassifier>();
builder.Services.AddScoped<ChatbotService>();
builder.Services.AddControllers();

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

var app = builder.Build();

// Nạp mô hình phân loại ý định (lần đầu chưa có file model thì tự train từ Chatbot/Data/intents.tsv
// + các câu chat thật admin đã gán nhãn ở trang "Huấn luyện chatbot")
List<(string Text, string Label)> feedback = new();
try
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    feedback = (await ChatHistoryStore.GetLabeledSamplesAsync(db)).Select(s => (s.Text, s.Label)).ToList();
}
catch (Exception ex)
{
    // DB chưa chạy migration / chưa kết nối được -> vẫn train từ intents.tsv như cũ
    app.Logger.LogWarning(ex, "Chưa đọc được câu đã gán nhãn từ bảng ChatMessages, train chỉ từ intents.tsv");
}
app.Services.GetRequiredService<IntentClassifier>().EnsureModel(feedback);

app.UseRouting();
app.UseCors("FrontendPolicy");  
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<ChatHub>("/chatHub");
app.MapHub<AdminHub>("/adminHub"); // thông báo realtime cho admin (đơn hàng mới)

app.Run();

// Cho phép project test (EcommerceApi.Tests) dựng API thật bằng WebApplicationFactory<Program>
public partial class Program { }
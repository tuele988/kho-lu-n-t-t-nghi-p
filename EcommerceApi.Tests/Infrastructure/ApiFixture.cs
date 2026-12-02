using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;
using WebApi.Data;
using Xunit;

namespace EcommerceApi.Tests.Infrastructure;

// Dựng backend THẬT (chính Program.cs: JWT, controller, SignalR, ML.NET) trên một database PostgreSQL riêng cho test.
// Database được xoá và tạo lại bằng chính các migration của dự án mỗi lần chạy bộ test.
//
// Cấu hình: biến môi trường TEST_DB_CONNECTION, ví dụ
//   Host=localhost;Port=5432;Database=ecommerce_test;Username=postgres;Password=...
// Tên database BẮT BUỘC có chữ "test" – tránh lỡ tay trỏ vào database thật rồi bị xoá sạch.
public sealed class ApiFixture : IAsyncLifetime
{
    public const string DefaultConnection = "Host=localhost;Port=5432;Database=ecommerce_test;Username=postgres;Password=postgres";
    private const string TestJwtSecret = "Integration_Test_Jwt_Secret_Key_At_Least_32_Chars!";

    public WebApplicationFactory<Program> Factory { get; private set; } = null!;
    public HttpClient Http { get; private set; } = null!;
    public string RepoRoot { get; } = FindRepoRoot();

    public async Task InitializeAsync()
    {
        var connection = Environment.GetEnvironmentVariable("TEST_DB_CONNECTION") ?? DefaultConnection;
        var database = new NpgsqlConnectionStringBuilder(connection).Database ?? string.Empty;
        if (!database.Contains("test", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException(
                $"Database test phải có chữ \"test\" trong tên (đang là \"{database}\"): bộ test sẽ XOÁ SẠCH database này.");

        // Program.cs đọc cấu hình ngay khi khởi động -> truyền qua biến môi trường (ưu tiên hơn appsettings.json)
        Environment.SetEnvironmentVariable("ConnectionStrings__DefaultConnection", connection);
        Environment.SetEnvironmentVariable("Jwt__Secret", TestJwtSecret);

        // Database sạch, tạo bằng migration (kiểm tra luôn các migration chạy được từ đầu)
        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options;
        await using (var db = new AppDbContext(options))
        {
            await db.Database.EnsureDeletedAsync();
            await db.Database.MigrateAsync();
        }

        Factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Development"); // /api/seed chỉ mở ở môi trường Development
            b.UseContentRoot(Path.Combine(RepoRoot, "EcommerceApi"));
            b.ConfigureLogging(l => l.SetMinimumLevel(LogLevel.Warning));
        });
        Http = Factory.CreateClient();
    }

    public async Task DisposeAsync()
    {
        Http.Dispose();
        await Factory.DisposeAsync();
    }

    // Thư mục gốc repo (chứa EcommerceApi/ và tech-zone-shop/): lấy từ biến môi trường ECOMMERCE_REPO_ROOT nếu có
    // (chạy test từ thư mục khác), không thì tìm ngược từ thư mục bin của test
    private static string FindRepoRoot()
    {
        var fromEnv = Environment.GetEnvironmentVariable("ECOMMERCE_REPO_ROOT");
        if (!string.IsNullOrEmpty(fromEnv)) return fromEnv;
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null && !File.Exists(Path.Combine(dir.FullName, "EcommerceApi", "EcommerceApi.csproj")))
            dir = dir.Parent;
        return dir?.FullName ?? throw new InvalidOperationException("Không tìm thấy thư mục EcommerceApi");
    }
}

[CollectionDefinition("api")]
public class ApiCollection : ICollectionFixture<ApiFixture> { }

// Các hàm dùng chung cho mọi bộ test: gửi request, đăng nhập, kết nối SignalR, ghi kết quả từng kiểm tra.
// Mỗi kiểm tra in một dòng "✔ ..." / "✘ LỖI ..." (xem bằng: dotnet test --logger "console;verbosity=detailed").
public sealed class TestApi
{
    private readonly ApiFixture _fixture;
    private readonly Action<string> _log;
    public List<string> Failures { get; } = new();
    public int Passed { get; private set; }

    public TestApi(ApiFixture fixture, Action<string> log)
    {
        _fixture = fixture;
        _log = log;
    }

    public string RepoRoot => _fixture.RepoRoot;

    public void Check(string name, bool ok, string detail = "")
    {
        var line = $"{(ok ? "✔" : "✘ LỖI")} {name}{(detail.Length > 0 ? " – " + detail : "")}";
        _log(line);
        if (ok) Passed++; else Failures.Add(line);
    }

    public void Log(string text) => _log(text);

    public async Task<(HttpStatusCode Code, JsonElement Body)> Send(HttpMethod method, string path, object? body = null, string? token = null)
    {
        var req = new HttpRequestMessage(method, path);
        if (body != null) req.Content = JsonContent.Create(body);
        if (token != null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var res = await _fixture.Http.SendAsync(req);
        var text = await res.Content.ReadAsStringAsync();
        return (res.StatusCode, text.Length > 0 && (text[0] == '{' || text[0] == '[') ? JsonDocument.Parse(text).RootElement : default);
    }

    public static string Str(JsonElement e, string prop) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(prop, out var v) ? v.ToString() : "";

    public async Task<(string Token, JsonElement User)> Login(string email, string password)
    {
        var r = await Send(HttpMethod.Post, "/api/auth/login", new { email, password });
        return (Str(r.Body, "token"), r.Body.ValueKind == JsonValueKind.Object && r.Body.TryGetProperty("user", out var u) ? u : default);
    }

    // Khách hỏi chatbot qua SignalR (như khung chat trên web), trả về tin trả lời của bot
    public async Task<JsonElement> AskBot(HubConnection chat, string userId, string question)
    {
        var replies = new System.Collections.Concurrent.ConcurrentQueue<JsonElement>();
        using var sub = chat.On<JsonElement>("ReceiveMessage", m => { if (Str(m, "isFromBot") == "True") replies.Enqueue(m); });
        await chat.InvokeAsync("SendUserMessage", userId, "Khách", question);
        var until = DateTime.UtcNow.AddSeconds(10);
        while (DateTime.UtcNow < until && replies.IsEmpty) await Task.Delay(50);
        return replies.TryDequeue(out var reply) ? reply : default;
    }

    // Kết nối SignalR tới server test (chạy trong bộ nhớ, không mở cổng mạng thật)
    public HubConnection Hub(string path, string? token) => new HubConnectionBuilder()
        .WithUrl(new Uri(_fixture.Http.BaseAddress!, path), o =>
        {
            o.HttpMessageHandlerFactory = _ => _fixture.Factory.Server.CreateHandler();
            o.Transports = HttpTransportType.LongPolling;
            if (token != null) o.AccessTokenProvider = () => Task.FromResult<string?>(token);
        })
        .Build();

    // Dữ liệu mẫu sạch + đăng nhập 3 tài khoản mẫu (gọi đầu mỗi bộ test để các bộ không ảnh hưởng nhau).
    // GET /api/seed chỉ thêm khi DB trống (tạo cả tài khoản admin); xoá + tạo lại phải POST /api/seed/reset bằng admin
    public async Task<Accounts> ResetAsync()
    {
        await Send(HttpMethod.Get, "/api/seed");
        var (adminToken, _) = await Login("admin@gmail.com", "admin123");
        var seed = await Send(HttpMethod.Post, "/api/seed/reset", null, adminToken);
        if (seed.Code != HttpStatusCode.OK) throw new InvalidOperationException("Seed thất bại: " + seed.Body);
        var (userToken, user) = await Login("user@gmail.com", "123456");
        var (user2Token, user2) = await Login("user2@gmail.com", "123456");
        return new Accounts(adminToken, userToken, user, user2Token, user2);
    }
}

public record Accounts(string AdminToken, string UserToken, JsonElement User, string User2Token, JsonElement User2);

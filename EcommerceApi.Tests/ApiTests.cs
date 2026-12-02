using EcommerceApi.Tests.Infrastructure;
using EcommerceApi.Tests.Suites;
using Xunit;
using Xunit.Abstractions;

namespace EcommerceApi.Tests;

// Mỗi [Fact] là một nhóm chức năng. Đầu mỗi nhóm seed lại dữ liệu mẫu nên các nhóm độc lập với nhau;
// các nhóm chạy tuần tự (cùng một database). Một nhóm FAIL khi có bất kỳ kiểm tra nào trong nhóm sai,
// thông báo lỗi liệt kê đúng các dòng sai. Xem chi tiết từng dòng: dotnet test --logger "console;verbosity=detailed"
[Collection("api")]
public class ApiTests
{
    private readonly ApiFixture _fixture;
    private readonly ITestOutputHelper _output;

    public ApiTests(ApiFixture fixture, ITestOutputHelper output)
    {
        _fixture = fixture;
        _output = output;
    }

    private async Task RunSuite(Func<TestApi, Accounts, Task> suite)
    {
        var api = new TestApi(_fixture, _output.WriteLine);
        TestLog.Use(_output.WriteLine);
        var accounts = await api.ResetAsync();
        await suite(api, accounts);
        _output.WriteLine($"=> {api.Passed} đạt, {api.Failures.Count} lỗi");
        Assert.True(api.Failures.Count == 0, string.Join(Environment.NewLine, api.Failures));
    }

    [Fact(DisplayName = "1. Seed, đăng ký / đăng nhập, phân quyền đơn hàng, chống sửa giá, bình luận")]
    public Task AuthAndOrders() => RunSuite((api, _) => AuthOrderTests.Run(api));

    [Fact(DisplayName = "2. Tồn kho: hết hàng không bán được, 30 người mua cùng lúc món cuối cùng")]
    public Task Stock() => RunSuite((api, a) =>
        StockTests.Run(api.Send, TestApi.Str, api.Check, api.Login, a.AdminToken, a.UserToken, a.User2Token));

    [Fact(DisplayName = "3. Thiết kế CSDL: người nhận, lưu tên/ảnh lúc mua, xóa sản phẩm giữ đơn cũ, ràng buộc")]
    public Task DatabaseDesign() => RunSuite((api, a) =>
        DbDesignTests.Run(api.Send, TestApi.Str, api.Check, a.AdminToken, a.UserToken));

    [Fact(DisplayName = "4. Thống kê trang Tổng quan khớp số liệu tự tính")]
    public Task Overview() => RunSuite((api, a) =>
        StatsTests.Run(api.Send, TestApi.Str, api.Check, a.AdminToken, a.UserToken));

    [Fact(DisplayName = "5. Thông báo realtime đơn hàng mới (SignalR)")]
    public Task Realtime() => RunSuite((api, a) =>
        RealtimeTests.Run(token => api.Hub("/adminHub", token), api.Send, TestApi.Str, api.Check, a.AdminToken, a.UserToken));

    [Fact(DisplayName = "6. Đơn hàng của tôi + khách tự hủy đơn")]
    public Task MyOrders() => RunSuite((api, a) => MyOrdersTests.Run(api, a));

    [Fact(DisplayName = "7. Chatbot học từ chat thật: lưu lịch sử, gán nhãn, train lại")]
    public Task ChatbotTraining() => RunSuite((api, a) => ChatbotTrainingTests.Run(api, a));

    [Fact(DisplayName = "8. Sửa lỗi: chatbot khớp tên / đọc giá / sale, API sản phẩm, đăng ký bấm đúp, đánh giá trùng")]
    public Task BugFixes() => RunSuite((api, a) => BugFixTests.Run(api, a));
}

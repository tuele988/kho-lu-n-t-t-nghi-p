namespace EcommerceApi.Tests.Infrastructure;

// Ghi chú thêm trong lúc chạy test (ví dụ kết quả từng vòng "30 người mua cùng lúc") vào output của test đang chạy
public static class TestLog
{
    private static readonly AsyncLocal<Action<string>?> Current = new();

    public static void Use(Action<string> writer) => Current.Value = writer;

    public static void Write(string text) => (Current.Value ?? Console.WriteLine)(text.TrimStart('\n'));
}

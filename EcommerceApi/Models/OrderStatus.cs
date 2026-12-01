namespace WebApi.Models
{
    // Trạng thái đơn hàng – một chuẩn duy nhất (chữ in hoa) cho backend, trang admin và chatbot
    public static class OrderStatus
    {
        public const string Pending = "PENDING";
        public const string Shipping = "SHIPPING";
        public const string Delivered = "DELIVERED";
        public const string Cancelled = "CANCELLED";

        public static readonly string[] All = { Pending, Shipping, Delivered, Cancelled };

        // "Pending", "pending", " shipped " ... -> giá trị chuẩn; không hợp lệ -> null
        public static string? Normalize(string? status)
        {
            var s = (status ?? string.Empty).Trim().ToUpperInvariant();
            if (s == "SHIPPED") s = Shipping;
            return All.Contains(s) ? s : null;
        }
    }
}

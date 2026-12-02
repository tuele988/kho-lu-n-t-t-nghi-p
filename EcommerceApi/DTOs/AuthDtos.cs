namespace WebApi.DTOs
{
    public record RegisterDto(string Email, string Password, string Name, string? Phone);
    public record LoginDto(string Email, string Password);
    public record CommentDto(Guid ProductId, string Content, int Rating);
    public record CreateOrderItemDto(Guid ProductId, int Quantity, int Price, string? Size, string? Color);

    // UserId, TotalAmount và giá từng sản phẩm do client gửi lên KHÔNG được dùng:
    // server lấy người đặt từ token đăng nhập và tính giá / tổng tiền từ bảng Products (giữ lại để client cũ không lỗi)
    public record CreateOrderDto(
        Guid? UserId,
        int TotalAmount,
        string Address,
        string Phone,
        List<CreateOrderItemDto>? Items = null,
        string? ReceiverName = null, // để trống -> lấy tên chủ tài khoản
        string? Note = null
    );

    // TotalAmount: giữ lại để client cũ không lỗi nhưng KHÔNG dùng – tổng tiền luôn bằng tổng các dòng của đơn.
    // ExpectedStatus: trạng thái admin đang thấy trên màn hình; đơn đã bị đổi ở nơi khác (vd khách vừa tự hủy) -> 409
    public record UpdateOrderDto(string Address, string Phone, string Status, int? TotalAmount = null, string? ExpectedStatus = null);
}
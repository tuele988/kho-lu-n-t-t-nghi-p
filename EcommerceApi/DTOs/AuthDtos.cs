namespace WebApi.DTOs
{
    public record RegisterDto(string Email, string Password, string Name, string? Phone);
    public record LoginDto(string Email, string Password);
    public record CommentDto(Guid ProductId, string Content, int Rating);
    public record CreateOrderItemDto(Guid ProductId, int Quantity, int Price, string? Size, string? Color);

    public record CreateOrderDto(
        Guid UserId,
        int TotalAmount,
        string Address,
        string Phone,
        List<CreateOrderItemDto>? Items = null
    );
    public record UpdateOrderDto(string Address, string Phone, string Status, int TotalAmount);
}
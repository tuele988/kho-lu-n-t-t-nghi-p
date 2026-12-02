using EcommerceApi.Chatbot;
using Xunit;

namespace EcommerceApi.Tests;

// Đọc khoảng giá / size trong câu hỏi của khách (không cần database)
public class ProductQueryParserTests
{
    [Theory(DisplayName = "Đọc khoảng giá đúng")]
    [InlineData("áo hoodie dưới 300k", null, 300_000)]
    [InlineData("quần jean trên 400 nghìn", 400_000, null)]
    [InlineData("áo khoác từ 200k đến 350k", 200_000, 350_000)]
    [InlineData("quần short 200-300k", 200_000, 300_000)]
    [InlineData("áo tầm 1tr5", 1_200_000, 1_800_000)]
    [InlineData("polo giá 300.000đ", 240_000, 360_000)]
    public void ParsesPrice(string message, int? min, int? max)
    {
        var q = ProductQueryParser.Parse(message);
        Assert.Equal(min, q.MinPrice);
        Assert.Equal(max, q.MaxPrice);
    }

    [Theory(DisplayName = "Số size / chữ \"k\" (không) không bị đọc thành giá")]
    [InlineData("có quần jean size 30 k")]
    [InlineData("quần jean size 30-32")]
    [InlineData("quần 30-32 còn không")]
    [InlineData("áo này có 2 màu k shop")]
    [InlineData("sz 29 k ạ")]
    public void SizeIsNotPrice(string message)
    {
        var q = ProductQueryParser.Parse(message);
        Assert.Null(q.MinPrice);
        Assert.Null(q.MaxPrice);
    }

    [Fact(DisplayName = "Vẫn đọc được size khi có số")]
    public void ParsesSize() => Assert.Equal("30", ProductQueryParser.Parse("có quần jean size 30 k").Size);
}

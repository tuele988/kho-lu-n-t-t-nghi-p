using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EcommerceApi.Migrations
{
    /// <summary>
    /// Mỗi khách chỉ 1 đánh giá cho mỗi sản phẩm (unique index UserId + ProductId); gửi lại thì API cập nhật đánh giá cũ.
    /// Dữ liệu cũ có nhiều đánh giá trùng thì giữ lại đánh giá mới nhất trước khi tạo index.
    /// </summary>
    public partial class OneReviewPerProduct : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"DELETE FROM ""Comments"" c USING ""Comments"" newer
WHERE c.""UserId"" = newer.""UserId"" AND c.""ProductId"" = newer.""ProductId""
  AND (c.""CreatedAt"" < newer.""CreatedAt"" OR (c.""CreatedAt"" = newer.""CreatedAt"" AND c.""Id"" < newer.""Id""));");

            migrationBuilder.DropIndex(
                name: "IX_Comments_UserId",
                table: "Comments");

            migrationBuilder.CreateIndex(
                name: "IX_Comments_UserId_ProductId",
                table: "Comments",
                columns: new[] { "UserId", "ProductId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Comments_UserId_ProductId",
                table: "Comments");

            migrationBuilder.CreateIndex(
                name: "IX_Comments_UserId",
                table: "Comments",
                column: "UserId");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EcommerceApi.Migrations
{
    /// <summary>
    /// Thêm tồn kho cho sản phẩm (cột Stock + ràng buộc Stock >= 0).
    /// Cột phiên bản Version ánh xạ vào cột hệ thống xmin của PostgreSQL nên không cần tạo (Npgsql tự bỏ qua).
    /// Kèm cột Size/Color của OrderItems: có trong model từ đầu nhưng migration InitialCreate thiếu.
    /// </summary>
    public partial class AddProductStock : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Stock",
                table: "Products",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            // Sản phẩm đã có sẵn trong DB: cho tồn kho 50 để shop không bị "hết hàng" toàn bộ sau khi nâng cấp
            // (admin chỉnh lại số thật trong trang quản trị)
            migrationBuilder.Sql("UPDATE \"Products\" SET \"Stock\" = 50;");

            migrationBuilder.AddColumn<uint>(
                name: "xmin",
                table: "Products",
                type: "xid",
                rowVersion: true,
                nullable: false,
                defaultValue: 0u);

            // IF NOT EXISTS: DB nào đã tự thêm 2 cột này bằng tay thì không bị lỗi
            migrationBuilder.Sql("ALTER TABLE \"OrderItems\" ADD COLUMN IF NOT EXISTS \"Color\" text;");
            migrationBuilder.Sql("ALTER TABLE \"OrderItems\" ADD COLUMN IF NOT EXISTS \"Size\" text;");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Products_Stock_NonNegative",
                table: "Products",
                sql: "\"Stock\" >= 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Products_Stock_NonNegative",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "Stock",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "xmin",
                table: "Products");

            migrationBuilder.Sql("ALTER TABLE \"OrderItems\" DROP COLUMN IF EXISTS \"Color\";");
            migrationBuilder.Sql("ALTER TABLE \"OrderItems\" DROP COLUMN IF EXISTS \"Size\";");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EcommerceApi.Migrations
{
    /// <summary>
    /// Làm rõ thiết kế CSDL (chi tiết: EcommerceApi/README_CSDL.md):
    /// - Orders: thêm ReceiverName (người nhận) + Note (ghi chú) – trang thanh toán có nhập nhưng trước đây bị bỏ mất;
    ///   xóa User không còn xóa lây đơn hàng (Cascade -> Restrict).
    /// - OrderItems: lưu ProductName / ProductImg lúc mua; xóa sản phẩm không còn xóa dòng đơn cũ (Cascade -> SetNull).
    /// - Products: bỏ cột Sold (trùng ý nghĩa với TotalSold), bỏ index trùng IX_Products_Id (khoá chính đã có index).
    /// - Thêm ràng buộc CHECK cho trạng thái đơn, quyền, số sao, giá, số lượng; index Category, CreatedAt.
    /// Dữ liệu cũ được chuẩn hoá TRƯỚC khi thêm ràng buộc để migration không lỗi trên DB đang chạy.
    /// </summary>
    public partial class CleanUpSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_OrderItems_Products_ProductId",
                table: "OrderItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Orders_Users_UserId",
                table: "Orders");

            migrationBuilder.DropIndex(
                name: "IX_Products_Id",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "Sold",
                table: "Products");

            migrationBuilder.AddColumn<string>(
                name: "Note",
                table: "Orders",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReceiverName",
                table: "Orders",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AlterColumn<Guid>(
                name: "ProductId",
                table: "OrderItems",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<string>(
                name: "ProductImg",
                table: "OrderItems",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ProductName",
                table: "OrderItems",
                type: "text",
                nullable: false,
                defaultValue: "");

            // ===== Chuẩn hoá dữ liệu cũ trước khi thêm ràng buộc =====
            // Đơn cũ: người nhận = chủ tài khoản; dòng đơn: chép tên / ảnh từ sản phẩm hiện tại
            migrationBuilder.Sql(@"UPDATE ""Orders"" o SET ""ReceiverName"" = u.""Name"" FROM ""Users"" u WHERE u.""Id"" = o.""UserId"";");
            migrationBuilder.Sql(@"UPDATE ""OrderItems"" i SET ""ProductName"" = p.""Name"", ""ProductImg"" = p.""Img"" FROM ""Products"" p WHERE p.""Id"" = i.""ProductId"";");
            // Trạng thái: 'pending', 'Shipped'... -> chữ in hoa chuẩn; giá trị lạ -> PENDING
            migrationBuilder.Sql(@"UPDATE ""Orders"" SET ""Status"" = UPPER(TRIM(""Status""));");
            migrationBuilder.Sql(@"UPDATE ""Orders"" SET ""Status"" = 'SHIPPING' WHERE ""Status"" = 'SHIPPED';");
            migrationBuilder.Sql(@"UPDATE ""Orders"" SET ""Status"" = 'PENDING' WHERE ""Status"" NOT IN ('PENDING', 'SHIPPING', 'DELIVERED', 'CANCELLED');");
            migrationBuilder.Sql(@"UPDATE ""Orders"" SET ""TotalAmount"" = 0 WHERE ""TotalAmount"" < 0;");
            // Quyền: 'Admin' -> 'admin'; giá trị lạ -> 'user'
            migrationBuilder.Sql(@"UPDATE ""Users"" SET ""Role"" = LOWER(TRIM(""Role""));");
            migrationBuilder.Sql(@"UPDATE ""Users"" SET ""Role"" = 'user' WHERE ""Role"" NOT IN ('user', 'admin');");
            // Giá cũ không lớn hơn giá bán thì không phải giảm giá -> bỏ trống
            migrationBuilder.Sql(@"UPDATE ""Products"" SET ""Price"" = GREATEST(""Price"", 0), ""TotalSold"" = GREATEST(""TotalSold"", 0), ""Views"" = GREATEST(""Views"", 0);");
            migrationBuilder.Sql(@"UPDATE ""Products"" SET ""OldPrice"" = NULL WHERE ""OldPrice"" <= ""Price"";");
            migrationBuilder.Sql(@"UPDATE ""OrderItems"" SET ""Quantity"" = GREATEST(""Quantity"", 1), ""Price"" = GREATEST(""Price"", 0);");
            migrationBuilder.Sql(@"UPDATE ""Comments"" SET ""Rating"" = LEAST(GREATEST(""Rating"", 1), 5);");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_Role",
                table: "Users",
                sql: "\"Role\" IN ('user', 'admin')");

            migrationBuilder.CreateIndex(
                name: "IX_Products_Category",
                table: "Products",
                column: "Category");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Products_Counters_NonNegative",
                table: "Products",
                sql: "\"TotalSold\" >= 0 AND \"Views\" >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Products_OldPrice_GreaterThanPrice",
                table: "Products",
                sql: "\"OldPrice\" IS NULL OR \"OldPrice\" > \"Price\"");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Products_Price_NonNegative",
                table: "Products",
                sql: "\"Price\" >= 0");

            migrationBuilder.CreateIndex(
                name: "IX_Orders_CreatedAt",
                table: "Orders",
                column: "CreatedAt");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_Status",
                table: "Orders",
                sql: "\"Status\" IN ('PENDING', 'SHIPPING', 'DELIVERED', 'CANCELLED')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_TotalAmount_NonNegative",
                table: "Orders",
                sql: "\"TotalAmount\" >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_OrderItems_Price_NonNegative",
                table: "OrderItems",
                sql: "\"Price\" >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_OrderItems_Quantity_Positive",
                table: "OrderItems",
                sql: "\"Quantity\" > 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Comments_Rating",
                table: "Comments",
                sql: "\"Rating\" BETWEEN 1 AND 5");

            migrationBuilder.AddForeignKey(
                name: "FK_OrderItems_Products_ProductId",
                table: "OrderItems",
                column: "ProductId",
                principalTable: "Products",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Orders_Users_UserId",
                table: "Orders",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_OrderItems_Products_ProductId",
                table: "OrderItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Orders_Users_UserId",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_Role",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Products_Category",
                table: "Products");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Products_Counters_NonNegative",
                table: "Products");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Products_OldPrice_GreaterThanPrice",
                table: "Products");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Products_Price_NonNegative",
                table: "Products");

            migrationBuilder.DropIndex(
                name: "IX_Orders_CreatedAt",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_Status",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_TotalAmount_NonNegative",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_OrderItems_Price_NonNegative",
                table: "OrderItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_OrderItems_Quantity_Positive",
                table: "OrderItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Comments_Rating",
                table: "Comments");

            migrationBuilder.DropColumn(
                name: "Note",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ReceiverName",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ProductImg",
                table: "OrderItems");

            migrationBuilder.DropColumn(
                name: "ProductName",
                table: "OrderItems");

            migrationBuilder.AddColumn<int>(
                name: "Sold",
                table: "Products",
                type: "integer",
                nullable: false,
                defaultValue: 0);
            migrationBuilder.Sql(@"UPDATE ""Products"" SET ""Sold"" = ""TotalSold"";");

            // Quay về ProductId bắt buộc: dòng đơn của sản phẩm đã xóa không còn chỗ trỏ tới
            migrationBuilder.Sql(@"DELETE FROM ""OrderItems"" WHERE ""ProductId"" IS NULL;");

            migrationBuilder.AlterColumn<Guid>(
                name: "ProductId",
                table: "OrderItems",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Products_Id",
                table: "Products",
                column: "Id",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_OrderItems_Products_ProductId",
                table: "OrderItems",
                column: "ProductId",
                principalTable: "Products",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Orders_Users_UserId",
                table: "Orders",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}

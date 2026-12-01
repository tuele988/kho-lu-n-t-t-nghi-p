# Thiết kế cơ sở dữ liệu (PostgreSQL)

Model: `Models/model.cs`. Quan hệ và ràng buộc: `Data/AppDbContext.cs`. Migration: `Migrations/`.

## 1. Sơ đồ quan hệ

```mermaid
erDiagram
    Users ||--o{ Orders : "đặt (RESTRICT)"
    Users ||--o{ Comments : "viết (CASCADE)"
    Products ||--o{ Comments : "được đánh giá (CASCADE)"
    Orders ||--|{ OrderItems : "gồm (CASCADE)"
    Products |o--o{ OrderItems : "được mua (SET NULL)"

    Users {
        uuid Id PK
        text Email UK
        text Password "BCrypt hash"
        text Name
        text Phone
        text Address
        text Role "user | admin"
        timestamptz CreatedAt
    }
    Products {
        uuid Id PK
        text Name
        text Category "index"
        int Price ">= 0"
        int OldPrice "NULL hoặc > Price"
        int Stock ">= 0"
        int TotalSold ">= 0"
        int Views ">= 0"
        bool IsBestSeller
        text Img
        jsonb Specs "chất liệu, size, xuất xứ"
        text Desc
        xid xmin "phiên bản dòng (khoá lạc quan)"
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }
    Orders {
        uuid Id PK
        uuid UserId FK
        text ReceiverName "người nhận"
        text Phone
        text Address
        text Note
        text Status "PENDING | SHIPPING | DELIVERED | CANCELLED"
        int TotalAmount ">= 0"
        timestamptz CreatedAt "index"
    }
    OrderItems {
        uuid Id PK
        uuid OrderId FK
        uuid ProductId FK "NULL nếu sản phẩm đã xóa"
        text ProductName "lưu lúc mua"
        text ProductImg "lưu lúc mua"
        int Price "đơn giá lúc mua, >= 0"
        int Quantity "> 0"
        text Size
        text Color
    }
    Comments {
        uuid Id PK
        uuid UserId FK
        uuid ProductId FK
        text Content
        int Rating "1 - 5"
        timestamptz CreatedAt
    }
```

Tiền lưu bằng số nguyên VND (`integer`, tối đa khoảng 2,1 tỷ đồng mỗi giá trị), không dùng số thực nên không bị sai số làm tròn.

## 2. Những chỗ bất hợp lý đã sửa (migration `CleanUpSchema`)

| # | Vấn đề trước đây | Hậu quả | Đã sửa |
|---|---|---|---|
| 1 | Trang thanh toán bắt nhập **họ tên người nhận** và **ghi chú**, nhưng bảng `Orders` không có cột lưu hai thông tin này | Mất thông tin giao hàng; admin chỉ thấy tên tài khoản, không biết giao cho ai | Thêm `Orders.ReceiverName`, `Orders.Note`. Để trống người nhận thì lấy tên chủ tài khoản |
| 2 | `OrderItems → Products` dùng **ON DELETE CASCADE** | Admin xóa một sản phẩm là **xóa luôn dòng đó trong mọi đơn cũ**, tổng tiền đơn không còn khớp | Đổi sang **SET NULL**. Dòng đơn lưu sẵn `ProductName`, `ProductImg`, `Price` lúc mua, nên đơn cũ vẫn đầy đủ |
| 3 | Dòng đơn chỉ lưu `ProductId`, tên/ảnh lấy theo bảng Products **hiện tại** | Đổi tên sản phẩm thì đơn cũ hiện tên mới, không đúng thứ khách đã mua | Lưu **ảnh chụp** tên và ảnh lúc mua, giống cách đã lưu giá |
| 4 | `Orders → Users` dùng **ON DELETE CASCADE** | Xóa tài khoản là mất luôn lịch sử đơn hàng và doanh thu | Đổi sang **RESTRICT**: không cho xóa tài khoản còn đơn |
| 5 | Hai cột `Sold` và `TotalSold` (seed ghi `Sold` là "đã bán trong tháng") | `Sold` không bao giờ được reset theo tháng, đặt hàng thì cộng cả hai: hai cột trùng nghĩa, dễ hiểu nhầm | Bỏ `Sold`, chỉ giữ `TotalSold` (tổng đã bán) |
| 6 | Index `IX_Products_Id` trên khoá chính | Khoá chính đã có index, nên đây là index thừa, tốn chỗ và làm chậm ghi | Bỏ |
| 7 | `Orders.Status` là text tự do, model mặc định `"pending"` (chữ thường) trong khi code dùng `"PENDING"` | Có thể lẫn `pending`/`Shipped`… làm thống kê và lọc sai | Mặc định `OrderStatus.Pending`, thêm `CHECK Status IN (…)` |
| 8 | `Users.Role` là text tự do; API sản phẩm chỉ nhận `admin`, API khác nhận cả `Admin` | Tài khoản có role `Admin` vào được trang đơn hàng nhưng bị 403 ở trang sản phẩm | Chuẩn hoá về chữ thường, thêm `CHECK Role IN ('user','admin')` |
| 9 | Admin sửa được `TotalAmount` của đơn bằng tay | Tổng tiền có thể lệch khỏi tổng các dòng trong đơn | API bỏ qua `TotalAmount` khi sửa đơn; tổng tiền chỉ do server tính lúc đặt hàng |
| 10 | Không có ràng buộc giá trị hợp lệ | DB chấp nhận giá âm, số lượng 0, đánh giá 9 sao, giá cũ thấp hơn giá bán | Thêm các ràng buộc CHECK (mục 3) và kiểm tra tương ứng ở API (trả 400 dễ hiểu) |
| 11 | Thiếu index cho các truy vấn hay dùng | Lọc theo danh mục, sắp đơn theo ngày phải quét cả bảng | Thêm index `Products.Category`, `Orders.CreatedAt` |

## 3. Ràng buộc toàn vẹn

| Bảng | Ràng buộc | Ý nghĩa |
|---|---|---|
| Users | `UNIQUE(Email)`, `CK_Users_Role` | Mỗi email một tài khoản; quyền chỉ là `user` hoặc `admin` |
| Products | `CK_Products_Stock_NonNegative`, `CK_Products_Price_NonNegative`, `CK_Products_OldPrice_GreaterThanPrice`, `CK_Products_Counters_NonNegative` | Tồn kho, giá, số đã bán, lượt xem không âm; giá cũ hoặc để trống, hoặc lớn hơn giá bán |
| Orders | `CK_Orders_Status`, `CK_Orders_TotalAmount_NonNegative` | Chỉ 4 trạng thái chuẩn; tổng tiền không âm |
| OrderItems | `CK_OrderItems_Quantity_Positive`, `CK_OrderItems_Price_NonNegative` | Mỗi dòng mua ít nhất 1; đơn giá không âm |
| Comments | `CK_Comments_Rating` | Số sao từ 1 đến 5 |

API kiểm tra trước để trả lỗi 400 với thông báo tiếng Việt. Ràng buộc trong DB là **chốt chặn cuối**: dữ liệu sai vẫn bị từ chối, kể cả khi ghi thẳng bằng SQL hoặc khi code có lỗi.

### Xóa dữ liệu

| Xóa | Kết quả |
|---|---|
| Sản phẩm | Bình luận của sản phẩm bị xóa theo; dòng trong đơn cũ **giữ lại** (`ProductId = NULL`) |
| Đơn hàng | Các dòng của đơn bị xóa theo; đơn đang chờ hoặc đang giao thì trả hàng về kho (xem `README_TON_KHO.md`) |
| Tài khoản | **Bị chặn** nếu còn đơn hàng |

## 4. Nâng cấp database đang chạy

```bash
cd EcommerceApi
dotnet ef database update
```

Migration `20261201102809_CleanUpSchema` **chuẩn hoá dữ liệu cũ trước khi thêm ràng buộc**, nên chạy được trên DB đang có dữ liệu:
- Đơn cũ: `ReceiverName` lấy theo tên chủ tài khoản. Dòng đơn: chép tên và ảnh từ sản phẩm hiện tại.
- `Status`: `pending` → `PENDING`, `Shipped` → `SHIPPING`. Giá trị lạ → `PENDING`.
- `Role`: `Admin` → `admin`. Giá trị lạ → `user`.
- Giá cũ không lớn hơn giá bán → để trống. Số sao ngoài khoảng 1–5 → đưa về 1 hoặc 5. Giá trị âm → 0.

Đã chạy thử trên PostgreSQL 18 với một DB cố tình chứa dữ liệu "bẩn" (status `pending`/`Shipped`/giá trị lạ, role `Admin`, bình luận 9 sao, giá cũ thấp hơn giá bán). Kết quả: migration chạy được; xóa sản phẩm thì dòng đơn cũ còn nguyên; xóa tài khoản còn đơn bị chặn; ghi trạng thái sai bị từ chối. Quay lui (`Down`) rồi áp lại cũng chạy được. Bộ test API: **60/60 đạt**.

## 5. Chưa làm (hướng mở rộng)

- Tồn kho đang tính theo sản phẩm, chưa tách theo size/màu (bảng `ProductVariants`).
- `Views` chưa được tự tăng khi khách xem sản phẩm; hiện chỉ là số admin nhập.
- `Category` vẫn là text, danh sách danh mục đặt trong code. Có thể tách thành bảng `Categories` nếu cần admin tự thêm danh mục.
- Mỗi khách đánh giá được nhiều lần và không cần đã mua sản phẩm.

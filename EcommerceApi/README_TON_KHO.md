# Tồn kho & xử lý mua cùng lúc (tranh chấp đơn hàng cuối cùng)

## 1. Bài toán

- Sản phẩm có số lượng tồn kho. Hết hàng thì **không bán được**.
- Hai (hoặc nhiều) khách cùng bấm "Đặt hàng" món **cuối cùng** cùng một lúc → chỉ **một** người mua được, người còn lại nhận thông báo hết hàng; tồn kho **không bao giờ âm** (không bán vượt – *overselling*).

Cách làm "ngây thơ" bị lỗi:

```
1. SELECT Stock FROM Products WHERE Id = X      -- A đọc 1, B cũng đọc 1
2. if (Stock >= qty) ...                         -- cả A và B đều thấy "còn hàng"
3. UPDATE Products SET Stock = 0 WHERE Id = X    -- cả hai cùng tạo đơn → bán 2 cái, kho có 1
```

Khoảng hở giữa bước 1 (đọc) và bước 3 (ghi) gọi là **race condition (check-then-act)**.

## 2. Thiết kế

| Tình huống | Kỹ thuật | Ở đâu |
|---|---|---|
| Khách đặt hàng (trừ kho) | **UPDATE có điều kiện, nguyên tử** trong transaction | `OrdersController.TryTakeStockAsync` |
| Admin hủy / mở lại / xóa đơn (cộng trả kho) | **Khoá bi quan** `SELECT … FOR UPDATE` trên dòng đơn hàng | `OrdersController.LockOrderAsync` |
| Admin sửa sản phẩm trong lúc khách đang mua | **Khoá lạc quan** bằng cột hệ thống `xmin` của PostgreSQL | `Product.Version`, `ProductsController.UpdateProduct` |
| Chốt chặn cuối | Ràng buộc DB `CHECK ("Stock" >= 0)` | `AppDbContext`, migration `AddProductStock` |

### 2.1. Đặt hàng: trừ kho bằng một câu UPDATE có điều kiện

```csharp
var updated = await _context.Products
    .Where(p => p.Id == line.ProductId && p.Stock >= qty)
    .ExecuteUpdateAsync(s => s
        .SetProperty(p => p.Stock, p => p.Stock - qty)
        .SetProperty(p => p.TotalSold, p => p.TotalSold + qty));
if (updated == 0) // không đủ hàng -> rollback cả đơn, trả 409
```

SQL sinh ra: `UPDATE "Products" SET "Stock" = "Stock" - @q … WHERE "Id" = @id AND "Stock" >= @q`.

Vì sao đúng:
1. Kiểm tra và ghi nằm trong **cùng một câu lệnh**, nên không còn khoảng hở giữa đọc và ghi.
2. PostgreSQL **khoá dòng** khi UPDATE. Request B phải chờ A commit, rồi **kiểm tra lại điều kiện WHERE trên dữ liệu mới nhất** (lúc này Stock = 0). Kết quả là 0 dòng bị sửa, và B biết đã hết hàng. Đây là hành vi mặc định ở mức cô lập READ COMMITTED.
3. Trừ kho và tạo đơn nằm trong **một transaction**. Đơn nhiều sản phẩm mà thiếu bất kỳ món nào thì rollback toàn bộ, không món nào bị trừ.
4. Các dòng được **gộp theo sản phẩm** (cùng áo nhưng khác size vẫn dùng chung kho) và **sắp theo Id**. Nhờ vậy mọi request khoá các dòng Products theo cùng thứ tự, nên không thể xảy ra deadlock (đơn 1 giữ áo chờ quần, đơn 2 giữ quần chờ áo).

Trước bước này vẫn có một bước kiểm tra sớm, dựa trên dữ liệu vừa đọc. Mục đích là báo cho khách **tất cả** dòng thiếu hàng trong một lần; bước này không dùng để chống tranh chấp.

### 2.2. Hủy / mở lại / xóa đơn

| Thao tác của admin | Tồn kho |
|---|---|
| Chuyển đơn sang `CANCELLED` | Cộng trả số lượng; đã bán giảm tương ứng |
| Hủy một đơn đã hủy | Không đổi (không cộng 2 lần) |
| Mở lại đơn đã hủy (`CANCELLED` → trạng thái khác) | Trừ kho lại; không đủ hàng thì 409 và đơn giữ nguyên `CANCELLED` |
| Xóa đơn `PENDING` / `SHIPPING` | Cộng trả kho |
| Xóa đơn `DELIVERED` / `CANCELLED` | Không đổi (hàng đã giao / đã trả trước đó) |

Hai admin cùng bấm "Hủy" một lúc thì sao? Transaction bắt đầu bằng `SELECT * FROM "Orders" WHERE "Id" = @id FOR UPDATE`. Người thứ hai phải chờ người thứ nhất commit, sau đó mới đọc trạng thái (lúc này đã là `CANCELLED`) nên không cộng kho lần nữa.

### 2.3. Admin sửa sản phẩm: khoá lạc quan bằng `xmin`

`Product.Version` có `[Timestamp]` và kiểu `uint`. Npgsql ánh xạ thuộc tính này vào cột hệ thống `xmin`, vốn đã có sẵn trên mọi dòng và tự đổi mỗi lần dòng bị UPDATE, nên **không cần thêm cột**.

Kịch bản lỗi nếu không có cơ chế này:
1. Admin mở form sửa áo khi kho còn 8.
2. Khách mua 1 cái, kho còn 7.
3. Admin bấm Lưu (chỉ đổi giá), form gửi `stock = 8` lên, kho bị ghi đè lại thành 8. Đây là lỗi **lost update**.

Có `xmin` thì:
- Form gửi kèm `version` lúc mở. EF sinh câu `UPDATE … WHERE "Id" = @id AND xmin = @version`. Không khớp dòng nào → `DbUpdateConcurrencyException` → API trả **409** kèm số liệu mới nhất.
- Trang admin giữ lại phần admin đang sửa, chỉ nạp lại tồn kho, đã bán và version mới. Admin kiểm tra rồi lưu lại.

## 3. Phía giao diện

- **Shop:**
  - Thẻ sản phẩm hết hàng hiện nhãn "Hết hàng", ảnh mờ, không có nút thêm nhanh.
  - Trang chi tiết hiện "Còn hàng (N)", "Chỉ còn N" hoặc "Hết hàng". Nút "+" và nút "Thêm vào giỏ" không cho vượt quá số còn lại, tính cả số đã có trong giỏ ở mọi size.
  - Giỏ hàng báo dòng nào vượt quá tồn kho (ví dụ người khác vừa mua mất) và khoá nút thanh toán.
  - Trang thanh toán tải lại tồn kho mới nhất để kiểm tra. Nếu server vẫn trả 409 thì đánh dấu đúng dòng thiếu hàng và tải lại tồn kho cho cả shop.
- **Admin:**
  - Bảng có cột "Tồn kho" ("Hết hàng" màu đỏ, "Còn N" màu vàng khi ≤ 5) và tuỳ chọn sắp xếp "Tồn kho ít nhất".
  - Form sửa có ô "Tồn kho*".

Giao diện chỉ chặn sớm cho dễ dùng. **Server mới là nơi quyết định**: mọi kiểm tra đều được làm lại trong `OrdersController`.

## 4. Cập nhật database

```bash
cd EcommerceApi
dotnet ef database update
```

Migration `20261201094650_AddProductStock` gồm:
- `Products.Stock` (integer, mặc định 0) cùng ràng buộc `CK_Products_Stock_NonNegative`.
- Sản phẩm **đã có sẵn** trong DB được đặt `Stock = 50`, để shop không bị "hết hàng" toàn bộ sau khi nâng cấp. Admin chỉnh lại số thật sau.
- `OrderItems.Size` / `OrderItems.Color` (thêm bằng `ADD COLUMN IF NOT EXISTS`). Hai cột này có trong model từ đầu nhưng migration `InitialCreate` bị thiếu.
- Không tạo cột `xmin`, vì Npgsql tự bỏ qua cột hệ thống.

Dữ liệu mẫu (`GET /api/seed` khi DB trống, hoặc `POST /api/seed/reset` bằng tài khoản admin): mỗi sản phẩm có từ 15 đến 50 cái. Riêng **"Áo Khoác Lông Cừu Xanh Navy" còn đúng 1** (để thử hai người cùng mua) và **"Áo Polo Phối Màu Trắng Xám" = 0** (hết hàng).

## 5. Kết quả kiểm thử

Chạy trên **PostgreSQL 18 thật**. EF InMemory không hỗ trợ `ExecuteUpdate`, transaction, `FOR UPDATE` hay `xmin`, nên không dùng được cho các test này. API được dựng đầy đủ (JWT, controller thật) và gọi qua HTTP: **60/60 test đạt** (sau khi thêm migration CleanUpSchema, xem README_CSDL.md). Trong đó có 17 test về tồn kho:

| Kiểm tra | Kết quả |
|---|---|
| Đặt sản phẩm hết hàng | 409 "… đã hết hàng" |
| Đặt 2 khi còn 1; tách 2 dòng size M + L khi còn 1 | 409, kho không đổi |
| Đơn 2 sản phẩm, 1 món hết hàng | 409, món còn lại **không** bị trừ (rollback) |
| Đặt 3 cái | Kho 43 → 40, đã bán 280 → 283 |
| Hủy → hủy lần 2 → mở lại | Kho 40 → 43 → 43 → 40 |
| **10 request "Hủy" cùng lúc** | Kho chỉ cộng 3 **một lần** (43) |
| Mở lại đơn (cần 3) khi kho còn 2 | 409, đơn vẫn `CANCELLED` |
| Xóa đơn `PENDING` / `DELIVERED` | Trả kho / không trả |
| Admin lưu form cũ sau khi khách vừa mua | 409, kho giữ đúng 7 (không bị ghi đè) |
| **30 khách cùng đặt món cuối cùng, lặp 5 vòng** | Mỗi vòng: **1 thành công, 29 nhận 409**, kho = 0 |
| **30 đơn (áo + quần, thứ tự ngược nhau) khi mỗi món còn 10** | **10 thành công, 20 nhận 409**, không deadlock, không lỗi 500 |

**Đối chứng:** tạm bỏ điều kiện `AND "Stock" >= @q` rồi chạy lại cùng bài test 30 người. Mỗi vòng có từ 9 đến 29 request (tuỳ vòng) cùng lọt qua bước kiểm tra sớm và đi tới câu UPDATE. Điều này chứng minh các request thực sự chạy song song. Lúc đó chỉ còn ràng buộc `CHECK (Stock >= 0)` chặn được bán vượt, nhưng khách nhận **lỗi 500** thay vì thông báo "hết hàng". Có điều kiện trong UPDATE thì cả 29 người đều nhận 409 rõ ràng.

## 6. Giới hạn / hướng mở rộng

- Tồn kho đang tính **theo sản phẩm**, chưa tách theo từng size/màu. Muốn tách thì thêm bảng `ProductVariants(ProductId, Size, Color, Stock)` và áp dụng nguyên cách trừ kho ở trên cho từng biến thể.
- Chưa có "giữ hàng" khi khách đang ở bước thanh toán (reservation có thời hạn). Hiện tại hàng chỉ bị trừ khi bấm "Đặt hàng".

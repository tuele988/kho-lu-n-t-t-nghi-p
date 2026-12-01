# Trang Tổng quan (báo cáo nhanh cho admin)

Khi vào trang quản trị, trang đầu tiên là **Tổng quan**. Trang trả lời nhanh các câu hỏi: kỳ này bán được bao nhiêu, có bao nhiêu đơn đang chờ xử lý, trong kho còn bao nhiêu hàng và đáng bao nhiêu tiền, mặt hàng nào sắp hết.

- API: `GET /api/admin/stats/overview?days=7|30|90` (chỉ admin), file `Controllers/StatsController.cs`.
- Giao diện: `tech-zone-shop/src/admin/overview/OverviewPage.jsx`, biểu đồ `RevenueChart.jsx`, gọi API qua `src/data/stats.js`.

## 1. Bố cục

| Khối | Nội dung | Theo kỳ? |
|---|---|---|
| Bộ lọc | 7 / 30 / 90 ngày (tính theo ngày Việt Nam, gồm cả hôm nay) | Áp cho mọi khối "theo kỳ" |
| Doanh thu | Tổng tiền đơn không bị hủy; % so với kỳ trước; phần đã giao xong | Có |
| Đơn hàng | Số đơn trong kỳ, % so với kỳ trước; số đơn **đang chờ xử lý** (bấm để sang trang Đơn hàng) | Có (riêng số chờ xử lý tính mọi thời điểm) |
| Sản phẩm đã bán | Tổng số lượng trong các đơn không bị hủy, % so với kỳ trước | Có |
| Tồn kho hiện tại | Tổng số lượng còn, giá trị tồn, số sản phẩm hết hàng / sắp hết | Không: số liệu lúc xem |
| Doanh thu theo ngày | Biểu đồ cột, rê chuột (hoặc Tab bằng bàn phím) vào cột để xem số tiền + số đơn của ngày đó | Có |
| Đơn hàng theo trạng thái | Chờ xử lý / Đang giao / Đã giao / Đã hủy, kèm đánh giá trung bình của khách | Có |
| Bán chạy nhất | Top 5 theo số lượng bán, kèm doanh thu và tồn kho hiện tại của từng mặt hàng | Có |
| Cần nhập thêm hàng | Sản phẩm hết hàng hoặc còn ≤ 5 cái | Không |
| Tồn kho theo danh mục | Số sản phẩm, số lượng tồn, giá trị tồn, số mặt hàng hết của từng danh mục | Không |

## 2. Cách tính từng chỉ số

| Chỉ số | Công thức |
|---|---|
| Doanh thu | `SUM(Orders.TotalAmount)` với `Status <> 'CANCELLED'` và `CreatedAt` trong kỳ. Đơn chờ xử lý và đang giao cũng được tính, vì đã chốt bán |
| Đã giao xong | Như trên nhưng chỉ lấy `Status = 'DELIVERED'` (tiền đã chắc chắn thu được) |
| Kỳ trước | Khoảng thời gian dài bằng kỳ đang xem, nằm ngay trước đó. Kỳ trước bằng 0 thì không hiện % |
| Sản phẩm đã bán | `SUM(OrderItems.Quantity)` của các đơn không bị hủy trong kỳ. Tính **từ đơn hàng thật**, không dùng cột `TotalSold` (cột đó có thể chứa số admin nhập tay hoặc số của dữ liệu mẫu) |
| Bán chạy nhất | Nhóm dòng đơn theo `ProductId` + `ProductName` (tên lưu lúc mua), sắp theo số lượng. Sản phẩm đã bị xóa vẫn được tính |
| Doanh thu mặt hàng | `SUM(OrderItems.Price × Quantity)`, dùng đơn giá lúc mua |
| Tồn kho | `SUM(Products.Stock)` |
| Giá trị tồn | `SUM(Stock × Price)`, theo giá bán hiện tại. Dùng kiểu `long` để không tràn `int` |
| Sắp hết | `0 < Stock ≤ 5`; hết hàng là `Stock ≤ 0` |

Nhóm theo ngày dùng **giờ Việt Nam (UTC+7)**: đơn đặt lúc 23:30 ngày 01/12 (giờ VN) được tính vào ngày 01/12, dù trong DB thời gian lưu theo UTC là 16:30 ngày 01/12. Cách làm: lấy các đơn của hai kỳ (chỉ 4 cột), rồi nhóm theo ngày ở C#. Với quy mô shop của đồ án, cách này đủ nhanh và dễ kiểm chứng. Nếu dữ liệu lớn thì chuyển việc nhóm xuống SQL (`date_trunc('day', "CreatedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')`).

## 3. Kiểm thử

Bộ test API (PostgreSQL thật) gọi `/overview` với 7, 30 và 90 ngày. Kết quả được so với số liệu **tự tính lại** từ `GET /api/orders` và `GET /api/admin/products`: doanh thu, phần đã giao, kỳ trước, số đơn, số đã bán, tổng các cột của biểu đồ ngày, tồn kho, giá trị tồn, số hết hàng / sắp hết, top bán chạy, số đơn chờ xử lý.

Test chạy hai lần: ngay sau khi seed, và sau khi đã có hơn 20 đơn (gồm đơn bị hủy và sản phẩm đã bị xóa). Ngoài ra còn kiểm tra khách gọi API thì bị 403, và tham số `days` không hợp lệ thì trả 400.

Toàn bộ bộ test: **78/78 đạt**.

## 4. Thiết kế biểu đồ

- Doanh thu theo ngày chỉ có một chuỗi số liệu, nên dùng **một màu** (indigo, đã kiểm tra tương phản trên nền trắng) và không cần chú thích; tiêu đề đã nói rõ biểu đồ vẽ gì.
- Cột rộng tối đa 24px, bo tròn 4px ở đầu cột, vuông ở đáy. Lưới ngang mảnh; trục Y chia theo bước tròn (500k, 1tr, 1,5tr…).
- Rê chuột hoặc dùng phím Tab vào cột thì hiện tooltip (số tiền đậm, ngày + số đơn nhạt). Vùng bắt chuột rộng bằng cả cột dọc, không chỉ phần thanh màu.
- Kèm một bảng số liệu ẩn cho trình đọc màn hình, để biểu đồ không phải cách duy nhất đọc được số.
- Màu của trạng thái đơn luôn đi kèm icon và chữ, không dùng màu một mình để phân biệt.

# Thông báo realtime khi có đơn hàng mới

Khi khách đặt hàng thành công, mọi admin đang mở trang quản trị nhận thông báo **ngay lập tức**, không cần tải lại trang. Thông báo đi qua SignalR (WebSocket), dùng chung hạ tầng với khung chat.

## 1. Luồng hoạt động

```mermaid
sequenceDiagram
    participant K as Khách (shop)
    participant API as OrdersController
    participant DB as PostgreSQL
    participant Hub as AdminHub (/adminHub)
    participant A as Trình duyệt admin

    A->>Hub: Kết nối (JWT role admin qua ?access_token=)
    Hub-->>A: Vào nhóm "AdminNotifications"
    K->>API: POST /api/orders
    API->>DB: Trừ kho + lưu đơn (transaction)
    API->>DB: COMMIT
    API->>Hub: SendAsync("OrderCreated", thông báo)
    Hub-->>A: OrderCreated (mã đơn, người nhận, tổng tiền, cảnh báo tồn kho)
    A->>A: Chuông +1, thẻ nổi, tiếng "ting", tải lại danh sách đơn / số liệu tổng quan
```

- Thông báo chỉ gửi **sau khi commit**. Đơn bị từ chối (hết hàng) hoặc bị rollback thì không có thông báo.
- Gửi thông báo lỗi (ví dụ không có admin nào online) chỉ ghi log, **không làm hỏng đơn** của khách.
- Kênh `/adminHub` có `[Authorize(Roles = "admin")]`: tài khoản khách hoặc không có token thì không kết nối được, nên không ai nghe lén được thông tin đơn hàng.
- Hub tách riêng khỏi `ChatHub`, nên admin nhận thông báo ở mọi trang, kể cả khi không mở khung chat.

## 2. Nội dung thông báo (`NewOrderNotification`)

| Trường | Ý nghĩa |
|---|---|
| `orderId`, `code` | Id đơn và mã ngắn (8 ký tự đầu, ví dụ `#EA8E721E`) |
| `receiverName`, `userName` | Người nhận hàng và tài khoản đặt |
| `totalAmount`, `itemCount` | Tổng tiền, tổng số sản phẩm |
| `firstItemName`, `firstItemImg` | Sản phẩm đầu tiên, dùng để hiện ảnh trên thẻ nổi |
| `lowStock` | Sản phẩm trong đơn **vừa rơi xuống ≤ 5 cái hoặc hết hàng** sau khi trừ kho, để admin nhập thêm |

## 3. Trên trang quản trị

| Thành phần | Hành vi |
|---|---|
| Chuông trên header | Số thông báo chưa đọc. Bấm để xem danh sách 30 thông báo gần nhất; chấm xanh "Realtime" cho biết đang kết nối. Mất kết nối thì chuông chuyển sang biểu tượng gạch chéo và tự kết nối lại (0 s, 2 s, 5 s, 10 s, 30 s) |
| Thẻ nổi góc phải | Hiện tối đa 3 thẻ, tự ẩn sau 8 giây (rê chuột vào thì giữ lại). Nút "Xem đơn" mở thẳng chi tiết đơn đó |
| Âm báo | Tiếng "ting" ngắn tạo bằng Web Audio, không cần file âm thanh. Bật/tắt trong danh sách chuông; lựa chọn được nhớ trong trình duyệt |
| Tiêu đề tab | `(2) Quản trị shop`: nhìn tab trình duyệt cũng biết có đơn mới |
| Trang Đơn hàng | Tự tải lại ngầm (bảng không nháy "Đang tải"). Đơn chưa xem có nhãn **MỚI** và nền xanh nhạt |
| Trang Tổng quan | Tự tải lại số liệu doanh thu / đơn / tồn kho |

Code:
- Backend: `SignalR/AdminHub.cs`, `OrdersController.NotifyAdminsAsync`; `Program.cs` map `/adminHub` và nhận token qua query string.
- Frontend: `src/data/adminHub.js` (kết nối + âm báo), `src/admin/components/Notifications.jsx` (chuông, thẻ nổi); trạng thái giữ ở `AdminApp.jsx`.

## 4. Kiểm thử

Bộ test chạy API thật trên PostgreSQL, với **client SignalR thật** đóng vai trình duyệt admin:

| Kiểm tra | Kết quả |
|---|---|
| Tài khoản khách / không token kết nối `/adminHub` | Bị từ chối |
| Khách đặt hàng → admin nhận `OrderCreated` | Nhận sau khoảng 120 ms |
| Hai admin cùng mở trang | Cả hai đều nhận |
| Nội dung khớp đơn vừa tạo (mã, tổng tiền, số lượng, tên sản phẩm, tài khoản) | Đúng |
| Đơn bị từ chối vì hết hàng | Không có thông báo |
| Mua hết 4 cái cuối | Thông báo kèm cảnh báo "vừa hết hàng" |
| Không admin nào online | Khách vẫn đặt hàng thành công |

Toàn bộ bộ test API: **87/87 đạt**.

## 5. Giới hạn

- Thông báo chỉ giữ trong bộ nhớ trình duyệt. Admin đóng trang rồi mở lại thì danh sách chuông trống; đơn đặt lúc đó vẫn thấy ở trang Đơn hàng và ô "đơn đang chờ xử lý" của trang Tổng quan. Muốn giữ lịch sử thông báo thì thêm bảng `Notifications` trong DB.
- Chạy nhiều máy chủ backend cùng lúc thì cần SignalR backplane (Redis), để thông báo từ máy này tới được admin đang nối vào máy khác.

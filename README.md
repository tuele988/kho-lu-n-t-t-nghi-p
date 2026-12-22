# Stylezone – Shop thời trang có chatbot AI (ML.NET)

Đồ án tốt nghiệp: website bán quần áo, trọng tâm là **chatbot chăm sóc khách hàng dùng ML.NET** (phân loại ý định câu hỏi tiếng Việt, trả lời bằng dữ liệu thật của shop, chuyển cho nhân viên khi không chắc chắn, và học thêm từ chat thật).

| Phần | Công nghệ | Thư mục |
|---|---|---|
| Backend API | ASP.NET Core (.NET 10), EF Core + PostgreSQL, JWT, SignalR, ML.NET | `EcommerceApi/` |
| Frontend (shop + trang quản trị) | React 19 + Vite, Tailwind CSS, Three.js, MediaPipe | `tech-zone-shop/` |
| Kiểm thử tích hợp | xUnit + WebApplicationFactory, PostgreSQL thật, SignalR client thật | `EcommerceApi.Tests/` |

## 1. Chức năng

**Khách hàng (shop)**
- Xem sản phẩm theo danh mục, tìm kiếm (gõ không dấu cũng được), xem tồn kho ("Còn N", "Hết hàng").
- Giỏ hàng, đặt hàng (giới hạn theo tồn kho), **Đơn hàng của tôi** (theo dõi trạng thái, tự hủy đơn đang chờ xử lý).
- **Chatbot AI**: hỏi giá, size theo chiều cao / cân nặng, phí ship, tra cứu đơn… Bot trả lời kèm thẻ sản phẩm / đơn hàng.
- **Phòng thử đồ ảo**: mô hình 3D theo số đo, ghép áo / quần lên ảnh của khách (chạy trong trình duyệt).
- Đánh giá sản phẩm (1–5 sao).

**Quản trị**
- **Tổng quan**: doanh thu, đơn hàng, đã bán (so với kỳ trước), biểu đồ theo ngày, top bán chạy, sản phẩm cần nhập thêm, tồn kho theo danh mục.
- Quản lý sản phẩm (tồn kho), đơn hàng (đổi trạng thái ngay trên bảng), đánh giá.
- **Thông báo realtime** khi có đơn mới / khách hủy đơn (chuông, thẻ nổi, âm báo).
- Chat trực tiếp với khách (nhận lại cuộc trò chuyện từ bot).
- **Huấn luyện chatbot**: xem câu bot không chắc chắn, gán lại ý định đúng, train lại mô hình và so sánh chỉ số trước / sau.

## 2. Cài đặt và chạy

### Yêu cầu
- .NET SDK 10, Node.js 20+, PostgreSQL 14+
- Công cụ EF Core: `dotnet tool install --global dotnet-ef`

### Bước 1 – Cấu hình backend
Sửa `EcommerceApi/appsettings.json` cho đúng máy của bạn (hoặc dùng User Secrets để không lưu mật khẩu trong code):

```bash
cd EcommerceApi
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=fashionstore;Username=postgres;Password=<mật khẩu>"
dotnet user-secrets set "Jwt:Secret" "<chuỗi ngẫu nhiên dài ít nhất 32 ký tự>"
```

| Khoá | Ý nghĩa |
|---|---|
| `ConnectionStrings:DefaultConnection` | Chuỗi kết nối PostgreSQL |
| `Jwt:Secret` | Khoá ký token đăng nhập (≥ 32 ký tự, **giữ bí mật**: ai có khoá này tự tạo được token admin) |
| `Chatbot:ConfidenceThreshold` | Ngưỡng độ tin cậy, dưới ngưỡng thì bot chuyển cho nhân viên (mặc định 0.5) |

### Bước 2 – Tạo database
```bash
cd EcommerceApi
dotnet ef database update
```
Lệnh này chạy lần lượt các migration: `InitialCreate` → `AddProductStock` → `CleanUpSchema` → `AddChatMessages` → `OneReviewPerProduct`. DB đã có dữ liệu cũng nâng cấp được (migration tự chuẩn hoá dữ liệu cũ, xem `EcommerceApi/README_CSDL.md`).

### Bước 3 – Chạy backend
Mở `EcommerceApi.slnx` bằng Visual Studio và chạy profile **IIS Express** (https://localhost:44361), hoặc:
```bash
cd EcommerceApi
dotnet run --launch-profile https    # https://localhost:7046
```
Lần chạy đầu, backend tự train mô hình chatbot từ `Chatbot/Data/intents.tsv` (khoảng 10 giây).

### Bước 4 – Dữ liệu mẫu
Mở trình duyệt: `https://localhost:44361/api/seed` (chỉ có ở môi trường Development). Lệnh này chỉ **thêm** dữ liệu khi DB còn trống. Muốn xoá dữ liệu shop cũ và tạo lại thì gọi `POST /api/seed/reset` bằng token admin (xoá dữ liệu không cho làm bằng GET, để trang web lạ không xoá được).
Dữ liệu mẫu gồm 30 sản phẩm khớp ảnh trong `tech-zone-shop/public/img`, 5 đơn đủ 4 trạng thái, 10 đánh giá, và các tài khoản:

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Admin | `admin@gmail.com` | `admin123` |
| Khách | `user@gmail.com` | `123456` |
| Khách | `user2@gmail.com` | `123456` |

### Bước 5 – Chạy frontend
```bash
cd tech-zone-shop
npm install
npm run dev        # http://localhost:5173  (trang quản trị: http://localhost:5173/admin/login)
```
Backend không chạy ở `https://localhost:44361` thì sửa `VITE_API_URL` trong `tech-zone-shop/.env` (ví dụ `https://localhost:7046`). Toàn bộ frontend đọc địa chỉ backend từ một chỗ duy nhất là `src/config.js`.

## 3. Kiểm thử

Bộ test dựng **chính backend thật** (`Program.cs`) trên một PostgreSQL riêng, rồi gọi API qua HTTP và SignalR như trình duyệt:

```bash
# Tên database bắt buộc có chữ "test": bộ test sẽ XOÁ SẠCH database này rồi tạo lại bằng migration
set TEST_DB_CONNECTION=Host=localhost;Port=5432;Database=ecommerce_test;Username=postgres;Password=<mật khẩu>
dotnet test EcommerceApi.Tests --logger "console;verbosity=detailed"
```
(PowerShell: `$env:TEST_DB_CONNECTION="..."`; macOS / Linux: `export TEST_DB_CONNECTION="..."`)

| Nhóm | Nội dung chính |
|---|---|
| 1 | Seed, đăng ký / đăng nhập, phân quyền đơn hàng, chống sửa giá từ client, bình luận |
| 2 | Tồn kho: hết hàng không bán được; **30 người cùng mua món cuối cùng** (5 vòng): đúng 1 người mua được |
| 3 | Thiết kế CSDL: người nhận, lưu tên / ảnh lúc mua, xóa sản phẩm vẫn giữ đơn cũ, ràng buộc dữ liệu |
| 4 | Số liệu trang Tổng quan khớp với số tự tính lại |
| 5 | Thông báo realtime đơn mới (2 admin cùng nhận, khách không nghe lén được) |
| 6 | Đơn hàng của tôi, khách tự hủy đơn, **khách hủy + admin giao cùng lúc** |
| 7 | Chatbot học từ chat thật: lưu lịch sử, gán nhãn, train lại, mô hình sửa đúng câu đã đoán sai |
| 8 | Các lỗi đã sửa sau rà soát: chatbot khớp nhầm tên ("rẻ nhất" ≠ "Nhạt", "tui" ≠ "Túi"), đọc nhầm size thành giá, trả lời sale; API sản phẩm nhận dữ liệu sai; đăng ký bấm đúp; một khách đánh giá nhiều lần |
| – | `ProductQueryParserTests`: đọc khoảng giá / size trong câu hỏi (12 trường hợp, không cần DB) |

Kết quả gần nhất: **20/20 test đạt** (8 nhóm tích hợp với 108 kiểm tra, cộng 12 test phần đọc giá).

## 4. Tài liệu chi tiết (dùng cho báo cáo)

| Tài liệu | Nội dung |
|---|---|
| [`TAI_LIEU_HOC.md`](TAI_LIEU_HOC.md) | **Bắt đầu từ đây**: các công nghệ dùng trong đồ án, kiến thức AI từ cơ bản (túi từ, softmax, đánh giá), bài tập tự làm, câu hỏi tự kiểm tra |
| [`CAU_HOI_BAO_VE.md`](CAU_HOI_BAO_VE.md) | Câu hỏi hội đồng hay hỏi kèm gợi ý trả lời, để tập trước khi bảo vệ |
| [`KICH_BAN_DEMO.md`](KICH_BAN_DEMO.md) | Kịch bản demo khoảng 10 phút khi báo cáo: gõ câu gì, bấm đâu, nói gì, xử lý sự cố |
| [`EcommerceApi/Chatbot/README.md`](EcommerceApi/Chatbot/README.md) | Dữ liệu, các bước train, đánh giá (CV, tập độc lập), so sánh thuật toán, ablation, học từ chat thật; **mục 9: phân tích cốt lõi phần huấn luyện** (để trình bày / bảo vệ) |
| [`EcommerceApi/README_TON_KHO.md`](EcommerceApi/README_TON_KHO.md) | Tồn kho, xử lý nhiều người mua cùng lúc (UPDATE có điều kiện, FOR UPDATE, xmin) |
| [`EcommerceApi/README_CSDL.md`](EcommerceApi/README_CSDL.md) | Sơ đồ quan hệ, ràng buộc, các chỗ đã sửa trong thiết kế CSDL |
| [`EcommerceApi/README_THONG_KE.md`](EcommerceApi/README_THONG_KE.md) | Cách tính các chỉ số trang Tổng quan |
| [`EcommerceApi/README_THONG_BAO.md`](EcommerceApi/README_THONG_BAO.md) | Thông báo realtime bằng SignalR |
| [`tech-zone-shop/src/tryon/README.md`](tech-zone-shop/src/tryon/README.md) | Phòng thử đồ ảo |

## 5. Cấu trúc thư mục

```
EcommerceApi/            Backend
  Chatbot/               ML.NET: chuẩn hoá tiếng Việt, phân loại ý định, trả lời, dữ liệu train (Data/)
  Controllers/           API: Auth, Products, Orders, Comments, Stats, Chatbot, TryOn, Seed
  SignalR/               ChatHub (chat khách – bot – admin), AdminHub (thông báo realtime)
  Models/, Data/         Entity + DbContext (ràng buộc, quan hệ)
  Migrations/            Migration EF Core
  Sizing/                Gợi ý size theo chiều cao / cân nặng
EcommerceApi.Tests/      Kiểm thử tích hợp (xUnit)
tech-zone-shop/          Frontend
  src/admin/             Trang quản trị (tổng quan, sản phẩm, đơn hàng, đánh giá, huấn luyện chatbot)
  src/chatui/            Khung chat của khách và admin
  src/tryon/             Phòng thử đồ ảo
  src/data/              Gọi API (config.js: địa chỉ backend)
```

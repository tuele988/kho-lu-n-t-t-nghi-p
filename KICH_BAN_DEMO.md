# Kịch bản demo khi báo cáo (khoảng 10 phút)

Người xem là thầy hướng dẫn và một người chấm. Mục tiêu của buổi demo là cho thấy ba điều:

1. Sản phẩm **chạy thật**.
2. Bot **hiểu câu tiếng Việt kiểu khách thật** (không dấu, viết tắt).
3. Bot **biết khi nào mình không chắc**, và **học thêm được** khi admin sửa.

| Cảnh | Nội dung | Thời gian |
|---|---|---|
| 1 | Giới thiệu shop | 1 phút |
| 2 | Bot trả lời bằng dữ liệu thật | 3 phút |
| 3 | Bot không chắc thì chuyển nhân viên | 1,5 phút |
| 4 | **Admin dạy lại bot** (cảnh quan trọng nhất) | 3 phút |
| 5 | Admin chat với khách và nhận thông báo đơn mới | 1 phút |
| 6 | Phòng thử đồ ảo (chỉ làm nếu còn thời gian) | 1 phút |
| | Kết | 30 giây |

> Mọi câu gõ trong kịch bản đã được **chạy thử trên mô hình thật** của đồ án. Phần trăm ghi bên cạnh là kết quả thật
> (xem [Phụ lục](#phụ-lục--kết-quả-chạy-thử-các-câu-demo)).

---

## 0. Chuẩn bị

### Hôm trước

- [ ] Chạy đủ PostgreSQL, backend (Visual Studio → **IIS Express**) và frontend (`npm run dev`) trên **đúng máy sẽ mang đi báo cáo**.
- [ ] Tập toàn bộ kịch bản ít nhất 2 lần, có bấm giờ.
- [ ] **Quay video màn hình** một lần tập trơn tru. Máy hỏng hay mạng lỗi lúc báo cáo thì mở video này.
- [ ] Sau khi tập xong, **trả mô hình về như cũ** (xem [mục 8](#8-sau-mỗi-lần-tập-trả-mô-hình-về-như-cũ)). Nếu không,
      cảnh 4 hôm báo cáo sẽ không còn tác dụng, vì bot đã học câu đó từ lúc tập.

### 30 phút trước khi báo cáo

- [ ] Mở backend, chờ log báo đã nạp mô hình. Mở frontend.
- [ ] Mở **2 cửa sổ trình duyệt** đặt cạnh nhau:

| Cửa sổ | Mở trang | Đăng nhập |
|---|---|---|
| **A – Admin** (Chrome thường) | `http://localhost:5173/admin/login` | `admin@gmail.com` / `admin123` |
| **B – Khách** (Chrome **ẩn danh**) | `http://localhost:5173` | `user@gmail.com` / `123456` |

  Phải dùng cửa sổ ẩn danh cho khách để hai tài khoản không đè phiên đăng nhập của nhau.

- [ ] Phóng to chữ trình duyệt (Ctrl + dấu cộng) để người xem đọc được.
- [ ] Tắt thông báo Windows / Zalo, và tắt chế độ ngủ của máy.
- [ ] Mở sẵn file `EcommerceApi/Chatbot/README.md` mục 4 (bảng kết quả), phòng khi được hỏi số liệu.

---

## Cảnh 1 – Giới thiệu (1 phút)

**Làm:** ở cửa sổ B, lướt trang chủ shop, bấm vào một danh mục, mở một sản phẩm.

**Nói:**
> "Đề tài của em là website bán quần áo có chatbot chăm sóc khách hàng dùng ML.NET. AI ở đây làm một việc:
> đọc câu khách hỏi và phân loại vào 1 trong 13 ý định, như hỏi giá, phí ship, tra đơn. Biết ý định rồi, hệ thống lấy dữ
> liệu thật trong database để trả lời. Em xin demo trực tiếp."

---

## Cảnh 2 – Bot trả lời bằng dữ liệu thật (3 phút)

**Làm:** ở cửa sổ B, bấm nút chat tròn ở góc phải dưới ("Mở chat hỗ trợ"). Gõ lần lượt các câu dưới đây.

| # | Gõ | Bot hiểu (độ tin cậy) | Màn hình hiện | Nói |
|---|---|---|---|---|
| 1 | `xin chào` | Chào hỏi (99 %) | Lời chào, giới thiệu bot hỗ trợ được gì | — |
| 2 | `quần jean giá bao nhiêu` | Hỏi giá (100 %) | Thẻ các mẫu quần jean **có giá thật** | "Giá lấy trực tiếp từ database, không viết sẵn trong code." |
| 3 | `gia bn` | Hỏi giá (100 %) | Bot vẫn hiểu là hỏi giá | "**Gõ không dấu, viết tắt** bot vẫn hiểu. Em có bước chuẩn hoá tiếng Việt: bỏ dấu, đổi 'bn' thành 'bao nhiêu'." |
| 4 | `có áo khoác nào dưới 400k không` | Tìm sản phẩm (94 %) | Các áo khoác giá dưới 400.000đ | "Bot còn tách được điều kiện giá trong câu." |
| 5 | `toi cao 1m70 nang 65kg mac size gi` | Hỏi size (97 %) | Gợi ý size theo chiều cao, cân nặng | — |
| 6 | `ship mất mấy ngày` | Phí ship (99 %) | Chính sách giao hàng | — |
| 7 | `don cua minh giao chua` | Tra cứu đơn (92 %) | **Thẻ 3 đơn của tài khoản này**, kèm trạng thái | "Bot biết khách nào đang hỏi nhờ tài khoản đăng nhập, và chỉ hiện đơn của chính khách đó." |

Ở câu 3, bạn có thể **chuyển sang cửa sổ A**, bấm nút chat của admin ("Mở chat quản trị"), mở cuộc trò chuyện của
**Nguyễn Văn A**. Dưới mỗi câu bot trả lời có dòng nhỏ `Ý định: hoi_gia · 100%`.

**Nói:**
> "Phía admin thấy được bot hiểu câu hỏi là gì và chắc chắn bao nhiêu phần trăm."

---

## Cảnh 3 – Bot biết mình không chắc (1,5 phút)

**Làm:** ở cửa sổ B, gõ:

| # | Gõ | Bot hiểu | Màn hình hiện |
|---|---|---|---|
| 8 | `shop có chi nhánh ở Đà Nẵng không` | (28 %) dưới ngưỡng 50 % | "Mình đã chuyển câu hỏi của bạn tới nhân viên CSKH…" |
| 9 | `tôi muốn hủy đơn` | Hủy / đổi đơn (99 %) | Bot trả lời rồi **vẫn chuyển nhân viên** |

**Nói:**
> "AI luôn phải chọn 1 trong 13 ý định, kể cả khi không hiểu câu hỏi. Vì vậy em dùng độ tin cậy: dưới 50 % thì bot
> không trả lời bừa mà chuyển cho nhân viên. Câu này bot chỉ chắc 28 %, nên đã chuyển.
> Còn những việc như hủy đơn, khiếu nại thì dù bot chắc chắn, vẫn phải có người thật xử lý."

**Làm:** sang cửa sổ A, mở khung chat admin. Dòng dưới câu bot ghi `· đã chuyển cho nhân viên` (chữ màu cam).

⚠️ **Chưa trả lời khách ở bước này.** Admin trả lời khách nào thì bot **tạm im 10 phút** với khách đó, để không chen
ngang người thật. Nếu trả lời ngay, cảnh 4 bot sẽ không trả lời khách nữa. Phần admin trả lời để dành cho cảnh 5.

---

## Cảnh 4 – Admin dạy lại bot (3 phút) ⭐

Đây là cảnh **ấn tượng nhất**: cho thấy mô hình học được từ khách thật.

**Bước 1. Khách hỏi kiểu khó.** Ở cửa sổ B, gõ:

```
ship ra dao pq thi tinh bn tien vay shop
```

(Nghĩa là: "ship ra đảo Phú Quốc thì tính bao nhiêu tiền vậy shop".)

Bot hiểu **sai** thành *Hỏi giá* (53 %), nên hỏi lại khách muốn hỏi giá sản phẩm nào.

**Nói:**
> "Câu này viết tắt nhiều, lại có chữ 'bao nhiêu tiền', nên bot nhầm là hỏi giá sản phẩm. Trong thực tế khách
> sẽ hỏi rất nhiều câu kiểu này. Em làm chức năng để admin dạy lại bot."

**Bước 2. Admin gán nhãn.** Ở cửa sổ A:
1. Menu trái, bấm **Huấn luyện chatbot**.
2. Ở tab **Cần xem**, tìm câu vừa gõ. Bot đoán *Hỏi giá*, độ tin cậy khoảng 53 %.
3. Ở ô **Ý định đúng**, chọn **Phí ship**.

**Nói:**
> "Trang này tự lọc ra các câu bot không chắc: độ tin cậy dưới 70 %, hoặc đã chuyển nhân viên. Admin chỉ cần chọn
> ý định đúng."

**Bước 3. Train lại.** Bấm **Huấn luyện lại**, chờ khoảng 10–20 giây.

Màn hình hiện các chỉ số **trước và sau** khi train: độ chính xác 5-fold CV, Macro-F1, độ chính xác trên tập kiểm tra độc lập.

**Nói:**
> "Hệ thống train lại trên 1.497 câu cũ cộng câu admin vừa gán. Nó đánh giá lại bằng kiểm định chéo 5-fold rồi mới
> thay mô hình đang chạy. Các chỉ số trước và sau gần như không đổi, nghĩa là học thêm câu mới không làm bot kém đi ở
> các câu cũ."

**Bước 4. Khách hỏi lại.** Ở cửa sổ B, gõ lại đúng câu cũ:

```
ship ra dao pq thi tinh bn tien vay shop
```

Lần này bot hiểu đúng *Phí ship* (84 %) và trả lời chính sách vận chuyển.

**Điểm cộng (nên làm):** gõ một câu **khác** nhưng cùng ý, chưa từng được dạy:

```
ship ra phu quoc tinh bao nhieu tien
```

Trước khi dạy, bot hiểu câu này là *Hỏi giá* (73 %). Sau khi dạy, bot hiểu đúng *Phí ship* (59 %).

**Nói:**
> "Bot không chỉ nhớ đúng câu admin dạy, mà còn hiểu được câu tương tự nó chưa gặp."

---

## Cảnh 5 – Admin chat với khách, thông báo đơn mới (1 phút)

**Làm:**
1. Ở cửa sổ A, trong khung chat admin, mở cuộc trò chuyện của **Nguyễn Văn A** và trả lời câu hỏi chi nhánh ở cảnh 3,
   ví dụ: `Dạ hiện shop chỉ bán online, giao toàn quốc ạ`. Tin nhắn hiện **ngay** ở cửa sổ B.
2. Ở cửa sổ B, thêm một sản phẩm vào giỏ rồi đặt hàng. Cửa sổ A hiện **thông báo đơn mới** (chuông, thẻ nổi, âm báo).

**Nói:**
> "Chat và thông báo dùng SignalR nên hiện ngay, không cần tải lại trang. Khi admin đang chat với khách, bot tự im
> 10 phút để không chen ngang."

---

## Cảnh 6 – Phòng thử đồ ảo (1 phút, chỉ làm nếu còn thời gian)

**Làm:** ở cửa sổ B, mở một áo, bấm **Thử đồ ảo & tìm size**, nhập chiều cao, cân nặng.

**Nói:**
> "Đây là chức năng mở rộng: gợi ý size giống chatbot và hiển thị mô hình 3D theo số đo. Phần này dùng MediaPipe,
> không dùng ML.NET."

---

## Kết (30 giây)

**Nói:**
> "Tóm lại: bot hiểu câu tiếng Việt kiểu khách thật, độ chính xác 96,4 % khi kiểm định chéo. Không chắc thì chuyển
> nhân viên. Bot học thêm được từ chính câu hỏi của khách qua trang huấn luyện. Em xin cảm ơn thầy cô, em sẵn sàng
> trả lời câu hỏi."

Sau đó chuẩn bị trả lời câu hỏi theo [`TAI_LIEU_HOC.md`](TAI_LIEU_HOC.md) mục 7.

---

## 7. Khi có sự cố

| Sự cố | Xử lý |
|---|---|
| Bot không trả lời khách | Có thể admin vừa trả lời khách đó (bot im 10 phút). Dùng tài khoản `user2@gmail.com` (mở bằng trình duyệt khác, ví dụ Edge) |
| Cảnh 4: bot hiểu đúng ngay từ đầu | Bot đã học câu này từ lúc tập. Dùng **câu dự phòng** `ko co tien mat thi tra sao dc`: bot hiểu sai thành *Đổi trả* (80 %). Vì 80 % trên 70 % nên câu này **không** nằm ở tab *Cần xem*; tìm ở tab **Tất cả câu hỏi**, gán **Thanh toán**, train lại thì bot hiểu đúng (85 %) |
| Backend không chạy / lỗi database | Bình tĩnh nói "em xin phép mở video demo đã quay", rồi mở video |
| Chữ nhỏ, người xem không đọc được | Ctrl + dấu cộng để phóng to |
| Hỏi về số liệu | Mở `EcommerceApi/Chatbot/README.md` mục 4 |

---

## 8. Sau mỗi lần tập: trả mô hình về như cũ

Mỗi lần bấm **Huấn luyện lại**, mô hình mới **ghi đè** file `EcommerceApi/Chatbot/intent_model.zip`, và nhãn admin gán
được lưu trong database. Nếu không trả lại, hôm báo cáo bot đã biết câu ở cảnh 4.

1. Cửa sổ A → **Huấn luyện chatbot** → tab **Đã gán nhãn**.
2. Ở câu đã gán lúc tập, đổi ô *Ý định đúng* về **— Chưa gán —**.
3. Bấm **Huấn luyện lại**.
4. Kiểm tra: gõ lại `ship ra dao pq thi tinh bn tien vay shop`. Bot phải lại hiểu là *Hỏi giá* (khoảng 53 %).

Khi commit code, **không commit** file `intent_model.zip` đã bị đổi lúc tập. Muốn lấy lại bản gốc thì chạy:

```bash
git checkout -- EcommerceApi/Chatbot/intent_model.zip
```

---

## Phụ lục – Kết quả chạy thử các câu demo

Chạy trên `intent_model.zip` của repo (ngày 09/12/2026). Cột "Sau khi dạy" là sau khi train lại với **một** câu admin gán
nhãn, theo đúng code `IntentClassifier.Train`.

| Câu | Bot hiểu | Độ tin cậy | Sau khi dạy |
|---|---|---|---|
| xin chào | Chào hỏi | 99 % | |
| quần jean giá bao nhiêu | Hỏi giá | 100 % | |
| gia bn | Hỏi giá | 100 % | |
| có áo khoác nào dưới 400k không | Tìm sản phẩm | 94 % | |
| toi cao 1m70 nang 65kg mac size gi | Hỏi size | 97 % | |
| ship mất mấy ngày | Phí ship | 99 % | |
| don cua minh giao chua | Tra cứu đơn | 92 % | |
| shop có chi nhánh ở Đà Nẵng không | (chuyển nhân viên) | 28 % | |
| tôi muốn hủy đơn | Hủy / đổi đơn | 99 % | |
| ship ra dao pq thi tinh bn tien vay shop | Hỏi giá ❌ | 53 % | **Phí ship 84 %** ✅ |
| ship ra phu quoc tinh bao nhieu tien | Hỏi giá ❌ | 73 % | **Phí ship 59 %** ✅ |
| ko co tien mat thi tra sao dc (dự phòng) | Đổi trả ❌ | 80 % | **Thanh toán 85 %** ✅ (nếu gán câu này) |

Không nên dùng khi demo:
- `áo khoác dưới 400k`: bot chỉ chắc 50 %, sát ngưỡng.
- `áo này vải gì`: câu hỏi chất liệu xử lý bằng từ khoá, phải có tên sản phẩm cụ thể mới trả lời được.

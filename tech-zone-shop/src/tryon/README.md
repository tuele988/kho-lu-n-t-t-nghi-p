# Phòng thử đồ ảo (Virtual Try-on)

Khách mở trang chi tiết sản phẩm → bấm **"Thử đồ ảo & tìm size"** → nhập **chiều cao, cân nặng, giới tính**
(+ tải **ảnh toàn thân** nếu muốn) → hệ thống gợi ý size và hiển thị trang phục trên:

- **Mô hình 3D** dựng theo số đo của khách (xoay 360°, phóng to), mặt lấy từ ảnh khách tải lên;
- **Ảnh 2D** của chính khách: AI nhận dạng tư thế, dán áo / quần lên đúng vai, tay, hông, chân.

Trang phục dùng **chính ảnh sản phẩm của shop** (ảnh chụp trải phẳng trong `tech-zone-shop/img`): ảnh được tách nền
tự động rồi dán lên ảnh 2D và chiếu lên mô hình 3D, nên thấy đúng màu, hoạ tiết, bo sọc, nút, túi, logo của sản phẩm.
Sản phẩm không có ảnh / ảnh không phải dạng trải phẳng nền trơn → dùng màu sản phẩm thay thế.

Đổi size (M / L / XL…) thì quần áo trên hình nới rộng / bó lại và hiện độ vừa: *Chật – Hơi chật – Vừa – Hơi rộng – Rộng*.
Bấm **"Chọn size …"** để điền luôn size vào trang sản phẩm.

## Kiến trúc

```
ProductDetail.jsx ──(bấm nút, tải lười React.lazy)──► TryOnModal.jsx
   │                                                     │
   │   GET /api/tryon/size-advice?productId&height&weight│  (backend: TryOnController → SizeAdvisor)
   │                                                     ▼
   │                          { recommendedSize, message, bmi, fits: [{ size, diff, fit }] }
   │                                                     │
   │                 ┌───────────────────────────────────┴────────────────────────┐
   │                 ▼                                                            ▼
   │        Mannequin3D.jsx (Three.js)                                  PhotoTryOn.jsx (canvas 2D)
   │        body.js: số đo ← chiều cao/cân nặng/giới tính                pose.js: MediaPipe Pose → 33 khớp
   │        garment.js: kiểu áo/quần, màu, độ nới theo size              drawGarment2D.js: dán áo/quần theo khớp
   │                 ▲                                                            ▲
   │                 └──── garmentImage.js: ảnh sản phẩm (product.img) → tách nền ┘
   │                        texture (3D)                                 cutout (2D)
```

| File | Vai trò |
|---|---|
| `TryOnModal.jsx` | Cửa sổ thử đồ: form số đo, tải ảnh, gọi API gợi ý size, chọn size, chuyển tab 3D / 2D |
| `Mannequin3D.jsx` | Cảnh Three.js: người mẫu + trang phục, OrbitControls để xoay / phóng to |
| `body.js` | Ước lượng số đo cơ thể (mét) từ chiều cao, cân nặng, giới tính |
| `garment.js` | Danh mục → kiểu trang phục; màu sản phẩm (khi không dùng được ảnh); độ nới theo size |
| `garmentImage.js` | Tách áo / quần ra khỏi ảnh sản phẩm của shop (xoá nền + bóng đổ) |
| `pose.js` | Nạp MediaPipe Pose Landmarker, nhận dạng khớp, cắt vùng mặt |
| `drawGarment2D.js` | Vẽ áo / quần lên ảnh theo các khớp |
| `PhotoTryOn.jsx` | Hiển thị ảnh + trang phục, thanh chỉnh độ đậm, thông báo khi ảnh không đủ rõ |
| Backend `Sizing/SizeAdvisor.cs` | Quy đổi chiều cao / cân nặng → size, độ vừa từng size (dùng chung với chatbot) |
| Backend `Controllers/TryOnController.cs` | API `GET /api/tryon/size-advice` |

## 1. Gợi ý size (backend, `SizeAdvisor`)

Dùng chung với chatbot (ý định `hoi_size`) để hai nơi luôn tư vấn giống nhau.

- **Áo** (size chữ): S < 50 kg · M 50–59 · L 60–69 · XL 70–79 · XXL ≥ 80 kg; cao từ 1m78 lên thêm 1 size.
- **Quần** (số eo): 28 < 50 kg · 29 < 56 · 30 < 62 · 31 < 68 · 32 < 75 · 34.
- Chỉ chọn trong **size sản phẩm thật sự có** (đọc từ cột `Specs` của bảng `Products`); không có size mong muốn → size gần nhất.
- **Độ vừa từng size**: `diff = vị trí size đó − vị trí size phù hợp` → ≤ −2 *Chật*, −1 *Hơi chật*, 0 *Vừa*, +1 *Hơi rộng*, ≥ +2 *Rộng*.
- Kiểm tra đầu vào: chiều cao 120–220 cm, cân nặng 30–200 kg (cả frontend và backend).

Ví dụ `GET /api/tryon/size-advice?productId=…&height=170&weight=65` (hoodie size M, L, XL):

```json
{ "name": "Áo Khoác Hoodie Nỉ Bông", "category": "AoKhoac", "sizes": ["M","L","XL"], "bmi": 22.5,
  "recommendedSize": "L", "message": "bạn nên chọn size L",
  "fits": [ { "size": "M", "diff": -1, "fit": "Hơi chật" }, { "size": "L", "diff": 0, "fit": "Vừa" }, { "size": "XL", "diff": 1, "fit": "Hơi rộng" } ] }
```

## 2. Mô hình 3D (`body.js` + `Mannequin3D.jsx`)

**Số đo cơ thể** (`bodyShape`):

- Chiều dọc theo tỉ lệ chuẩn cơ thể người (~7,5 lần chiều cao đầu): mắt cá 4 %, gối 28,5 %, đáy chậu 47 %, eo 61 %,
  ngực 72 %, vai 81,5 %, cổ 86 % chiều cao.
- Chiều ngang co giãn theo **BMI** so với người cân đối (BMI 22): hệ số `w = (BMI / 22)^0.75`, giới hạn 0,72–1,6.
  Nữ: vai, ngực, eo hẹp hơn, hông rộng hơn. Độ sâu thân người = 0,7 bề ngang.

**Dựng hình (Three.js)**:

- Thân người, thân áo, phần hông quần: `LatheGeometry` – xoay mặt cắt (bán kính theo độ cao) quanh trục đứng rồi ép dẹt
  theo chiều sâu.
- Tay, chân, tay áo, ống quần: khúc trụ nối giữa các khớp (vai – khuỷu – cổ tay, hông – gối – mắt cá), tay dáng chữ A.
- Kiểu trang phục theo danh mục: áo thun (tay ngắn), sơ mi (tay dài + cổ áo), áo khoác (tay dài, dài hơn, khoá kéo),
  quần jean / tây (ống dài), quần short (tới trên gối).
- **Ảnh sản phẩm lên mô hình 3D** (`projectFront`): ảnh trang phục đã tách nền (mục 4) được *chiếu từ phía trước*
  lên áo / quần 3D – mỗi đỉnh của lưới lấy toạ độ ảnh theo vị trí ngang / dọc của nó trong khung bao trang phục.
  Ảnh của shop chụp thẳng mặt trước nên tay áo, cổ áo, bo sọc, nút, túi, logo rơi đúng chỗ; chỗ trống giữa thân và
  tay áo trong ảnh được tô màu chủ đạo của chính trang phục. Mặt sau dùng lại ảnh mặt trước.
- **Màu trang phục** (khi không dùng được ảnh): lấy từ tên sản phẩm ("Trắng", "Đen", "Xanh Đậm"…), không có thì màu
  mặc định theo danh mục.
- **Độ vừa**: trang phục rộng hơn cơ thể `ease = 0,05 + 0,04 × diff` (tối thiểu 0,02 để không xuyên vào người).
- **Mặt**: nếu khách tải ảnh, vùng mặt (cắt theo mũi và hai tai do MediaPipe tìm được) được gắn lên mặt người mẫu.
- Xoay / phóng to bằng `OrbitControls`; chỉ đặt lại góc nhìn khi đổi chiều cao (đổi size giữ nguyên góc đang xem).

## 3. Ảnh 2D (`pose.js` + `drawGarment2D.js`)

**Nhận dạng tư thế** bằng **MediaPipe Pose Landmarker** (Google), mô hình `pose_landmarker_lite`:

- Chạy **ngay trong trình duyệt** (WebAssembly) – ảnh **không gửi lên máy chủ**, bảo vệ quyền riêng tư của khách.
- Trả 33 khớp (toạ độ 0..1 + độ tin cậy). Dùng: 0 mũi, 7/8 tai, 11/12 vai, 13/14 khuỷu tay, 15/16 cổ tay,
  23/24 hông, 25/26 gối, 27/28 mắt cá.
- Thư viện + mô hình chỉ tải khi khách tải ảnh lên (lần đầu vài giây), tải từ CDN jsDelivr và Google Storage → cần Internet.

**Dán ảnh sản phẩm** (`drawPhoto`) – ảnh trang phục đã tách nền được đặt theo các khớp, xoay theo độ nghiêng của
đường vai / đường hông, rộng thêm theo độ vừa của size (`f = 1 + ease × 1,6`):

- Áo: từ cổ áo (trên đường vai 0,18 lần khoảng cách 2 vai) tới gấu áo (dưới hông 12 %, áo khoác 20 % chiều dài thân);
  bề ngang ảnh = 1,75 × khoảng cách 2 vai × f (tỉ lệ đo trên ảnh trải phẳng của shop, ảnh gồm cả 2 tay áo).
- Quần: từ cạp (trên khớp hông) tới mắt cá (quần dài) hoặc 90 % đường tới gối (short); bề ngang = 2,4 × khoảng cách
  2 khớp hông × f.
- Sản phẩm không có ảnh dùng được → vẽ hình áo / quần (đa giác nối vai – nách – hông, hoặc eo – gối – mắt cá) tô màu
  sản phẩm, đổ bóng hai bên cho có khối.
- Ảnh không thấy rõ khớp cần thiết (độ tin cậy < 0,5: vai + hông cho áo, hông + gối cho quần) → không vẽ, hướng dẫn
  khách chụp lại (đứng thẳng, nhìn thẳng, toàn thân).

## 4. Tách trang phục khỏi ảnh sản phẩm (`garmentImage.js`)

Ảnh sản phẩm của shop là ảnh **trải phẳng, chụp thẳng, nền xám nhạt đồng màu tuyệt đối (242, 242, 242)**. Các bước:

1. **Màu nền** = trung vị màu các điểm trên mép ảnh. Nếu < 90 % điểm mép giống màu nền → ảnh lifestyle (người mẫu,
   ngoài trời) → **không dùng**, quay về màu sản phẩm.
2. **Xoá nền**: loang (flood fill) từ mép ảnh qua các điểm lệch màu nền ≤ 4. Chỉ xoá vùng nền nối liền với mép, nên
   phần áo trắng nằm trong đường viền áo được giữ. Ngưỡng 4 được chọn bằng đo đạc: áo trắng chỉ lệch nền 2–8 đơn vị;
   ngưỡng 24 làm mất tới 90 % áo trắng (Ao_Polo_10), ngưỡng 4 giữ nguyên.
3. **Xoá bóng đổ**: ảnh có bóng xám tối dần đều (238 → ~170) dày ~20px bên trái / dưới trang phục. Loang tiếp từ nền
   qua các điểm "giống bóng": không màu (độ bão hoà ≤ 10), không sáng hơn nền, mỗi bước tối thêm ≤ 8, sâu tối đa 28px.
   Đồ xám nhạt / trắng cùng tông với bóng nên chỉ xoá 6px (xoá sâu hơn sẽ ăn vào vải, mép bị răng cưa).
4. **Viền mềm**: điểm sát nền có độ trong suốt theo độ lệch màu so với nền → không còn quầng xám quanh áo.
5. Cắt sát khung bao trang phục → `cutout` (2D); phủ lên màu chủ đạo → `texture` (3D).

Kết quả trên 30 ảnh trong `tech-zone-shop/img`: **27/27 ảnh trải phẳng tách sạch** (kể cả áo trắng, áo phối trắng),
**3/3 ảnh lifestyle được nhận ra và bỏ qua** (Ao_Khoac_4, 7, 9).

> Lưu ý: trình duyệt chỉ đọc được điểm ảnh của ảnh cùng domain với web (hoặc server ảnh cho phép CORS). Ảnh để trong
> thư mục của web hoặc server backend là được; ảnh link từ trang khác không cho phép CORS sẽ dùng màu thay thế.

## 5. Hiệu năng

Three.js + MediaPipe khá nặng nên được **tải lười**: `TryOnModal` là một file JS riêng (~148 KB gzip) chỉ tải khi bấm
nút; thư viện MediaPipe (~45 KB gzip + wasm + mô hình) chỉ tải khi khách tải ảnh. Trang chủ / trang sản phẩm không chậm thêm.

## 6. Hạn chế (nên nêu trong báo cáo)

- Đây là **mô phỏng minh hoạ** (vị trí, kiểu dáng, hoạ tiết, độ rộng), **không phải ảnh thử đồ chân thực**. Thử đồ chân
  thực (vải ôm theo dáng người, nếp gấp, tay áo cong theo tay) cần mô hình sinh ảnh như VITON-HD / IDM-VTON chạy trên GPU –
  ngoài phạm vi ứng dụng web + ML.NET; có thể là hướng phát triển.
- 2D: ảnh sản phẩm được dán phẳng (không uốn theo tay): tay áo trong ảnh trải phẳng xoè ra hai bên, còn tay người trong
  ảnh thường buông xuống, nên tay áo không trùng tay người.
- 3D: ảnh chiếu thẳng từ trước nên hai bên sườn bị kéo giãn, mặt sau dùng lại ảnh mặt trước.
- Số đo cơ thể **ước lượng** từ chiều cao / cân nặng theo tỉ lệ trung bình, chưa tính dáng người riêng (vai rộng, bụng…).
- Tách nền chỉ chạy với ảnh trải phẳng nền trơn; đồ xám nhạt / trắng còn bóng đổ rất nhạt quanh mép.
- Bảng quy đổi size là bảng chung, nên cập nhật theo bảng size thật của từng hãng.
- Nhận dạng tư thế cần ảnh rõ, đứng thẳng, và cần Internet để tải mô hình lần đầu.

## 7. Kiểm tra đã làm

- Backend: `SizeAdvisor` với áo (M/L/XL), quần (số eo), free size, sản phẩm chưa có size; API trả đúng gợi ý, báo lỗi
  khi chiều cao / cân nặng ngoài khoảng hoặc sai mã sản phẩm; chatbot vẫn tư vấn size như cũ sau khi tách code dùng chung.
- Frontend: build + lint không lỗi; chụp màn hình bằng trình duyệt thật (WebGL) cho 4 người mẫu 3D khác số đo / trang phục
  / size, ảnh 2D với khớp giả lập (áo khoác, quần short, ảnh thiếu vai) và toàn bộ cửa sổ thử đồ với API giả lập.
- Tách nền cả 30 ảnh sản phẩm trong `tech-zone-shop/img` (xem kết quả trên nền tối để lộ quầng sáng), thử đồ 3D + 2D
  bằng ảnh thật: bomber (Ao_Khoac_1), polo phối đen trắng (Ao_Polo_7), quần jean (Quan_3), quần short jean (Quan_6).
- **Chưa kiểm tra**: nhận dạng MediaPipe trên ảnh người thật và chạy cùng backend .NET 10 + PostgreSQL thật.

## 8. Trình bày trong báo cáo và khi bảo vệ

### 8.1. Vị trí trong đồ án

Đề tài chính là **chatbot AI dùng ML.NET**; phòng thử đồ là **chức năng mở rộng**, nên đặt ở chương
"Chức năng mở rộng" (vài trang), không phải chương chính. Kể thành một mạch liền với chatbot:

> Chatbot tư vấn size bằng lời (ý định `hoi_size`) → phòng thử đồ cho khách **nhìn thấy** size đó trên người mẫu theo
> số đo của chính mình. Cả hai dùng chung bộ tư vấn size `SizeAdvisor`, nên luôn tư vấn giống nhau.

Gợi ý bố cục mục này trong báo cáo:

1. Bài toán: khách mua quần áo online không biết mặc size nào, trông ra sao.
2. Kiến trúc (sơ đồ ở đầu file này) và luồng: số đo → gợi ý size → mô hình 3D / ảnh 2D.
3. Gợi ý size dùng chung với chatbot (mục 1).
4. Dựng người mẫu 3D theo số đo (mục 2): công thức tỉ lệ cơ thể, hệ số BMI, LatheGeometry, chiếu ảnh sản phẩm.
5. Thử đồ trên ảnh 2D (mục 3): MediaPipe Pose, căn trang phục theo khớp.
6. Tách trang phục khỏi ảnh sản phẩm (mục 4) – phần có **phương pháp và số liệu đo đạc**, nên trình bày kỹ.
7. Kết quả (ảnh chụp màn hình), hạn chế (mục 6) và hướng phát triển.

### 8.2. Điểm mạnh nên nhấn mạnh

| Điểm mạnh | Dẫn chứng |
|---|---|
| Có AI thị giác máy tính | MediaPipe Pose nhận dạng 33 khớp, chạy ngay trên trình duyệt (WebAssembly) |
| Xử lý ảnh có phương pháp, có số liệu | Chọn ngưỡng tách nền bằng đo đạc: ngưỡng 24 làm mất 90 % áo trắng, ngưỡng 4 giữ nguyên; 27/27 ảnh trải phẳng tách sạch, 3/3 ảnh lifestyle tự nhận ra và bỏ qua |
| Dùng dữ liệu thật của shop | Quần áo trên hình là chính ảnh sản phẩm của shop (màu, hoạ tiết, bo sọc, nút, logo) |
| Gắn với chatbot | Dùng chung `SizeAdvisor` với ý định `hoi_size` của chatbot |
| Bảo vệ quyền riêng tư | Ảnh khách xử lý trên trình duyệt, không gửi lên máy chủ, không lưu |
| Hiệu năng | Tải lười: Three.js / MediaPipe chỉ tải khi khách bấm "Thử đồ ảo" |

### 8.3. Câu hỏi hội đồng có thể hỏi và cách trả lời

| Câu hỏi | Gợi ý trả lời |
|---|---|
| Phần này dùng ML.NET ở đâu? | Không dùng ML.NET. Đây là chức năng mở rộng, dùng mô hình thị giác máy tính có sẵn (MediaPipe Pose của Google) và xử lý ảnh tự viết. Phần ML.NET của đề tài nằm ở chatbot (phân loại ý định). Hướng phát triển: thay bảng quy đổi size bằng mô hình ML.NET học từ dữ liệu đơn hàng / đổi trả. |
| Đây có phải thử đồ thật không? | Không – là mô phỏng minh hoạ vị trí, kiểu dáng, hoạ tiết và độ rộng theo size. Thử đồ chân thực cần mô hình sinh ảnh (VITON-HD, IDM-VTON) chạy trên GPU, ngoài phạm vi web + ML.NET. |
| Bảng quy đổi size lấy từ đâu? | Bảng chung theo cân nặng / chiều cao, dùng chung với chatbot; khi áp dụng thật cần thay bằng bảng size của từng hãng hoặc học từ dữ liệu đổi trả. |
| Số đo 3D có chính xác không? | Là ước lượng theo tỉ lệ cơ thể trung bình (~7,5 lần chiều cao đầu) và BMI; chưa tính dáng người riêng (vai rộng, bụng…). |
| Tách nền làm thế nào, sao không dùng AI tách nền? | Ảnh của shop là ảnh trải phẳng, nền đồng màu nên thuật toán loang màu từ mép ảnh là đủ, chạy nhanh trên trình duyệt, không cần tải mô hình; ngưỡng được chọn bằng đo đạc trên 30 ảnh (mục 4). Ảnh nền phức tạp thì tự nhận ra và dùng màu thay thế. |
| Ảnh khách có bị lưu không? | Không. Ảnh chỉ đọc trong trình duyệt (`URL.createObjectURL`), MediaPipe chạy tại chỗ, không có request nào gửi ảnh lên máy chủ. |

### 8.4. Nên và không nên

- **Nên** tự nói trước các hạn chế ở mục 6 khi thuyết trình – chủ động nêu thì được đánh giá là hiểu rõ giới hạn của
  hệ thống, để hội đồng hỏi ra thì thành điểm yếu.
- **Nên** demo trực tiếp: nhập số đo → đổi size để thấy quần áo rộng / chật → xoay mô hình 3D → tải một ảnh toàn thân.
  Chuẩn bị sẵn một ảnh đứng thẳng, nhìn thẳng, nền trơn và kiểm tra Internet (MediaPipe tải mô hình lần đầu).
- **Không nên** dành quá nhiều thời gian thuyết trình cho phần này so với chatbot ML.NET; đây là điểm cộng, không phải
  trọng tâm đánh giá.

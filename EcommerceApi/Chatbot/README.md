# Chatbot AI – Phân loại ý định (Intent Classification) bằng ML.NET

Bot tự động trả lời khách trong khung chat của shop. Mỗi tin nhắn của khách được **mô hình ML.NET** đoán xem khách
đang muốn gì (ý định / intent), sau đó bot trả lời theo ý định đó – có truy vấn dữ liệu thật (giá sản phẩm, đơn hàng).
Nếu mô hình không đủ chắc chắn, bot chuyển câu hỏi cho nhân viên (admin) qua SignalR.
Phân tích tóm tắt phần huấn luyện (để trình bày / bảo vệ): xem [mục 9](#9-phân-tích-cốt-lõi-phần-huấn-luyện).

```
Khách gõ "hoodie giá bn"
  → SignalR (ChatHub.SendUserMessage)
  → TextNormalizer:   "hoodie gia bao nhieu"
  → IntentClassifier: hoi_gia (98%)
  → ChatbotService:   tìm trong bảng Products → "Áo Khoác Hoodie Nỉ Bông: 349.000đ"
  → SignalR gửi câu trả lời về khách + admin
```

> **Chức năng mở rộng – Phòng thử đồ ảo**: khách nhập chiều cao / cân nặng (+ ảnh) để xem size gợi ý trên người mẫu 3D
> và trên ảnh của mình. Dùng chung bộ tư vấn size `EcommerceApi/Sizing/SizeAdvisor.cs` với ý định `hoi_size` của chatbot.
> Tài liệu: [`tech-zone-shop/src/tryon/README.md`](../../tech-zone-shop/src/tryon/README.md) (mục 8: cách trình bày trong
> báo cáo, câu hỏi hội đồng hay hỏi).

## 1. Cấu trúc thư mục

| File | Vai trò |
|---|---|
| `Data/intents.tsv` | Dữ liệu huấn luyện: câu hỏi + nhãn ý định + nguồn + câu gốc tiếng Anh |
| `Data/eval_thuc_te.tsv` | Tập kiểm tra độc lập (28 câu kiểu khách thật, không dùng để train) |
| `Data/tools/sample_bitext.py` | Lấy mẫu câu từ bộ dữ liệu Bitext |
| `Data/tools/build_intents.py` | Ghép bản dịch + câu tự viết thành `intents.tsv`, bỏ câu trùng |
| `Data/tools/cau_tu_viet.tsv` | 200 câu tự viết (câu ngắn, văn phong khách Việt) |
| `TextNormalizer.cs` | Chuẩn hoá câu tiếng Việt (dùng chung lúc train và lúc dự đoán) |
| `IntentModels.cs` | Các lớp dữ liệu cho ML.NET (`IntentData`, `IntentPrediction`, `TrainingReport`) |
| `IntentClassifier.cs` | Huấn luyện, đánh giá, so sánh thuật toán, lưu/nạp mô hình và dự đoán |
| `IntentMetrics.cs` | Tính Accuracy, Precision, Recall, F1, Macro-F1 và ma trận nhầm lẫn |
| `ChatbotService.cs` | Sinh câu trả lời theo ý định (kèm thẻ sản phẩm / đơn hàng), quyết định chuyển cho nhân viên |
| `ProductQueryParser.cs` | Tách loại sản phẩm, khoảng giá, size, cách sắp xếp trong câu hỏi |
| `intent_model.zip` | Mô hình đã train (tự sinh khi chạy backend, không sửa tay) |
| `intent_model.report.json` | Kết quả đánh giá của lần train gần nhất (tự sinh) |
| `intent_model.benchmark.json` | Bảng so sánh thuật toán / ablation lần chạy gần nhất (tự sinh khi gọi API benchmark) |

Các file liên quan bên ngoài: `SignalR/SignalR.cs` (gọi bot khi khách nhắn), `Controllers/ChatbotController.cs`
(API thử / train lại), `Program.cs` (đăng ký service và nạp mô hình khi khởi động).

## 2. Bộ dữ liệu

### 2.1. Nguồn: Bitext Retail E-commerce

Dữ liệu chính lấy từ bộ dữ liệu công khai
**[Bitext Retail E-commerce LLM Chatbot Training Dataset](https://huggingface.co/datasets/bitext/Bitext-retail-ecommerce-llm-chatbot-training-dataset)**
(Bitext, giấy phép CDLA-Sharing 1.0):

- 44.884 câu hỏi của khách hàng thương mại điện tử, tiếng Anh, 46 ý định thuộc 13 nhóm (đơn hàng, giao hàng,
  thanh toán, đổi trả, sản phẩm, khuyến mãi…).
- Mỗi dòng gồm `instruction` (câu khách hỏi), `intent`, `category`, `tags` (đặc điểm ngôn ngữ của câu), `response`.
- Khoảng một nửa số câu có tag `W` (chứa từ ngữ tục tĩu) – **đã loại bỏ**, còn 22.573 câu.

> Giấy phép CDLA-Sharing 1.0: được dùng tự do; nếu công bố lại bộ dữ liệu đã dịch thì phải công bố theo cùng giấy phép.

### 2.2. Ánh xạ ý định Bitext → ý định của shop

Shop không cần chia nhỏ như Bitext (ví dụ `return_product` và `return_product_online` đều là "đổi trả"),
nên nhiều ý định Bitext được gộp thành một ý định của shop:

| Ý định của shop | Ý định Bitext được gộp | Bot trả lời |
|---|---|---|
| `tra_cuu_don` | track_order, track_delivery, order_history | 3 đơn gần nhất trong bảng `Orders` (khách phải đăng nhập) |
| `huy_doi_don` | cancel_order, change_order | Cho biết đơn gần nhất còn hủy/sửa được không, chuyển nhân viên |
| `phi_ship` | shipping_costs, delivery_time | Câu trả lời mẫu |
| `thanh_toan` | payment_methods, pay, payment_issue | Câu trả lời mẫu |
| `doi_tra` | return_policy, return_product, return_product_online, exchange_product, refund_policy, request_refund, refund_status | Câu trả lời mẫu |
| `khieu_nai` | damaged_delivery, wrong_item, missing_item, product_issue, delivery_issue | Xin lỗi + chuyển nhân viên |
| `gap_nhan_vien` | human_agent, customer_service | Luôn chuyển nhân viên |
| `tim_san_pham` | availability, availability_online, product_information | Sản phẩm khớp tên, không khớp thì gợi ý top bán chạy |
| `khuyen_mai` | sales_period | Các sản phẩm đang giảm giá nhiều nhất (bảng `Products`) |

Các ý định Bitext không liên quan tới shop (tài khoản, giỏ hàng, cửa hàng offline, ứng dụng…) không được dùng.

### 2.3. Câu tự viết bổ sung (`tools/cau_tu_viet.tsv`, 200 câu)

Câu Bitext dài và theo khuôn ("Tôi đang tìm thông tin về các đợt sale…, bạn giúp tôi được không?"), trong khi khách Việt
nhắn ngắn, suồng sã, hay viết tắt ("shop có đang sale không", "ship hn mấy ngày"). Vì vậy bổ sung 200 câu tự viết
theo đúng văn phong đó (cột `Source = tu_viet`):

- **4 ý định Bitext không có** – chỉ có câu tự viết:

  | Ý định | Số câu | Bot trả lời |
  |---|---|---|
  | `chao_hoi` – chào hỏi | 20 | Câu chào + giới thiệu bot hỗ trợ được gì |
  | `cam_on` – cảm ơn, tạm biệt | 20 | Câu cảm ơn |
  | `hoi_gia` – hỏi giá | 17 | Tìm sản phẩm trong bảng `Products`, báo giá |
  | `hoi_size` – tư vấn size | 20 | Size thật của sản phẩm (mục 3, bước 7) |

- **Các ý định đã có trong Bitext** – thêm 1–20 câu ngắn mỗi ý định (tra cứu đơn, phí ship, thanh toán, đổi trả,
  tìm sản phẩm, gặp nhân viên, khiếu nại, khuyến mãi, hủy đơn).

Trong `intents.tsv` câu Bitext vẫn chiếm phần lớn: **1.297 / 1.497 câu (87 %)**.

### 2.4. Quy trình tạo `intents.tsv`

1. **Lấy mẫu** (`tools/sample_bitext.py`, `seed = 42`): với mỗi ý định của shop lấy **150 câu** Bitext (đã bỏ câu tục tĩu,
   bỏ câu trùng), chia đều cho các ý định Bitext được gộp. Tổng 9 × 150 = **1.350 câu tiếng Anh**.
2. **Dịch sang tiếng Việt**: dịch máy bằng mô hình ngôn ngữ lớn (Claude – Anthropic) theo hướng dẫn: dịch đúng nghĩa,
   không thêm bớt thông tin, câu sai chính tả thì dịch theo ý người viết, giữ văn phong (câu suồng sã → "mình, shop ơi";
   câu lịch sự → "tôi, ạ"), dùng thuật ngữ thương mại điện tử Việt (đơn hàng, phí ship, hoàn tiền…).
   Người dịch không được biết nhãn của câu để tránh dịch "lái" theo nhãn.
3. **Ghép và làm sạch** (`tools/build_intents.py`): ghép bản dịch với nhãn, thêm 200 câu tự viết, **bỏ 53 câu trùng**
   (nhiều câu tiếng Anh khác nhau dịch ra cùng một câu tiếng Việt – để lại sẽ làm độ chính xác bị đánh giá cao hơn thực tế).

Kết quả: **1.497 câu, 13 ý định** (1.297 câu từ Bitext + 200 câu tự viết). Định dạng (phân cách bằng Tab):

```
Text	Label	Source	Original
Mình muốn hủy một đơn hàng, giúp mình với	huy_doi_don	bitext:cancel_order	i want to cancel an order help me
chào shop	chao_hoi	tu_viet
```

Cột `Source` và `Original` chỉ để truy vết nguồn gốc, mô hình chỉ dùng `Text` và `Label`.

Toàn bộ file dữ liệu (file Bitext gốc, bản dịch, dữ liệu thí nghiệm) và cách train trên máy khác: [`Data/README.md`](Data/README.md).

**Dữ liệu trung gian của bước dịch** nằm ở [`Data/translation/`](Data/translation/README.md): 1.350 câu tiếng Anh đã lấy mẫu
(`all_en.tsv`, `chunk1-4_en.tsv`) và bản dịch tiếng Việt (`chunk1-4_vi.tsv`). Chạy lại `sample_bitext.py` và `build_intents.py`
cho ra đúng từng byte các file hiện có, tức là `intents.tsv` tái lập được hoàn toàn.

## 3. Các bước huấn luyện

### Bước 1 – Chuẩn hoá câu (`TextNormalizer.Normalize`)

Thực hiện **trước khi** đưa câu vào ML.NET, áp dụng giống hệt nhau khi train và khi dự đoán:

1. Đổi về chữ thường.
2. Bỏ dấu tiếng Việt (`đ → d`, tách dấu bằng Unicode FormD rồi bỏ các ký tự dấu).
3. Bỏ ký tự đặc biệt, chỉ giữ chữ, số và khoảng trắng.
4. Thay teencode / viết tắt bằng từ đầy đủ: `k, ko, hok → khong`, `bn → bao nhieu`, `sz → size`, `dc → duoc`,
   `dh → don hang`, `ck → chuyen khoan`, `tks → thanks`…

Ví dụ: `"Áo này giá bn vậy shop?"` → `"ao nay gia bao nhieu vay shop"`.

Lý do: khách gõ rất nhiều kiểu (có dấu, không dấu, viết tắt); chuẩn hoá giúp các cách viết khác nhau của cùng một câu
trở thành một dạng, nên mô hình học được nhiều hơn từ ít dữ liệu.

### Bước 2 – Cân bằng lớp bằng trọng số

Ý định có câu Bitext có ~140–170 câu, 4 ý định chỉ có câu tự viết có ~20 câu. Mỗi câu được gán trọng số
`Weight = (số câu của ý định nhiều nhất) / (số câu của ý định đó)` – câu của ý định ít dữ liệu có trọng số ~8,
để mô hình không thiên về các ý định nhiều câu (tổng trọng số của mỗi ý định bằng nhau).

### Bước 3 – Pipeline ML.NET (`IntentClassifier.BuildPipeline`)

```csharp
MapValueToKey("LabelKey", "Label")            // nhãn chữ → số (key)
  → FeaturizeText("Features", "Text")         // câu → vector đặc trưng
  → SdcaMaximumEntropy(LabelKey, Features, Weight, NumberOfThreads = 1)
  → MapKeyToValue("PredictedLabel")           // số → nhãn chữ
```

- **`FeaturizeText`**: biến câu thành vector số bằng **túi n-gram (bag of n-grams)**, chuẩn hoá L2:
  - **N-gram từ** (1 và 2 từ): `gia`, `bao`, `gia bao`, `bao nhieu`… – bắt được cụm từ đặc trưng của từng ý định.
  - **N-gram ký tự** (3 ký tự): `gia`, `ia `, `hoo`, `ood`… – chịu được lỗi gõ sai, gõ thiếu chữ.
- **`SdcaMaximumEntropy`**: hồi quy logistic đa lớp (maximum entropy) tối ưu bằng SDCA
  (Stochastic Dual Coordinate Ascent). Train nhanh, hợp với dữ liệu văn bản nhiều đặc trưng, và trả về
  **xác suất cho từng ý định** – dùng làm độ tin cậy.
- `MLContext(seed: 42)` mới cho mỗi lần train và `NumberOfThreads = 1`: SDCA chạy nhiều luồng, hoặc dùng chung một
  `MLContext` cho nhiều lần train, thì kết quả hơi khác nhau giữa các lần; làm như trên thì **mỗi lần train ra đúng
  cùng một kết quả** (tái lập được thí nghiệm).

### Bước 4 – Đánh giá

**a) 5-fold cross validation** (`IntentClassifier.Train`): chia dữ liệu làm 5 phần, lần lượt train trên 4 phần và kiểm
tra trên 1 phần. Chỉ số (định nghĩa ở mục 4.1, tính trong `IntentMetrics.cs`):

- **Accuracy**, **Precision / Recall / F1 từng ý định**, **Macro-F1** (trung bình F1 các ý định – chỉ số chính).
- ML.NET báo thêm **MicroAccuracy**, **MacroAccuracy** và **LogLoss** (mức "tự tin sai", càng thấp càng tốt).
- **Ma trận nhầm lẫn**: gộp dự đoán trên tập kiểm tra của cả 5 fold (mỗi câu được kiểm tra đúng 1 lần), kèm recall.

**b) Tập kiểm tra độc lập** (`Data/eval_thuc_te.tsv`): 28 câu viết theo kiểu khách thật nhắn cho shop (ngắn, suồng sã,
không dấu, viết tắt), **không trùng câu nào với dữ liệu train** (đã kiểm tra sau khi chuẩn hoá). Dùng để đo mô hình hoạt
động thế nào với câu ngoài đời, vì cross validation chỉ đo trên câu cùng kiểu với dữ liệu train.

### Bước 5 – Train mô hình cuối và lưu

Sau khi đánh giá, pipeline được train lại trên **toàn bộ dữ liệu**, rồi lưu ra `intent_model.zip`, lưu báo cáo ra
`intent_model.report.json`, và nạp mô hình mới vào `PredictionEngine` để dùng ngay.

### Bước 6 – Dự đoán và quyết định trả lời (`ChatbotService.ReplyAsync`)

1. Chuẩn hoá câu của khách → mô hình trả về ý định + xác suất cao nhất (độ tin cậy).
2. **Độ tin cậy < `Chatbot:ConfidenceThreshold`** (mặc định `0.5` trong `appsettings.json`) hoặc ý định là
   `gap_nhan_vien` → báo khách đã chuyển cho nhân viên, admin thấy nhãn **"Cần NV"**.
3. `khieu_nai`, `huy_doi_don` → bot trả lời trước rồi vẫn chuyển cho nhân viên xử lý.
4. Còn lại → bot tự trả lời theo ý định (truy vấn CSDL nếu cần).
5. Nếu admin vừa trả lời khách đó trong 10 phút gần nhất, bot tạm im lặng để không chen ngang người thật.

### Bước 7 – Lấy dữ liệu thật của web để trả lời

**ML.NET chỉ đoán ý định, không học giá hay sản phẩm.** Thông tin trong câu trả lời được đọc trực tiếp từ database
(EF Core) đúng lúc khách hỏi, nên admin sửa giá / size / chất liệu thì bot trả lời theo dữ liệu mới ngay, không cần train lại.

| Ý định | Dữ liệu đọc từ database | Trả lời trong khung chat |
|---|---|---|
| `hoi_gia` | `Products.Price`, `OldPrice` | Thẻ sản phẩm có giá (và giá gốc nếu đang giảm) |
| `tim_san_pham` | Tên, danh mục, giá, `Specs.material`, `Specs.size` | Thẻ sản phẩm lọc theo loại / khoảng giá / size |
| `khuyen_mai` | Sản phẩm có `OldPrice > Price` | Thẻ sản phẩm đang giảm giá, giảm nhiều nhất trước |
| `hoi_size` | `Specs.size` của sản phẩm khách nhắc tới | Áo Khoác Hoodie Nỉ Bông: có size M, L, XL → bạn nên chọn size L (+ thẻ) |
| hỏi chất liệu (từ khoá) | `Specs.material` | Quần Jean Slim Fit Xanh Đậm: chất liệu Denim co giãn (+ thẻ) |
| `tra_cuu_don` | Bảng `Orders` của khách đang đăng nhập | Thẻ đơn hàng: mã đơn, ngày, tổng tiền, trạng thái (màu theo trạng thái) |
| `huy_doi_don` | Đơn gần nhất trong `Orders` | Đơn #1BAA7BBA đang chờ xử lý nên vẫn hủy hoặc sửa được… |

#### Tách thông tin trong câu (`ProductQueryParser.cs`)

Sau khi ML.NET xác định ý định, câu hỏi được tách thêm các thông tin (entity) dùng để truy vấn database:

| Thông tin | Cách nhận ra | Ví dụ |
|---|---|---|
| Loại sản phẩm | Từ khoá → mã danh mục `Products.Category`, cụm cụ thể xét trước ("áo khoác jean" là áo khoác) | "quần đùi" → `QuanShort`, "polo" → `AoThun`, chỉ nói "quần" → mọi `Quan*` |
| Khoảng giá | Đọc số tiền (`300k`, `300 nghìn`, `300.000đ`, `1tr5`) + từ đi kèm | "dưới 400k" → ≤ 400.000; "trên 300 nghìn" → ≥ 300.000; "từ 300k đến 420k", "200-250k" → khoảng; "tầm 300k" → ±20 % |
| Size | `size L`, `size 30`, `XL`, `XXL` | "có áo thun size XXL không" → chỉ sản phẩm có XXL (hoặc free size) |
| Sắp xếp | "rẻ nhất", "giá rẻ" / "đắt nhất", "cao cấp" | "quần short rẻ nhất" → giá tăng dần |
| Chỉ hàng giảm giá | "sale", "giảm giá", "khuyến mãi", "xả kho" | "shop có đang sale quần jean không" → chỉ quần jean đang giảm giá |

**Tìm sản phẩm** (`SearchProductsAsync`):

1. Khách gọi tên sản phẩm cụ thể ("hoodie", "quần jean slim") → chỉ lấy sản phẩm đó.
   Khớp tên dựa trên từ đặc trưng (hoodie, jean, bomber…) và cụm 2 từ (quan tay, so mi, the thao, lung cao…);
   từ chung hoặc dễ nhầm sau khi bỏ dấu (ao, quan, cao, den = đen/đến, the = thể/thế, so = sơ/số…) chỉ dùng để xếp
   thứ tự – ví dụ "quần jean từ 300k **đến** 420k" không bị thu hẹp thành "Quần Jean **Đen** Straight".
2. Khách nói loại sản phẩm ("áo khoác") → lấy cả danh mục, kể cả sản phẩm tên không chứa từ đó (Áo Cardigan Len Mỏng).
3. Lọc theo khoảng giá, size; xếp theo bán chạy (hoặc theo giá nếu khách hỏi rẻ / đắt nhất); tối đa 4 thẻ.
4. Lọc xong không còn sản phẩm nào → báo "Shop chưa có sản phẩm áo khoác dưới 200.000đ" và gợi ý các mẫu gần nhất.

**Khi ML.NET không chắc**: nếu độ tin cậy dưới ngưỡng nhưng câu có điều kiện sản phẩm rõ ràng (loại sản phẩm + giá hoặc
size, ví dụ "áo khoác dưới 200k" – 48 %), bot vẫn tìm sản phẩm thay vì chuyển nhân viên; admin thấy ý định là
`tim_san_pham (từ khoá)`.

**Thẻ trong khung chat**: tin nhắn của bot gửi qua SignalR kèm danh sách `products` (id, tên, giá, giá gốc, ảnh, chất liệu,
size) hoặc `orders` (mã, ngày, tổng tiền, trạng thái). Giao diện vẽ thẻ ở `tech-zone-shop/src/chatui/ChatCards.jsx`:
thẻ sản phẩm có ảnh (không có ảnh thì hiện biểu tượng), nhãn % giảm giá, giá gốc gạch ngang và nút **Xem** mở trang
chi tiết sản phẩm; thẻ đơn hàng có nhãn trạng thái theo màu. Khung chat admin hiện cùng thẻ nhưng không có nút Xem.

**Tư vấn size** (`SizeAnswerAsync`): đọc cột `Specs` (JSON, ví dụ `{"material":"Nỉ bông","size":"M,L,XL"}`) rồi:

- Khách hỏi size cụ thể ("hoodie có size S không") → báo sản phẩm có / không có size đó.
- Khách cho cân nặng (và chiều cao) → quy đổi ra size mong muốn, **chọn trong số size sản phẩm thật sự có**:
  - áo: S < 50kg · M 50–59 · L 60–69 · XL 70–79 · XXL ≥ 80kg, cao từ 1m78 lên 1 size;
  - quần theo số eo: 28 < 50kg · 29 < 56 · 30 < 62 · 31 < 68 · 32 < 75 · 34;
  - size mong muốn không có → gợi ý size gần nhất; sản phẩm free size → báo free size.
- Không nhắc sản phẩm nào → tư vấn theo bảng quy đổi chung.

**Hỏi chất liệu**: bộ dữ liệu Bitext không có ý định này, nên nhận ra bằng **từ khoá** ("chất liệu", "vải gì",
"loại vải"…) trước khi gọi ML.NET; nếu xác định được sản phẩm thì trả lời từ `Specs.material`, không thì để ML.NET
xử lý như bình thường. Admin thấy ý định hiển thị là `hoi_chat_lieu (từ khoá)`.

## 4. Kết quả

Bộ dữ liệu đang dùng: **1.497 câu, 13 ý định** (Bitext dịch + 200 câu tự viết). Mỗi lần train dùng `MLContext` mới,
`seed = 42`, SDCA 1 luồng – chạy lại sẽ ra đúng các số dưới đây (đã kiểm tra: train 2 lần ra kết quả giống hệt).

### 4.1. Phương pháp đánh giá

**Vì sao không chỉ chia train/test 80/20 một lần?** Với ~1.500 câu và vài ý định chỉ 20 câu, một lần chia 80/20 thì tập
test của ý định nhỏ chỉ có ~4 câu – kết quả phụ thuộc may rủi vào cách chia. Vì vậy dùng hai cách bổ sung cho nhau:

1. **5-fold cross validation** trên dữ liệu train: mỗi câu được dự đoán đúng 1 lần khi nằm trong fold kiểm tra
   → mọi câu đều được dùng để kiểm tra, ma trận nhầm lẫn gộp đủ 1.497 câu.
2. **Tập kiểm tra độc lập** `Data/eval_thuc_te.tsv` (28 câu kiểu khách thật, không trùng dữ liệu train):
   đo khả năng với câu ngoài đời – đóng vai trò tập *test* thật sự.

**Chỉ số** (tính trong `IntentMetrics.cs`):

| Chỉ số | Công thức | Ý nghĩa |
|---|---|---|
| Accuracy | số câu đoán đúng / tổng số câu | Tỉ lệ đúng chung |
| Precision (ý định X) | đoán là X và đúng / số lần đoán là X | Bot nói "X" thì tin được bao nhiêu |
| Recall (ý định X) | đoán đúng X / số câu thật sự là X | Bot bắt được bao nhiêu câu X |
| F1 (ý định X) | 2·P·R / (P + R) | Cân bằng Precision và Recall |
| **Macro-F1** | trung bình cộng F1 của 13 ý định | Ý định ít câu quan trọng ngang ý định nhiều câu – phù hợp khi mọi ý định quan trọng như nhau (Jurafsky & Martin, ch. 4); Microsoft khuyên báo kèm Accuracy (micro) – xem `TAI_LIEU_HOC.md` mục 3.8.3 |

### 4.2. Mô hình đang dùng (SDCA Maximum Entropy)

| | Accuracy | Macro-Precision | Macro-Recall | **Macro-F1** |
|---|---|---|---|---|
| 5-fold cross validation (1.497 câu) | 96,4 % | 93,8 % | 93,5 % | **93,5 %** |
| Tập kiểm tra độc lập (28 câu) | 96,4 % | 97,4 % | 96,2 % | **95,9 %** |

ML.NET báo thêm: MicroAccuracy 96,4 %, MacroAccuracy 93,9 %, LogLoss 0,139.

**Chỉ số từng ý định (cross validation):**

| Ý định | Số câu | Precision | Recall | F1 |
|---|---|---|---|---|
| `huy_doi_don` | 147 | 98,7 % | 100,0 % | 99,3 % |
| `khuyen_mai` | 138 | 100,0 % | 98,6 % | 99,3 % |
| `tra_cuu_don` | 165 | 98,2 % | 98,2 % | 98,2 % |
| `thanh_toan` | 160 | 100,0 % | 94,4 % | 97,1 % |
| `phi_ship` | 167 | 97,6 % | 96,4 % | 97,0 % |
| `khieu_nai` | 156 | 96,2 % | 96,8 % | 96,5 % |
| `doi_tra` | 164 | 95,2 % | 96,3 % | 95,8 % |
| `tim_san_pham` | 164 | 92,5 % | 98,2 % | 95,3 % |
| `gap_nhan_vien` | 159 | 96,2 % | 94,3 % | 95,2 % |
| `hoi_size` | 20 | 90,5 % | 95,0 % | 92,7 % |
| `cam_on` | 20 | 94,4 % | 85,0 % | 89,5 % |
| `hoi_gia` | 17 | 93,3 % | 82,4 % | 87,5 % |
| `chao_hoi` | 20 | 66,7 % | 80,0 % | 72,7 % |

**Ma trận nhầm lẫn (cross validation, hàng = ý định thật, cột = ý định dự đoán):**

```
thực tế \ dự đoán       0    1    2    3    4    5    6    7    8    9   10   11   12   recall
0. cam_on              17    1    0    1    0    0    0    0    0    1    0    0    0   85%
1. chao_hoi             1   16    0    2    0    0    0    0    0    0    0    1    0   80%
2. doi_tra              0    0  158    0    0    2    0    2    0    1    0    0    1   96%
3. gap_nhan_vien        0    4    3  150    0    0    0    0    0    0    0    1    1   94%
4. hoi_gia              0    0    0    0   14    0    0    0    0    0    0    3    0   82%
5. hoi_size             0    0    0    0    0   19    0    0    0    0    0    1    0   95%
6. huy_doi_don          0    0    0    0    0    0  147    0    0    0    0    0    0   100%
7. khieu_nai            0    1    0    1    0    0    0  151    0    0    0    3    0   97%
8. khuyen_mai           0    0    0    0    1    0    0    0  136    0    0    1    0   99%
9. phi_ship             0    1    1    0    0    0    0    2    0  161    0    2    0   96%
10. thanh_toan          0    0    4    1    0    0    0    1    0    1  151    1    1   94%
11. tim_san_pham        0    1    0    1    0    0    1    0    0    0    0  161    0   98%
12. tra_cuu_don         0    0    0    0    0    0    1    1    0    1    0    0  162   98%
```

**Nhận xét:**

- Các ý định có câu Bitext (~140–170 câu) đều đạt F1 ≥ 95 %. Ba ý định chỉ có ~20 câu tự viết thấp nhất:
  `chao_hoi` (72,7 %), `hoi_gia` (87,5 %), `cam_on` (89,5 %) → cần bổ sung dữ liệu cho các ý định này trước tiên.
- `chao_hoi` có Precision thấp (66,7 %): 4 câu `gap_nhan_vien` bị đoán thành chào hỏi (câu ngắn kiểu "shop ơi",
  "có ai không" giống lời chào). Lỗi này an toàn vì bot chỉ chào lại, khách nhắn tiếp sẽ được hiểu.
- `hoi_gia` bị nhầm sang `tim_san_pham` (3 câu) vì câu hỏi giá thường kèm tên sản phẩm; hai ý định này đều trả thẻ
  sản phẩm có giá nên khách vẫn nhận được thông tin đúng.
- Tập độc lập: sai 1/28 câu – "mình muốn đổi địa chỉ giao hàng của đơn" (thật là `huy_doi_don`, đoán `tra_cuu_don`
  với 45 % < ngưỡng 0,5 → chuyển nhân viên, không trả lời sai cho khách).

### 4.3. So sánh thuật toán

Cùng dữ liệu, cùng pipeline đặc trưng (chuẩn hoá + n-gram từ 1–2 + n-gram ký tự 3), chỉ đổi bộ phân loại.
Chạy với **5 seed** khác nhau (mỗi seed chia fold khác và khởi tạo thuật toán khác), báo **trung bình ± độ lệch chuẩn**.

| Thuật toán | CV Accuracy | CV Macro-F1 | Test Accuracy | Test Macro-F1 | Thời gian train |
|---|---|---|---|---|---|
| **SDCA Maximum Entropy (đang dùng)** | **96,4 ± 0,1 %** | **93,8 ± 0,2 %** | 95,7 ± 1,4 % | 95,1 ± 1,6 % | 0,66 s |
| One-vs-All + Averaged Perceptron | 96,0 ± 0,2 % | 93,3 ± 0,7 % | 96,4 ± 0,0 % | 95,9 ± 0,0 % | 0,44 s |
| L-BFGS Maximum Entropy | 91,9 ± 0,1 % | 88,6 ± 0,4 % | 71,4 ± 0,0 % | 70,2 ± 0,0 % | 0,40 s |
| Naive Bayes | 84,7 ± 0,7 % | 60,8 ± 0,5 % | 42,9 ± 0,0 % | 36,1 ± 0,0 % | 0,01 s |

**Nhận xét – vì sao chọn SDCA:**

- **SDCA** cao nhất trên cross validation (cả Accuracy lẫn Macro-F1) và ổn định (độ lệch chuẩn 0,1–0,2 %).
- **One-vs-All + Perceptron** ngang ngửa (chênh trong khoảng sai số; trên tập độc lập 28 câu, 1 câu = 3,6 %).
  Nhưng Perceptron trả **điểm số chưa chuẩn hoá thành xác suất**, nên không dùng được ngưỡng tin cậy 0,5 để quyết định
  chuyển nhân viên. SDCA Maximum Entropy (hồi quy logistic đa lớp) trả **xác suất** cho từng ý định – đúng thứ bot cần.
- **L-BFGS** cùng mô hình hồi quy logistic nhưng thấp hơn rõ (91,9 % CV, 71,4 % test): với tham số mặc định
  (điều chuẩn L1 + L2 = 1) mô hình bị ép quá đơn giản so với vector đặc trưng thưa, nhiều chiều; có thể cải thiện
  bằng cách giảm hệ số điều chuẩn nhưng cần thêm thời gian tinh chỉnh.
- **Naive Bayes** kém nhất, nhất là Macro-F1 (60,8 %): Naive Bayes của ML.NET chỉ xét đặc trưng có/không xuất hiện và
  không hỗ trợ trọng số cân bằng lớp, nên các ý định ít câu gần như không được đoán đúng.
- Thời gian train đều dưới 1 giây với ~1.500 câu – không phải yếu tố quyết định.

### 4.4. Thử bỏ từng bước tiền xử lý (ablation)

Giữ nguyên SDCA, lần lượt bỏ một phần của bước tiền xử lý / đặc trưng (mục 3, bước 1 và 3) để đo đóng góp của từng phần.
Cũng chạy 5 seed.

| Cấu hình | CV Accuracy | CV Macro-F1 | Test Accuracy | Test Macro-F1 |
|---|---|---|---|---|
| **Đầy đủ: chuẩn hoá + n-gram từ 1–2 + n-gram ký tự 3** | 96,4 ± 0,1 % | 93,8 ± 0,2 % | **95,7 ± 1,4 %** | **95,1 ± 1,6 %** |
| Bỏ chuẩn hoá tiếng Việt (chỉ đổi chữ thường) | 96,3 ± 0,3 % | 92,0 ± 0,9 % | 89,3 ± 0,0 % | 89,2 ± 0,0 % |
| Bỏ n-gram ký tự | 96,5 ± 0,2 % | 93,5 ± 0,3 % | 92,9 ± 0,0 % | 91,8 ± 0,0 % |
| Chỉ từ đơn (unigram), không n-gram ký tự | 96,5 ± 0,3 % | 94,3 ± 0,7 % | 92,9 ± 0,0 % | 91,8 ± 0,0 % |

**Nhận xét:**

- Trên cross validation các cấu hình gần như bằng nhau, vì dữ liệu train (bản dịch Bitext) phần lớn viết có dấu,
  đúng chính tả.
- Khác biệt thể hiện ở **tập kiểm tra kiểu khách thật** (không dấu, viết tắt, teencode):
  - **Bỏ chuẩn hoá tiếng Việt → giảm 6,4 điểm** (95,7 → 89,3 %). Ví dụ "chuyển khoản qua vietcombank đc ko",
    "toi cao 1m75 nang 72kg": không bỏ dấu / không đổi teencode thì "đc", "ko", "nang" là từ lạ với mô hình.
  - **Bỏ n-gram ký tự → giảm 2,8 điểm** (95,7 → 92,9 %): n-gram ký tự giúp nhận ra từ gõ sai / gõ thiếu
    ("bao nhiu" vẫn chung "bao", "nhi" với "bao nhieu").
  - Chuẩn hoá cũng giúp Macro-F1 trên cross validation (92,0 → 93,8 %), tức là giúp các ý định ít câu.
- Kết luận: các bước tiền xử lý tiếng Việt **không làm tăng điểm trên dữ liệu sạch nhưng quyết định độ bền với câu
  gõ thật** – đúng mục tiêu của một chatbot cho khách Việt.

> Hạn chế: tập kiểm tra độc lập chỉ 28 câu (1 câu = 3,6 điểm) và do cùng người viết phần câu tự viết soạn, nên các
> chênh lệch trên tập này mang tính tham khảo. Để kết luận chắc chắn cần tập kiểm tra lớn hơn lấy từ tin nhắn thật.

### 4.5. So sánh các bộ dữ liệu (cùng pipeline SDCA, cùng tập kiểm tra độc lập)

| Dữ liệu train | Số câu | CV Accuracy | Test Accuracy |
|---|---|---|---|
| Chỉ câu tự viết (phiên bản đầu, 11 ý định) | 200 | 72,4 % | 82,1 %* |
| Bitext dịch + câu tự viết cho 4 ý định Bitext không có | 1.374 | 99,7 % | 64,3 % |
| **Bitext dịch + 200 câu tự viết (đang dùng)** | 1.497 | 96,4 % | **96,4 %** |

\* Phiên bản đầu không có `huy_doi_don`, `khieu_nai` nên chắc chắn sai các câu thuộc 2 ý định này.
(Bảng này đo bằng phiên bản code trước khi tách `MLContext` riêng cho mỗi lần train; các số có thể lệch ±1 câu.)

- **Cross validation cao chưa chắc bot giỏi với câu thật.** Chỉ dùng Bitext (dòng 2) đạt 99,7 % khi cross validation
  nhưng chỉ 64,3 % với câu kiểu khách thật: Bitext sinh tự động theo mẫu câu, câu kiểm tra gần như trùng mẫu với câu
  train, còn khách thật nhắn ngắn, suồng sã. Đây là hiện tượng **lệch miền dữ liệu (domain shift)**.
- **Chỉ dùng câu tự viết** thì quá ít dữ liệu: cross validation chỉ 72,4 %.
- **Kết hợp** dữ liệu công khai (87 % số câu) với một ít câu đúng văn phong khách Việt cho kết quả tốt nhất ở cả hai cách đo.
- Thử 3 cách đặt trọng số lớp (không trọng số, căn bậc hai, tỉ lệ nghịch) cho kết quả tập độc lập gần như nhau,
  nên yếu tố quyết định là văn phong dữ liệu chứ không phải cách cân bằng lớp.

### 4.6. Chạy lại các thí nghiệm

- `POST /api/chatbot/train` (token admin) → báo cáo mục 4.2 (`crossValidation`, `independentTest` có chỉ số từng ý định),
  lưu ở `Chatbot/intent_model.report.json`.
- `POST /api/chatbot/benchmark` (token admin, chạy ~1,5 phút) → bảng mục 4.3 và 4.4, lưu ở
  `Chatbot/intent_model.benchmark.json`. Không thay đổi model bot đang dùng.

## 5. Cách train lại mô hình

**Cách 1 – Tự động khi khởi động backend:** sửa / thêm câu trong `Data/intents.tsv` rồi chạy lại backend.
`IntentClassifier.EnsureModel()` so sánh thời gian sửa file: nếu `intents.tsv` mới hơn `intent_model.zip`
(hoặc chưa có file model) thì tự train lại; ngược lại chỉ nạp model cũ (vài mili giây, không train).

**Cách 2 – Gọi API khi backend đang chạy** (cần token admin):

```http
POST https://localhost:44361/api/chatbot/train
Authorization: Bearer <token admin>
```

Kết quả trả về là báo cáo đánh giá (`microAccuracy`, `macroAccuracy`, `logLoss`, `confusionMatrix`…).
Bot dùng mô hình mới ngay lập tức.

**Xem báo cáo lần train gần nhất:** `GET https://localhost:44361/api/chatbot/report` (token admin).

**So sánh thuật toán + ablation:** `POST https://localhost:44361/api/chatbot/benchmark` (token admin, ~1,5 phút).

**Thử phân loại một câu** (không cần đăng nhập – tiện để demo khi bảo vệ):

```http
POST https://localhost:44361/api/chatbot/predict
Content-Type: application/json

{ "text": "áo hoodie giá bn" }
```

```json
{ "text": "áo hoodie giá bn", "normalized": "ao hoodie gia bao nhieu", "intent": "hoi_gia", "confidence": 0.98 }
```

**Tạo lại `intents.tsv` từ đầu** (ví dụ muốn lấy nhiều câu hơn mỗi ý định – sửa `PER_INTENT` trong script):

```bash
python sample_bitext.py bitext-retail-ecommerce-llm-chatbot-training-dataset.csv <thư_mục_dịch> 4
# dịch các file <thư_mục_dịch>/chunkN_en.tsv thành chunkN_vi.tsv (cột Id, Vietnamese)
python build_intents.py <thư_mục_dịch> cau_tu_viet.tsv ../intents.tsv
```

## 6. Thêm một ý định mới

1. Thêm câu mẫu với nhãn mới vào `Data/intents.tsv` (nên ≥ 20 câu; ý định ít câu sẽ tự được tăng trọng số).
2. Thêm một nhánh trả lời cho nhãn đó trong `ChatbotService.ReplyAsync`.
   Nhãn chưa có nhánh trả lời sẽ tự động được chuyển cho nhân viên.
3. Train lại (khởi động lại backend hoặc gọi `POST /api/chatbot/train`).

## 7. Cách tăng độ chính xác với câu thật

- **Thêm câu đúng văn phong khách Việt** vào `tools/cau_tu_viet.tsv`, nhất là cho `chao_hoi`, `hoi_gia`, `cam_on`
  (F1 thấp nhất, mục 4.2) và `huy_doi_don` (đổi địa chỉ / sửa đơn hay bị nhầm). Xem mục 4.5: thêm câu tự viết cho các
  ý định Bitext nâng tập độc lập từ 64,3 % lên 96,4 %.
- **Dùng tin nhắn thật**: đã làm, xem mục 8. Admin gán lại nhãn đúng cho câu bot đoán sai ngay trên trang quản trị,
  rồi bấm "Huấn luyện lại".
- **Bổ sung teencode** vào từ điển `Teencode` trong `TextNormalizer.cs` khi gặp cách viết tắt mới.
- **Tinh chỉnh thuật toán**: mục 4.3 đã so sánh 4 thuật toán với tham số mặc định; có thể thử giảm hệ số điều chuẩn
  của L-BFGS, hoặc thử `TextClassification` (mô hình transformer NAS-BERT của ML.NET, cần thêm gói TorchSharp).
- **Điều chỉnh ngưỡng** `Chatbot:ConfidenceThreshold`: tăng lên thì bot ít trả lời sai hơn nhưng chuyển cho nhân viên
  nhiều hơn; giảm xuống thì ngược lại.

## 8. Học từ chat thật (vòng phản hồi của admin)

Mô hình ban đầu chỉ học từ `intents.tsv` (dữ liệu Bitext dịch + câu tự viết). Khách thật lại hay viết tắt, không dấu,
hỏi theo kiểu không có trong dữ liệu. Vòng phản hồi dưới đây giúp mô hình **học thêm từ chính câu hỏi của khách**:

```
Khách chat ──► ChatHub lưu tin vào bảng ChatMessages + ý định bot đoán + độ tin cậy
                      │
Admin mở "Huấn luyện chatbot" ──► lọc câu "cần xem": bot chuyển cho nhân viên hoặc độ tin cậy < 70 %
                      │
Admin chọn ý định đúng (LabeledIntent) ──► bấm "Huấn luyện lại"
                      │
IntentClassifier.Train(feedback): intents.tsv + câu đã gán nhãn ──► 5-fold CV ──► lưu model, thay model đang chạy
```

| Thành phần | Vị trí |
|---|---|
| Bảng `ChatMessages` (lịch sử chat, dự đoán của bot, nhãn admin) | `Models/model.cs`, migration `AddChatMessages` |
| Lưu / đọc lịch sử (thay cho bản chỉ lưu trong RAM) | `SignalR/ChatHistoryStore.cs` |
| Ghi ý định bot đoán vào câu của khách | `ChatHub.SendBotReply` |
| API danh sách câu, gán nhãn, train lại | `GET /api/chatbot/training/messages`, `PUT .../{id}/label`, `POST /api/chatbot/train` |
| Gộp câu gán nhãn vào dữ liệu train | `IntentClassifier.MergeFeedback`: câu trùng (sau chuẩn hoá) với một câu trong `intents.tsv` thì **nhãn của admin thắng** |
| Trang quản trị | `tech-zone-shop/src/admin/chatbot/TrainingPage.jsx` (menu **Huấn luyện chatbot**) |

- Khởi động backend cũng nạp các câu đã gán nhãn, nên lần train tự động (khi `intents.tsv` đổi) không làm mất phần đã học.
- Báo cáo train có thêm `feedbackSamples` (số câu chat thật đã dùng). Trang quản trị hiện chỉ số **trước / sau** lần train
  (độ chính xác CV, Macro-F1, tập kiểm tra độc lập), để kiểm tra mô hình có tốt lên thật không.
- Tập kiểm tra độc lập `eval_thuc_te.tsv` **không** bao giờ được dùng để train, nên so sánh trước / sau vẫn công bằng.

**Kết quả kiểm thử** (`EcommerceApi.Tests`, nhóm 7): khách gõ *"ship ra dao pq thi tinh bn tien vay shop"*,
bot đoán **Hỏi giá** (tin cậy 0,50, nên đưa vào danh sách cần xem). Admin gán nhãn **Phí ship** và train lại (1 497 → 1 498 câu,
độ chính xác CV giữ 96,4 %). Sau đó mô hình phân loại đúng câu này là **Phí ship** với độ tin cậy 0,84.

## 9. Phân tích cốt lõi phần huấn luyện

Mục này gom các mục 2–8 thành một mạch giải thích để trình bày / bảo vệ: mô hình học cái gì, học như thế nào,
vì sao chọn cách này, và giới hạn của nó.

### 9.1. AI làm gì – không làm gì

Mô hình **không sinh câu trả lời** (không phải mô hình ngôn ngữ kiểu ChatGPT). Nó chỉ làm **phân loại ý định**:
đọc câu khách hỏi và chọn 1 trong **13 nhãn**. Câu trả lời lấy từ database (giá, đơn hàng, size) hoặc câu mẫu trong
`ChatbotService.cs`.

> **AI = hiểu khách muốn gì. Database = trả lời đúng số liệu thật.** Vì vậy bot không "bịa" giá hay trạng thái đơn,
> và admin sửa giá thì bot trả lời giá mới ngay mà không cần train lại.

### 9.2. Luồng huấn luyện

```
intents.tsv (1.497 câu, 13 nhãn) ─┐
câu chat thật admin đã gán nhãn ──┴─► MergeFeedback        nhãn admin thắng khi trùng câu
                                   ► ApplyClassWeights     cân bằng lớp
                                   ► TextNormalizer        bỏ dấu, teencode
                                   ► MapValueToKey         nhãn chữ → số
                                   ► FeaturizeText         câu → vector n-gram
                                   ► SdcaMaximumEntropy    học trọng số
                                   ► MapKeyToValue         số → nhãn chữ
                                   ► 5-fold CV + tập độc lập (đánh giá)
                                   ► Fit toàn bộ dữ liệu → intent_model.zip + intent_model.report.json
```

Code: `IntentClassifier.Train` và `IntentClassifier.BuildPipeline`.

### 9.3. Từng bước và lý do

**a) Dữ liệu và phản hồi của admin** (`LoadRows`, `MergeFeedback`). Mô hình chỉ đọc cột 1 (câu) và cột 2 (nhãn) của
`intents.tsv`. Câu chat thật do admin gán nhãn được gộp thêm; câu nào trùng (sau chuẩn hoá) với câu có sẵn thì **nhãn
của admin thắng**, vì đó chính là chỗ bot đã hiểu sai cần sửa.

**b) Cân bằng lớp** (`ApplyClassWeights`). Dữ liệu lệch: 9 ý định có 138–167 câu (từ Bitext), 4 ý định chỉ có 17–20 câu
(tự viết). Trọng số mỗi câu = số câu của ý định nhiều nhất / số câu của ý định đó:

| Ý định | Số câu | Trọng số |
|---|---|---|
| `phi_ship` (nhiều nhất) | 167 | 1,00 |
| `huy_doi_don` | 147 | 1,14 |
| `khuyen_mai` | 138 | 1,21 |
| `chao_hoi`, `cam_on`, `hoi_size` | 20 | 8,35 |
| `hoi_gia` | 17 | 9,82 |

Tổng trọng số mỗi ý định bằng nhau, nên mô hình không "lười" chỉ đoán các ý định nhiều câu.

**c) Chuẩn hoá tiếng Việt** (`TextNormalizer`): chữ thường → bỏ dấu (`đ → d`) → bỏ ký tự đặc biệt → thay teencode.
`"Giá bao nhiêu?"`, `"gia bao nhieu"`, `"gia bn"` đều thành `gia bao nhieu`. Cùng một hàm được dùng **lúc train và lúc
dự đoán**; nếu hai lúc chuẩn hoá khác nhau thì mô hình gặp toàn từ lạ (lỗi *train/serve skew*).

**d) Biến câu thành vector** (`FeaturizeText`). Ví dụ với `gia bao nhieu` (minh hoạ; ML.NET còn thêm ký tự đánh dấu
đầu / cuối câu):

| Loại đặc trưng | Các phần tử sinh ra | Tác dụng |
|---|---|---|
| N-gram từ 1 | `gia`, `bao`, `nhieu` | Từ khoá của ý định |
| N-gram từ 2 | `gia bao`, `bao nhieu` | Giữ một phần ngữ cảnh ("bao nhieu" khác "bao" đứng riêng) |
| N-gram ký tự 3 | `gia`, `ia␣`, `a␣b`, …, `nhi`, `hie`, `ieu` | Chịu lỗi gõ: "nhiu" vẫn chung mảnh `nhi` với "nhieu" |

Mỗi n-gram là một chiều của vector; giá trị là số lần xuất hiện, rồi vector được chuẩn hoá độ dài (L2). Vector có hàng
nghìn chiều nhưng rất **thưa** (mỗi câu chỉ khác 0 ở vài chục chiều).

**e) Thuật toán SDCA Maximum Entropy** = **hồi quy logistic đa lớp (softmax regression)**:

- Mỗi ý định *k* có vector trọng số **wₖ** và hệ số chặn *bₖ*; điểm của ý định *k* là `zₖ = wₖ · x + bₖ`.
- Softmax đổi 13 điểm thành 13 **xác suất** có tổng bằng 1: `P(k | x) = e^zₖ / Σⱼ e^zⱼ`.
- Huấn luyện = tìm **w** để cực tiểu `Σᵢ weightᵢ · (−log P(yᵢ | xᵢ)) + điều chuẩn`, tức là gán xác suất cao nhất cho
  nhãn đúng, có nhân trọng số lớp ở bước b. **SDCA** (Stochastic Dual Coordinate Ascent) là phương pháp tối ưu bài toán
  này, hội tụ nhanh trên dữ liệu thưa và nhiều chiều như văn bản.
- Hiểu trực quan: sau khi train, n-gram `bao nhieu` có trọng số dương lớn ở `hoi_gia`, còn `phi ship` có trọng số lớn
  ở `phi_ship`; câu mới được cộng điểm theo các n-gram nó chứa.

**f) Đánh giá trước, lưu sau.** 5-fold CV cho mỗi câu được dự đoán đúng 1 lần khi nó *không* nằm trong dữ liệu train
(`OutOfFold`), từ đó tính Accuracy, P/R/F1 từng ý định, Macro-F1, ma trận nhầm lẫn. Tập `eval_thuc_te.tsv` (28 câu kiểu
khách thật) không bao giờ dùng để train. Sau cùng mới `Fit` trên toàn bộ dữ liệu và lưu model.
`MLContext(seed: 42)` + SDCA 1 luồng → train lại luôn ra cùng mô hình, cùng số liệu.

### 9.4. Lúc khách chat

1. `IntentClassifier.Predict`: chuẩn hoá câu → 13 xác suất → **độ tin cậy = xác suất lớn nhất**.
2. Độ tin cậy < **0,5** hoặc ý định `gap_nhan_vien` → chuyển admin qua SignalR (trừ câu có điều kiện sản phẩm rõ ràng
   như "áo khoác dưới 200k": vẫn tìm sản phẩm).
3. Đủ chắc → hàm trả lời theo ý định, đọc dữ liệu thật từ database (mục 3, bước 7).
4. Train lại khi đang chạy: model mới thay vào `PredictionEngine` trong `lock` (`SetModel`), không cần khởi động lại server.

**Vì sao SDCA chứ không phải Perceptron** (hai thuật toán gần bằng nhau, mục 4.3): Perceptron chỉ trả điểm số, không phải
**xác suất**, nên không áp được ngưỡng 0,5 để quyết định chuyển nhân viên. SDCA Maximum Entropy trả đúng xác suất bot cần.

### 9.5. Kết quả chính

| | Accuracy | Macro-F1 |
|---|---|---|
| 5-fold CV, seed 42 (1.497 câu) | 96,4 % | 93,5 % |
| 5-fold CV, trung bình 5 seed | 96,4 ± 0,1 % | 93,8 ± 0,2 % |
| Tập độc lập (28 câu) | 96,4 % | 95,9 % |

- Câu sai duy nhất ở tập độc lập có độ tin cậy 45 % < 0,5 → bot chuyển nhân viên, không trả lời sai cho khách.
- So sánh thuật toán (CV Macro-F1): SDCA 93,8 % > Perceptron 93,3 % > L-BFGS 88,6 % > Naive Bayes 60,8 %.
- Ablation trên tập kiểu khách thật: **bỏ chuẩn hoá tiếng Việt giảm 6,4 điểm**, bỏ n-gram ký tự giảm 2,8 điểm.

### 9.6. Giới hạn và câu hội đồng dễ hỏi

| Giới hạn | Thực tế | Cách trả lời / hướng cải tiến |
|---|---|---|
| Dữ liệu chủ yếu **dịch máy** từ Bitext | Văn phong chưa hoàn toàn giống khách Việt | Đã bù bằng 200 câu tự viết, tập kiểm tra kiểu khách thật và vòng học từ chat thật (mục 8) |
| Tập kiểm tra độc lập chỉ **28 câu** | Sai 1 câu = lệch 3,6 % | Lấy CV 5-fold × 5 seed làm số chính; tập 28 câu để kiểm tra với câu ngoài đời |
| 4 ý định chỉ có 17–20 câu | `chao_hoi`, `hoi_gia`, `cam_on` có F1 thấp nhất (72,7 %, 87,5 %, 89,5 %) | Đã dùng trọng số lớp; cần thu thêm câu từ chat thật |
| **Túi n-gram** không hiểu thứ tự từ và phủ định | "không muốn hủy đơn" vẫn có thể ra `huy_doi_don` | Ngưỡng tin cậy + chuyển nhân viên là lưới an toàn; hướng mở rộng: mô hình ngữ cảnh (`TextClassification` / NAS-BERT của ML.NET) |
| Bỏ dấu làm trùng từ ("bán", "bạn" → `ban`) | Mất một ít thông tin | Ablation cho thấy lợi nhiều hơn hại (+6,4 điểm), vì khách hay gõ không dấu |
| **Ngưỡng 0,5** chọn tay | Chưa tối ưu theo dữ liệu | Hướng cải tiến: quét ngưỡng 0,3–0,8, chọn theo tỉ lệ trả lời sai / tỉ lệ chuyển nhân viên mong muốn |
| Ý định ngoài 13 nhãn (ví dụ hỏi chất liệu) | Mô hình không biết | Xử lý bằng từ khoá trước khi gọi mô hình (`MaterialRegex` trong `ChatbotService`) |

**Tóm tắt một câu:** câu khách hỏi → chuẩn hoá tiếng Việt → vector n-gram từ và ký tự → hồi quy logistic đa lớp (SDCA)
có cân bằng lớp → xác suất 13 ý định → dưới 0,5 thì chuyển người thật, trên 0,5 thì trả lời bằng dữ liệu thật; admin gán
nhãn câu bot hiểu sai để train lại, tạo thành vòng học liên tục.

# Tài liệu học: công nghệ và kiến thức trong đồ án

Mục tiêu: đọc xong tài liệu này thì **hiểu được từng phần của đồ án, giải thích được với hội đồng, và tự làm lại được**.
Phần AI (mục 3) được viết kỹ nhất vì đó là trọng tâm của đồ án.

Mỗi mục đều có: **kiến thức nền** → **dùng ở đâu trong đồ án** (file / hàm) → **cách tự thử**.

**Nguồn kiến thức:** mỗi mục có dòng **Nguồn** trỏ tới danh mục tham khảo ở mục 8, ví dụ [1] là giáo trình
*Speech and Language Processing* của Đại học Stanford, [7] là tài liệu chính thức của Microsoft về ML.NET.
Các nguồn trong mục 8.1 đã được mở ra đối chiếu từng ý (ngày 04/12/2026). Một số chi tiết của ML.NET được kiểm tra trực
tiếp bằng code trên thư viện `Microsoft.ML` 5.0.1 (mục 8.2). Chỗ nào các nguồn nói khác nhau, tài liệu ghi rõ cả hai ý
(xem mục 3.8.3).

---

## 0. Lộ trình học đề xuất

| Thứ tự | Học gì | Mục | Đọc kèm code |
|---|---|---|---|
| 1 | Bức tranh tổng thể: các phần nói chuyện với nhau thế nào | 1, 2 | `EcommerceApi/Program.cs` |
| 2 | **Học máy cơ bản + phân loại văn bản** | 3.1 – 3.5 | `Chatbot/TextNormalizer.cs` |
| 3 | **Mô hình hồi quy logistic / softmax, cách train** | 3.6 – 3.7 | `Chatbot/IntentClassifier.cs` |
| 4 | **Đánh giá mô hình** (accuracy, F1, cross validation) | 3.8 | `Chatbot/IntentMetrics.cs`, `intent_model.report.json` |
| 5 | **ML.NET** và tự làm bài tập 1, 2 | 3.12 – 3.14 | Bài tập ở mục 3.14 |
| 6 | Bot trả lời thế nào, học từ chat thật ra sao | 3.9 – 3.11 | `Chatbot/ChatbotService.cs`, `SignalR/SignalR.cs` |
| 7 | Backend: ASP.NET Core, EF Core, JWT, SignalR | 4 | `Controllers/`, `Data/AppDbContext.cs` |
| 8 | Frontend: React, gọi API, realtime | 5 | `tech-zone-shop/src/` |
| 9 | Tự kiểm tra bằng bộ câu hỏi | 7 | |

Tài liệu chi tiết khác trong repo (đọc sau khi nắm tài liệu này):
[`Chatbot/README.md`](EcommerceApi/Chatbot/README.md) (số liệu thực nghiệm),
[`Chatbot/Data/README.md`](EcommerceApi/Chatbot/Data/README.md) (dữ liệu),
[`README_TON_KHO.md`](EcommerceApi/README_TON_KHO.md), [`README_CSDL.md`](EcommerceApi/README_CSDL.md),
[`README_THONG_KE.md`](EcommerceApi/README_THONG_KE.md), [`README_THONG_BAO.md`](EcommerceApi/README_THONG_BAO.md),
[`tryon/README.md`](tech-zone-shop/src/tryon/README.md).

---

## 1. Bức tranh tổng thể

```
┌─────────────── Trình duyệt ───────────────┐         ┌──────────────────── Backend (EcommerceApi) ────────────────────┐
│ React (tech-zone-shop)                    │  HTTP   │ ASP.NET Core Web API                                           │
│  - Shop: sản phẩm, giỏ, đặt hàng          │ ──────► │  Controllers (Auth, Products, Orders, Stats, Chatbot, ...)     │
│  - Trang admin                            │  JSON   │        │                                                       │
│  - Khung chat                             │         │        ▼  EF Core (LINQ → SQL)                                 │
│                                           │ WebSocket│  PostgreSQL: Users, Products, Orders, Comments, ChatMessages  │
│  @microsoft/signalr                       │ ◄──────►│  SignalR: ChatHub (/chatHub), AdminHub (/adminHub)             │
└───────────────────────────────────────────┘         │        │                                                       │
                                                      │        ▼                                                       │
                                                      │  Chatbot: TextNormalizer → IntentClassifier (ML.NET)           │
                                                      │           → ChatbotService (trả lời bằng dữ liệu thật)         │
                                                      └────────────────────────────────────────────────────────────────┘
```

**Luồng một tin nhắn chat** (đây là luồng quan trọng nhất để trình bày):

```
1. Khách gõ "hoodie giá bn" trong UserChat.jsx
2. SignalR gửi lên ChatHub.SendUserMessage            (SignalR/SignalR.cs)
3. Lưu tin vào bảng ChatMessages, gửi cho khách + mọi admin
4. Nếu admin vừa chat với khách này < 10 phút → bot im lặng, để người thật nói chuyện
5. ChatbotService.ReplyAsync:
     TextNormalizer: "hoodie gia bao nhieu"
     IntentClassifier.Predict: hoi_gia, độ tin cậy 0,98
     ≥ 0,5 → PriceAnswerAsync: tìm sản phẩm "hoodie" trong bảng Products → giá thật
     < 0,5 → "Mình chuyển cho nhân viên nhé", admin thấy nhãn "Cần NV"
6. Ghi ý định + độ tin cậy vào chính câu của khách (để admin gán nhãn lại nếu sai)
7. SignalR gửi câu trả lời (kèm thẻ sản phẩm) về khách và admin
```

---

## 2. Bảng công nghệ

| Lớp | Công nghệ | Phiên bản | Dùng để | Ở đâu |
|---|---|---|---|---|
| Ngôn ngữ backend | C# trên **.NET 10** | net10.0 | Toàn bộ backend | `EcommerceApi/` |
| Web API | **ASP.NET Core** | 10 | REST API, middleware, DI | `Program.cs`, `Controllers/` |
| ORM | **Entity Framework Core** + Npgsql | 10.0.3 | Truy vấn DB bằng LINQ, migration | `Data/AppDbContext.cs`, `Migrations/` |
| Database | **PostgreSQL** | 14+ | Lưu dữ liệu, ràng buộc, khoá dòng | |
| AI | **ML.NET** (`Microsoft.ML`) | 5.0.1 | Phân loại ý định câu chat | `Chatbot/` |
| Xác thực | **JWT** (JwtBearer) + **BCrypt** | 10.0.12 / 4.2.0 | Đăng nhập, phân quyền admin | `AuthController.cs` |
| Realtime | **SignalR** | 10 | Chat, thông báo đơn mới | `SignalR/` |
| Kiểm thử | **xUnit** + WebApplicationFactory | 2.9.3 | Test tích hợp trên DB thật | `EcommerceApi.Tests/` |
| Xử lý dữ liệu train | **Python** 3 | | Lấy mẫu Bitext, ghép dữ liệu | `Chatbot/Data/tools/` |
| Frontend | **React** | 19 | Giao diện shop + admin | `tech-zone-shop/src/` |
| Build frontend | **Vite** | 8 | Chạy dev server, đóng gói | `vite.config.js` |
| CSS | **Tailwind CSS** | 3 | Style bằng class tiện ích | các file `.jsx` |
| Realtime client | `@microsoft/signalr` | 10 | Kết nối ChatHub / AdminHub | `chatui/`, `data/adminHub.js` |
| Phòng thử đồ | **Three.js** + **MediaPipe** Pose | 0.187 / 1.2.3 | Mô hình 3D, nhận dạng khớp người trên ảnh | `src/tryon/` |
| Khác | lucide-react (icon), swiper (slide ảnh trang chủ), react-admin `fetchUtils` (gọi API trang admin sản phẩm) | | | |

---

## 3. PHẦN AI (trọng tâm)

### 3.1. AI trong đồ án thuộc loại nào?

Các cách làm chatbot, từ đơn giản đến phức tạp:

| Cách | Ý tưởng | Ưu / nhược |
|---|---|---|
| Luật (rule-based) | `if (câu chứa "ship") trả lời phí ship` | Dễ làm; nhưng khách viết khác đi một chút là trượt |
| **Học máy truyền thống** ← **đồ án dùng cách này** | Cho máy xem nhiều câu đã gán nhãn, máy tự học từ nào thuộc ý định nào | Cần dữ liệu có nhãn; nhẹ, nhanh, giải thích được, chạy được trong .NET |
| Học sâu (BERT, …) | Mạng nơ-ron hiểu ngữ cảnh, thứ tự từ | Chính xác hơn nhưng nặng, cần GPU / mô hình vài trăm MB |
| Mô hình ngôn ngữ lớn (ChatGPT, Claude) | Sinh câu trả lời tự do | Có thể "bịa" thông tin, tốn phí API, khó kiểm soát |

Đồ án làm bài toán **phân loại văn bản (text classification)**, cụ thể là **phân loại ý định (intent classification)**:
đầu vào là 1 câu, đầu ra là 1 trong 13 nhãn (`hoi_gia`, `phi_ship`, `tra_cuu_don`, …).

> AI **không sinh câu trả lời**. AI chỉ trả lời câu hỏi "khách muốn gì?". Câu trả lời lấy từ database (giá, đơn, size)
> hoặc câu mẫu. Vì vậy bot không bao giờ bịa giá hay trạng thái đơn hàng.

### 3.2. Học máy có giám sát (supervised learning)

**Ý tưởng:** giống dạy trẻ con nhận biết con vật bằng cách cho xem nhiều ảnh có ghi tên. Ở đây ta cho máy xem nhiều câu
đã ghi sẵn ý định:

```
"phí ship bao nhiêu"         → phi_ship
"giao hàng mất mấy ngày"     → phi_ship
"tôi muốn hủy đơn"           → huy_doi_don
...
```

| Thuật ngữ | Nghĩa | Trong đồ án |
|---|---|---|
| Mẫu (sample) | Một câu | Một dòng trong `intents.tsv` |
| Nhãn (label) | Đáp án đúng của mẫu | Cột `Label` |
| Đặc trưng (feature) | Những con số mô tả mẫu, máy chỉ hiểu số | Vector n-gram (mục 3.5) |
| Huấn luyện (train / fit) | Máy tìm bộ tham số để đoán đúng nhãn của các mẫu | `pipeline.Fit(data)` |
| Mô hình (model) | Kết quả của việc train: bộ tham số đã học | `intent_model.zip` |
| Dự đoán (predict / inference) | Dùng mô hình đoán nhãn của câu mới | `IntentClassifier.Predict` |
| Tổng quát hoá (generalization) | Đoán đúng cả câu **chưa từng thấy** – đây mới là mục tiêu | Đo bằng cross validation, tập độc lập |
| Học vẹt (overfitting) | Nhớ thuộc lòng dữ liệu train nhưng gặp câu mới thì sai | Bài tập 1: 12 câu mà tin cậy 100 % là dấu hiệu |
| Học chưa tới (underfitting) | Mô hình quá đơn giản, sai cả trên dữ liệu train | L-BFGS với điều chuẩn mặc định (mục 3.6.6) |

**Nguồn:** [6] (Google ML Crash Course – mô-đun *Datasets, generalization, and overfitting*), [1] chương 4.

### 3.3. Dữ liệu – phần quyết định chất lượng mô hình

**Nguồn:**

| Nguồn | Số câu | Vai trò |
|---|---|---|
| Bitext Retail E-commerce (Hugging Face, 44.884 câu tiếng Anh, giấy phép CDLA-Sharing 1.0) | 1.350 câu lấy mẫu → dịch tiếng Việt → còn 1.297 câu sau khi bỏ trùng | Phần lớn dữ liệu cho 9 ý định |
| Câu tự viết (`tools/cau_tu_viet.tsv`) | 200 | 4 ý định Bitext không có + câu đúng văn phong khách Việt |
| Câu kiểm tra kiểu khách thật (`eval_thuc_te.tsv`) | 28 | **Chỉ để chấm điểm**, không bao giờ train |
| Câu chat thật do admin gán nhãn (bảng `ChatMessages`) | tăng dần | Train thêm khi bấm "Huấn luyện lại" |

**Các bước xử lý dữ liệu** (chi tiết: [`Data/README.md`](EcommerceApi/Chatbot/Data/README.md)):

1. **Ánh xạ nhãn:** Bitext có 46 ý định rất chi tiết; gộp 28 ý định liên quan thành 9 ý định của shop, theo nguyên tắc
   *các ý định được shop trả lời giống nhau thì gộp chung* (ví dụ `cancel_order` + `change_order` → `huy_doi_don`).
2. **Lấy mẫu phân tầng (stratified sampling):** mỗi ý định shop lấy đúng 150 câu, chia đều cho các ý định Bitext bên trong,
   seed cố định 42 → ai chạy lại cũng ra đúng các câu đó.
3. **Lọc:** bỏ câu tục tĩu (tag `W` của Bitext), bỏ câu trùng.
4. **Dịch "mù":** file đưa đi dịch không có nhãn, để người dịch không dịch lái theo nhãn.
5. **Ghép + bỏ trùng sau chuẩn hoá** → `intents.tsv` 1.497 câu.

**Các khái niệm cần nắm:**

- **Lệch lớp (class imbalance):** ý định nhiều nhất 167 câu, ít nhất 17 câu → xử lý bằng trọng số (mục 3.7).
- **Rò rỉ dữ liệu (data leakage):** câu kiểm tra mà lọt vào dữ liệu train thì điểm số đẹp giả. Đồ án đã kiểm tra:
  28 câu của `eval_thuc_te.tsv` không trùng câu nào với dữ liệu train (sau chuẩn hoá).
- **Lệch miền (domain shift):** train trên kiểu câu này nhưng dùng thật với kiểu câu khác thì kém. Đồ án đo được:
  dữ liệu chủ yếu là Bitext dịch đạt 99,7 % khi kiểm tra trên chính kiểu câu Bitext, nhưng chỉ 64,3 % với câu kiểu
  khách thật. Thêm câu tự viết đúng văn phong Việt → 96,4 %. **Bài học: văn phong dữ liệu quan trọng hơn số lượng.**
- **Đủ dữ liệu chưa? → vẽ đường cong học (learning curve):** train với lượng dữ liệu tăng dần, xem điểm còn tăng không.
  Thí nghiệm (chạy riêng, chưa đưa vào repo) trên Bitext tiếng Anh: 1.350 câu đạt 99,4 %, toàn bộ 9.779 câu đạt 99,7 %
  → lấy mẫu 150 câu / ý định là đủ đại diện cho Bitext.

**Nguồn:** [16] (bộ dữ liệu Bitext), [5] (chia dữ liệu, phân tầng), [6] (chia train / validation / test).
Ghi chú: số câu (44.884), số ý định (46) và các cột của Bitext đã được kiểm tra trực tiếp trên file gốc trong repo
(`Data/source/*.csv.gz`); trang Hugging Face bị mạng công ty chặn khi kiểm tra lại, nên giấy phép CDLA-Sharing 1.0 lấy theo
trang bộ dữ liệu lúc tải về – nên mở lại trang [16] ở mạng khác để chụp màn hình đưa vào báo cáo.

### 3.4. Tiền xử lý tiếng Việt (`TextNormalizer.cs`)

Khách gõ rất nhiều kiểu: `"Giá bao nhiêu?"`, `"gia bao nhieu"`, `"gia bn"`. Với máy, `giá` và `gia` là 2 từ khác nhau
hoàn toàn. Chuẩn hoá đưa mọi kiểu viết về **một dạng**:

| Bước | Cách làm | `"Áo này giá BN vậy shop?"` |
|---|---|---|
| 1. Chữ thường | `ToLowerInvariant()` | `áo này giá bn vậy shop?` |
| 2. Bỏ dấu | `đ → d`; Unicode **FormD** tách `á` thành `a` + dấu sắc, rồi bỏ các ký tự dấu (`NonSpacingMark`) | `ao nay gia bn vay shop?` |
| 3. Bỏ ký tự đặc biệt | Regex `[^a-z0-9\s]` → khoảng trắng | `ao nay gia bn vay shop` |
| 4. Thay teencode | Từ điển: `bn → bao nhieu`, `ko → khong`, `sz → size`, `ck → chuyen khoan`… | `ao nay gia bao nhieu vay shop` |

**Quy tắc vàng:** cùng một hàm chuẩn hoá phải dùng **cả lúc train lẫn lúc dự đoán**. Nếu lệch nhau (lỗi
*train/serve skew*), mô hình gặp toàn từ lạ.

**Đánh đổi:** bỏ dấu làm `bán` và `bạn` cùng thành `ban`. Nhưng thực nghiệm cho thấy lợi nhiều hơn hại: bỏ bước chuẩn
hoá thì độ chính xác trên câu kiểu khách thật **giảm 6,4 điểm** (95,7 → 89,3 %), vì khách hay gõ không dấu.

**Nguồn:** [15] (`String.Normalize`, dạng FormD tách chữ và dấu). Bước 1–4 là thiết kế riêng của đồ án; hiệu quả được
chứng minh bằng thí nghiệm ablation (mục 3.8.5), không lấy từ tài liệu nào.

**Tự thử:** thêm `["bh"] = "bao gio"` vào từ điển `Teencode`, chạy lại backend rồi bấm "Huấn luyện lại" ở trang admin
(backend chỉ tự train khi `intents.tsv` mới hơn file model, sửa code chuẩn hoá thì phải train lại bằng tay).

### 3.5. Biến chữ thành số: túi từ và n-gram (`FeaturizeText`)

Thuật toán chỉ làm việc với số, nên mỗi câu phải biến thành một **vector** (dãy số).

#### 3.5.1. Túi từ (bag of words)

Ví dụ có 3 câu đã chuẩn hoá:

```
C1: "gia bao nhieu"
C2: "phi ship bao nhieu"
C3: "huy don"
```

Từ điển (mọi từ xuất hiện): `[gia, bao, nhieu, phi, ship, huy, don]` → mỗi từ là một cột:

| | gia | bao | nhieu | phi | ship | huy | don |
|---|---|---|---|---|---|---|---|
| C1 | 1 | 1 | 1 | 0 | 0 | 0 | 0 |
| C2 | 0 | 1 | 1 | 1 | 1 | 0 | 0 |
| C3 | 0 | 0 | 0 | 0 | 0 | 1 | 1 |

Mỗi ô = số lần từ xuất hiện trong câu (term frequency – TF). Gọi là "túi" vì **bỏ qua thứ tự từ**.

#### 3.5.2. N-gram từ – giữ một phần ngữ cảnh

- 1-gram (unigram): từng từ: `gia`, `bao`, `nhieu`
- 2-gram (bigram): từng cặp từ liền nhau: `gia bao`, `bao nhieu`

`bao nhieu` mang nghĩa hỏi số lượng / giá, khác hẳn `bao` đứng riêng (`bao lâu`, `bao bì`). Đồ án dùng **1-gram + 2-gram**
(`NgramLength = 2`, `UseAllLengths = true`).

#### 3.5.3. N-gram ký tự – chịu được lỗi gõ

Cắt từ thành các mảnh 3 ký tự: `nhieu` → `nhi`, `hie`, `ieu`. Khách gõ thiếu `nhiu` → `nhi`, `hiu` – vẫn chung mảnh
`nhi` với `nhieu`, nên mô hình vẫn nhận ra phần nào. Đồ án dùng **3-gram ký tự**. Thực nghiệm: bỏ phần này thì câu kiểu khách
thật giảm 2,8 điểm.

Kiểm tra trực tiếp trên ML.NET (mục 8.2): câu `gia bn` cho ra đúng 6 mảnh, ML.NET tự thêm ký tự **đầu câu** `␂`, **cuối câu**
`␃` và coi khoảng trắng `␠` là một ký tự:

```
␂gi | gia | ia␠ | a␠b | ␠bn | bn␃
```

#### 3.5.4. Chuẩn hoá độ dài vector (L2)

Câu dài có nhiều từ hơn nên các số lớn hơn. Để câu dài / ngắn công bằng, vector được chia cho độ dài của nó:
`‖v‖ = √(v₁² + v₂² + …)`. Ví dụ C1 có 5 đặc trưng 1-gram + 2-gram, mỗi cái = 1 → độ dài `√5 ≈ 2,236` → mỗi số thành
`1 / 2,236 ≈ 0,447`.

Kiểm tra trên ML.NET: mặc định `Norm = L2`, trọng số `Weighting = Tf` (đếm số lần xuất hiện). Với 6 mảnh của `gia bn` ở
trên, mỗi giá trị là `1/√6 ≈ 0,408` và tổng bình phương đúng bằng 1.

#### 3.5.5. Vector thưa (sparse)

Với 1.497 câu, từ điển n-gram từ + ký tự có **hàng nghìn chiều**, nhưng mỗi câu chỉ khác 0 ở vài chục chiều. ML.NET lưu
dạng thưa (chỉ lưu các ô khác 0) nên vẫn nhanh.

> Vì sao không dùng word embedding (word2vec, BERT)? Embedding hiểu từ đồng nghĩa tốt hơn, nhưng cần mô hình huấn luyện
> sẵn cho tiếng Việt (nặng, vài trăm MB). Với 13 ý định có từ khoá khá rõ, túi n-gram đã đạt 96 % – đủ cho bài toán.
> Đây là hướng phát triển nêu trong báo cáo.

**Nguồn:** [3] mục 8.2.3 (túi từ bỏ qua thứ tự từ; bigram giữ một phần thứ tự; n-gram ký tự "chịu được lỗi chính tả";
ma trận thưa vì phần lớn giá trị bằng 0), [8] (`FeaturizeText` đếm n-gram từ và ký tự, có chuẩn hoá vector), mục 8.2.

### 3.6. Mô hình: hồi quy logistic đa lớp (SDCA Maximum Entropy)

#### 3.6.1. Từ điểm số đến xác suất

Mỗi ý định *k* có một **vector trọng số wₖ** (mỗi đặc trưng một trọng số) và một số **bₖ**. Điểm của ý định *k*:

```
zₖ = wₖ · x + bₖ        (tích vô hướng: nhân từng đặc trưng với trọng số tương ứng rồi cộng lại)
```

Trực quan: sau khi train, đặc trưng `bao nhieu` có trọng số dương lớn trong `w_hoi_gia`; `phi ship` có trọng số lớn trong
`w_phi_ship`. Câu nào chứa các n-gram đó thì điểm ý định tương ứng cao.

**Softmax** đổi các điểm thành **xác suất** (dương, tổng bằng 1):

```
P(k | x) = e^zₖ / (e^z₁ + e^z₂ + … + e^z₁₃)
```

**Ví dụ tính tay** (3 ý định cho gọn), câu `"ao nay gia bao nhieu"` có điểm:

| Ý định | Điểm z | e^z | Xác suất |
|---|---|---|---|
| hoi_gia | 2,0 | 7,389 | 7,389 / 9,406 = **78,6 %** |
| phi_ship | 0,5 | 1,649 | 17,5 % |
| huy_doi_don | −1,0 | 0,368 | 3,9 % |
| **Tổng** | | 9,406 | 100 % |

→ Dự đoán `hoi_gia`, **độ tin cậy = 78,6 %** (xác suất lớn nhất). Đây chính là `Score.Max()` trong `IntentClassifier.Predict`.

Với 2 lớp, softmax trở thành hàm **sigmoid** `σ(z) = 1 / (1 + e^−z)` – đó là hồi quy logistic nhị phân quen thuộc.
"Maximum Entropy" (MaxEnt) là tên gọi khác của hồi quy logistic đa lớp trong xử lý ngôn ngữ.

**Nguồn:** [1] mục 4.7 (multinomial logistic regression còn gọi là softmax regression; tài liệu NLP cũ gọi là *maxent
classifier*; công thức `softmax(Wx + b)`), [7] (Microsoft mô tả `SdcaMaximumEntropy` là bộ phân loại đa lớp maximum entropy,
trả về xác suất của từng lớp).

#### 3.6.2. Train là gì: cực tiểu hàm mất mát

Mô hình tốt khi gán **xác suất cao cho nhãn đúng**. Đo độ "tệ" bằng **cross-entropy (log-loss)**:

```
Loss của 1 câu = −ln P(nhãn đúng | câu)
```

Ví dụ trên: nếu nhãn đúng là `hoi_gia` → loss = −ln 0,786 = **0,24** (tốt). Nếu nhãn đúng là `phi_ship` → loss = −ln 0,175 =
**1,74** (tệ). Train = tìm các **w** sao cho **tổng loss trên mọi câu** (nhân trọng số lớp) **nhỏ nhất**.

`LogLoss` trong `intent_model.report.json` (0,139) chính là loss trung bình này trên các fold kiểm tra.

**Nguồn:** [1] mục 4.5 và 4.8 (với nhiều lớp, cross-entropy chính là trừ log xác suất của lớp đúng), [10] (Log-loss trong
ML.NET, càng gần 0 càng tốt).

#### 3.6.3. Cập nhật trọng số (trực quan bằng gradient descent)

Đạo hàm của loss theo trọng số của ý định *k* rất gọn:

```
∂Loss/∂wₖ = (P(k | x) − [k là nhãn đúng ? 1 : 0]) · x
w ← w − η · đạo hàm        (η: bước học)
```

Nghĩa là mỗi lần gặp một câu:
- Với **nhãn đúng**: P < 1 nên đạo hàm âm → **tăng** trọng số của các n-gram trong câu cho nhãn đó.
- Với **nhãn sai mà mô hình đang tin**: **giảm** trọng số.

Lặp lại trên mọi câu nhiều lượt → trọng số hội tụ.

**Nguồn:** [1] mục 4.6 (gradient descent, `θ ← θ − η∇L`) và 4.8 (gradient của một mẫu có dạng `(ŷ − y)·x`, giống trường
hợp nhị phân); phụ lục cuối chương 4 có chứng minh đạo hàm.

#### 3.6.4. Điều chuẩn (regularization)

Thêm phạt `λ · ‖w‖²` (L2) vào loss để trọng số không phình quá lớn → giảm học vẹt. L1 (`λ · Σ|w|`) đẩy nhiều trọng số về 0.

**Nguồn:** [1] chương 4, phần Regularization (L1 = lasso, L2 = ridge); [7] (SDCA của ML.NET hỗ trợ điều chuẩn *elastic net*
= kết hợp L1 và L2; hàm `SdcaMaximumEntropy` có tham số `l1Regularization`, `l2Regularization`).

#### 3.6.5. SDCA là gì

**SDCA – Stochastic Dual Coordinate Ascent**: một thuật toán tối ưu cho mô hình tuyến tính có điều chuẩn L2. Thay vì đi
theo gradient với bước học phải chỉnh tay, SDCA giải **bài toán đối ngẫu** (dual), mỗi bước cập nhật biến của **một** mẫu
→ hội tụ nhanh, ít tham số phải chỉnh, rất hợp với vector thưa nhiều chiều như văn bản. Mô hình cuối cùng vẫn là hồi quy
logistic ở trên – SDCA chỉ là **cách tìm w**.

Code: `IntentClassifier.Sdca` dùng `SdcaMaximumEntropy` với `ExampleWeightColumnName = "Weight"` (trọng số lớp) và
`NumberOfThreads = 1` (để train lần nào cũng ra cùng kết quả).

**Nguồn:** [2] (bài báo gốc về SDCA: Shalev-Shwartz & Zhang, *Journal of Machine Learning Research*, 2013), [9] (Microsoft:
SDCA "không cần tinh chỉnh vẫn cho kết quả tốt"), [7]. Riêng việc đặt 1 luồng để tái lập kết quả là quyết định của đồ án,
đã kiểm chứng bằng cách train 2 lần ra số liệu giống hệt; tài liệu Microsoft không nói về số luồng.

#### 3.6.6. So sánh với các thuật toán khác (đã chạy, `Chatbot/README.md` mục 4.3)

| Thuật toán | Ý tưởng | CV Macro-F1 | Vì sao thua / không chọn |
|---|---|---|---|
| **SDCA MaxEnt** (chọn) | Hồi quy logistic, tối ưu bằng SDCA | **93,8 %** | Cao nhất, ổn định, **trả xác suất** |
| One-vs-All + Averaged Perceptron | 13 bộ phân loại "có / không", mỗi ý định một bộ | 93,3 % | Ngang ngửa nhưng **chỉ trả điểm, không phải xác suất** → không áp được ngưỡng 0,5 |
| L-BFGS MaxEnt | Cùng mô hình, thuật toán tối ưu khác | 88,6 % | Điều chuẩn mặc định quá mạnh → học chưa tới |
| Naive Bayes | Đếm xác suất xuất hiện từ theo từng ý định, giả sử các từ độc lập | 60,8 % | Bản ML.NET chỉ xét có / không xuất hiện, không hỗ trợ trọng số lớp → ý định ít câu gần như không đoán được |

**Nguồn:** [9] (Microsoft mô tả SDCA, L-BFGS, One-versus-all, Naive Bayes; Naive Bayes hợp khi đặc trưng độc lập và dữ liệu
nhỏ), [14] (Naive Bayes của ML.NET coi giá trị > 0 là "có"), mục 8.2 (hàm `NaiveBayes` của ML.NET không có tham số trọng số
mẫu), [1] phụ lục B (Naive Bayes). Số liệu trong bảng là thực nghiệm của đồ án (`Chatbot/README.md` mục 4.3).

### 3.7. Cân bằng lớp bằng trọng số (`ApplyClassWeights`)

```
Trọng số câu = (số câu của ý định nhiều nhất) / (số câu của ý định chứa câu đó)
```

| Ý định | Số câu | Trọng số |
|---|---|---|
| phi_ship | 167 | 1,00 |
| huy_doi_don | 147 | 1,14 |
| chao_hoi, cam_on, hoi_size | 20 | 8,35 |
| hoi_gia | 17 | 9,82 |

Loss của mỗi câu được nhân trọng số → tổng "tiếng nói" của mỗi ý định bằng nhau. Không có bước này, mô hình có thể
"lười" đoán các ý định nhiều câu mà vẫn đạt accuracy cao.

**Nguồn:** công thức trọng số tỉ lệ nghịch số câu là cách làm phổ biến (scikit-learn gọi là `class_weight="balanced"`, khác
một hệ số nhân chung); ML.NET nhận trọng số qua `exampleWeightColumnName` [7]. Đồ án đã thử 3 cách đặt trọng số và thấy kết
quả gần như nhau (`Chatbot/README.md` mục 4.5).

### 3.8. Đánh giá mô hình

#### 3.8.1. Ma trận nhầm lẫn (confusion matrix)

Hàng = ý định thật, cột = ý định mô hình đoán. Đường chéo = đoán đúng. Trích từ báo cáo của đồ án:

```
thực tế \ dự đoán   cam_on  chao_hoi  gap_nhan_vien  ...
cam_on                 17        1              1
chao_hoi                1       16              2
gap_nhan_vien           0        4            150
```

Đọc: 4 câu `gap_nhan_vien` bị đoán thành `chao_hoi` (câu ngắn kiểu "shop ơi", "có ai không" giống lời chào).

#### 3.8.2. Precision, Recall, F1 – ví dụ với `chao_hoi`

- Cột `chao_hoi` (số lần mô hình **nói** "chào hỏi") có tổng 24 lần, đúng 16 → **Precision = 16/24 = 66,7 %**
  ("bot nói chào hỏi thì tin được bao nhiêu").
- Hàng `chao_hoi` (số câu **thật sự** là chào hỏi) có 20 câu, bắt được 16 → **Recall = 16/20 = 80 %**
  ("bot bắt được bao nhiêu câu chào hỏi").
- **F1** = trung bình điều hoà = 2·P·R / (P + R) = 2·0,667·0,8 / 1,467 = **72,7 %**.

**Nguồn:** [1] mục 4.9 (ma trận nhầm lẫn; precision = tp / (tp + fp), recall = tp / (tp + fn); F-measure), [4] mục 3.4.4.9.

#### 3.8.3. Accuracy, Macro, Micro

- **Accuracy** = số câu đúng / tổng số câu (= MicroAccuracy của ML.NET). Mỗi **câu** có giá trị như nhau, nên ý định
  nhiều câu chi phối con số.
- **Macro-F1** = trung bình cộng F1 của 13 ý định. Mỗi **ý định** có giá trị như nhau: ý định 17 câu quan trọng ngang ý định
  167 câu. Một mô hình bỏ qua hẳn 4 ý định nhỏ vẫn có thể đạt accuracy ~95 %, nhưng Macro-F1 sẽ tụt rõ.

**Các nguồn nói gì – cần nắm cả hai phía, vì hội đồng có thể hỏi:**

| Nguồn | Quan điểm |
|---|---|
| Jurafsky & Martin [1] mục 4.9 | Micro bị **lớp nhiều mẫu chi phối**; macro phản ánh tốt hơn các lớp nhỏ, nên **phù hợp hơn khi mọi lớp quan trọng như nhau** |
| scikit-learn [4] mục 3.4.4.9 | Macro cho mỗi lớp trọng số bằng nhau, dùng khi **lớp ít mẫu vẫn quan trọng**; đổi lại, giả định mọi lớp quan trọng như nhau không phải lúc nào cũng đúng |
| Microsoft ML.NET [10] | Thường nên chọn **micro-accuracy** làm chỉ số duy nhất, và micro **được ưu tiên khi nghi có lệch lớp** (vì nó phản ánh tỉ lệ đúng trên toàn bộ câu thật sự gặp) |

**Đồ án làm thế nào:** báo **cả hai**. Accuracy (micro) 96,4 % cho biết bot đúng bao nhiêu trên tổng số câu; Macro-F1 dùng để
**so sánh mô hình / cấu hình** vì shop cần mọi ý định đều hoạt động – khách hỏi giá (17 câu train) cũng quan trọng như hỏi phí
ship (167 câu). Nếu hội đồng dẫn tài liệu Microsoft: "Dạ em có báo micro-accuracy 96,4 % theo khuyến nghị của Microsoft, và
báo thêm Macro-F1 theo Jurafsky & Martin để chắc chắn các ý định ít dữ liệu không bị bỏ qua."

#### 3.8.4. Cách chia dữ liệu để chấm điểm

| Cách | Làm thế nào | Trong đồ án |
|---|---|---|
| Chia học / thi (holdout) | 80 % train, 20 % test | Bài tập 2 |
| **k-fold cross validation** | Chia 5 phần; 5 lần, mỗi lần train 4 phần, thi phần còn lại; mỗi câu được thi đúng 1 lần | `ml.MulticlassClassification.CrossValidate(..., 5)` → 96,4 % |
| **Tập kiểm tra độc lập** | Câu viết riêng, kiểu khác dữ liệu train, không bao giờ train | `eval_thuc_te.tsv` → 27/28 câu |
| Nhiều seed | Chạy lại với 5 cách chia khác nhau, báo **trung bình ± độ lệch chuẩn** | API benchmark: 93,8 ± 0,2 % |

Sau khi chấm xong mới train **trên toàn bộ dữ liệu** để ra mô hình dùng thật (`Train` → `pipeline.Fit(data)`).

**Nguồn:** [1] mục 4.10 (tập kiểm tra và cross-validation: chia k phần rời nhau, train trên k − 1 phần, thi phần còn lại),
[5] mục 3.1 (k-fold; *stratified k-fold* giữ tỉ lệ các lớp trong mỗi phần), [11] (`CrossValidate` của ML.NET),
[6] (tách train / validation / test).

#### 3.8.5. Ablation – đo đóng góp của từng phần

Giữ nguyên mọi thứ, **bỏ đi một phần** rồi đo lại. Phần nào bỏ đi mà điểm tụt nhiều → phần đó quan trọng.
Đồ án: bỏ chuẩn hoá tiếng Việt −6,4 điểm, bỏ n-gram ký tự −2,8 điểm (trên câu kiểu khách thật).

#### 3.8.6. Tái lập được (reproducibility)

`MLContext(seed: 42)` + SDCA 1 luồng → train lại luôn ra đúng cùng số liệu. Dữ liệu cũng tái lập được từng byte từ file
Bitext gốc. Hội đồng hỏi "làm lại có ra như vậy không" → trả lời được.

**Nguồn:** hướng dẫn chính thức của Microsoft [12] cũng đặt `seed` cho `MLContext` để "kết quả lặp lại được".

### 3.9. Độ tin cậy, ngưỡng và chuyển cho người thật

```
độ tin cậy ≥ 0,5  → bot trả lời
độ tin cậy < 0,5  → "Mình chuyển cho nhân viên nhé" (HandOff), admin thấy nhãn "Cần NV"
```

**Đánh đổi khi chỉnh ngưỡng** (`Chatbot:ConfidenceThreshold` trong `appsettings.json`):

| Ngưỡng | Bot trả lời sai | Số câu chuyển nhân viên |
|---|---|---|
| Tăng (0,7) | Ít hơn | Nhiều hơn |
| Giảm (0,3) | Nhiều hơn | Ít hơn |

Ví dụ thật: câu sai duy nhất ở tập độc lập ("mình muốn đổi địa chỉ giao hàng của đơn") có độ tin cậy 45 % → bot không trả
lời sai mà chuyển nhân viên. Đây là lý do **cần mô hình trả xác suất** (chọn SDCA thay Perceptron).

Một số ý định luôn có người thật xử lý dù bot chắc chắn: `gap_nhan_vien`, `khieu_nai`, `huy_doi_don` (bot trả lời trước,
rồi vẫn chuyển).

### 3.10. Kết hợp luật và học máy (hybrid)

ML.NET chỉ đoán **ý định**. Các thông tin cụ thể trong câu được tách bằng **luật / biểu thức chính quy (regex)** trong
`ProductQueryParser.cs`:

| Thông tin | Ví dụ câu | Kết quả |
|---|---|---|
| Loại sản phẩm | "quần short", "polo" | `QuanShort`, `AoThun` |
| Khoảng giá | "dưới 400k", "tầm 300k", "từ 300k đến 420k", "1tr5" | ≤ 400.000; 240.000–360.000; … |
| Size | "size XL", "size 30" | chỉ sản phẩm có size đó |
| Sắp xếp / sale | "rẻ nhất", "đang sale" | giá tăng dần; chỉ hàng giảm giá |

Vì sao không để AI làm luôn phần này? Số tiền, size là thông tin **chính xác tuyệt đối**; regex làm đúng 100 % và giải thích
được, còn AI có thể sai. Ngoài ra còn một luật đặt **trước** mô hình: câu hỏi chất liệu (`MaterialRegex`) vì dữ liệu train
không có ý định này.

### 3.11. Học từ chat thật (vòng phản hồi – human in the loop)

```
Khách chat → lưu ChatMessages kèm ý định bot đoán + độ tin cậy
   → Admin mở "Huấn luyện chatbot", lọc câu bot không chắc (chuyển NV hoặc tin cậy < 70 %)
   → Admin chọn ý định đúng → bấm "Huấn luyện lại"
   → IntentClassifier.Train(feedback): intents.tsv + câu đã gán nhãn
       (câu trùng với câu có sẵn thì nhãn admin thắng – MergeFeedback)
   → Đánh giá lại (so sánh trước / sau) → thay mô hình đang chạy, không cần khởi động lại server
```

Kết quả kiểm thử: câu "ship ra dao pq thi tinh bn tien vay shop" ban đầu bị đoán **Hỏi giá** (0,50); admin gán **Phí ship**,
train lại → mô hình đoán đúng **Phí ship** (0,84).

Đây là ý tưởng của **active learning**: con người chỉ gán nhãn những câu mô hình **không chắc**, nên công sức gán nhãn
ít mà mô hình cải thiện đúng chỗ yếu. (Đây là khái niệm chung trong học máy; đồ án áp dụng ở dạng đơn giản – lọc theo độ tin
cậy – chứ không cài thuật toán active learning cụ thể nào.)

### 3.12. ML.NET – thư viện học máy của Microsoft

| Khái niệm | Nghĩa | Trong code |
|---|---|---|
| `MLContext` | "Cửa chính" vào ML.NET, chứa seed, các catalog (`Transforms`, `MulticlassClassification`, `Model`) | `new MLContext(seed: 42)` |
| `IDataView` | Bảng dữ liệu kiểu cột, đọc lười (lazy) | `ml.Data.LoadFromEnumerable(samples)` |
| Estimator | "Công thức" chưa học (biết cách học) | `MapValueToKey`, `FeaturizeText`, `SdcaMaximumEntropy` |
| Transformer | Kết quả sau khi `Fit` – đã học, dùng để biến đổi dữ liệu | `ITransformer model = pipeline.Fit(data)` |
| Pipeline | Nối các estimator bằng `.Append(...)` | `BuildPipeline` |
| `MapValueToKey` / `MapKeyToValue` | Đổi nhãn chữ ↔ số (thuật toán cần nhãn dạng số) | đầu / cuối pipeline |
| `PredictionEngine<TIn, TOut>` | Dự đoán từng câu | `SetModel` / `Predict` |
| `Model.Save` / `Model.Load` | Lưu / nạp file `.zip` | `intent_model.zip` |
| `CrossValidate`, `Evaluate` | Chấm điểm | `Train` |

Lưu ý kỹ thuật:
- `PredictionEngine` **không an toàn đa luồng** [13] → đồ án bọc bằng `lock (_predictLock)`. (Microsoft khuyên dùng
  `PredictionEnginePool` cho web app [13]; đồ án dùng `lock` để thay mô hình ngay khi train lại – với lượng chat của một shop,
  khoá này không làm chậm đáng kể.)
- `IntentClassifier` đăng ký **Singleton** (nạp mô hình 1 lần cho cả app); `ChatbotService` đăng ký **Scoped** vì dùng
  `AppDbContext` (mỗi request một DbContext).
- Khi khởi động (`EnsureModel`): có `intent_model.zip` mới hơn `intents.tsv` thì nạp; không thì train mới.

**Nguồn:** [12] – hướng dẫn chính thức của Microsoft *phân loại đa lớp văn bản*, dùng đúng khung pipeline của đồ án:
`MapValueToKey` → `FeaturizeText` → `SdcaMaximumEntropy` → `MapKeyToValue`. Nên đọc hướng dẫn này đầu tiên khi học ML.NET.
Thêm: [7], [8], [10], [11], [13].

### 3.13. Đọc code AI theo thứ tự

1. [`IntentModels.cs`](EcommerceApi/Chatbot/IntentModels.cs) – các lớp dữ liệu: `IntentData` (Text, Label, Weight),
   `IntentPrediction` (PredictedLabel, Score).
2. [`TextNormalizer.cs`](EcommerceApi/Chatbot/TextNormalizer.cs) – 50 dòng, chuẩn hoá.
3. [`IntentClassifier.cs`](EcommerceApi/Chatbot/IntentClassifier.cs): `Train` → `LoadRows` → `MergeFeedback` →
   `ApplyClassWeights` → `BuildPipeline` → `Sdca` → `OutOfFold` / `EvaluateIndependent` → `SetModel` → `Predict`.
4. [`IntentMetrics.cs`](EcommerceApi/Chatbot/IntentMetrics.cs) – công thức Precision / Recall / F1 / ma trận nhầm lẫn.
5. [`ChatbotService.cs`](EcommerceApi/Chatbot/ChatbotService.cs) – `ReplyAsync`: ngưỡng, chuyển nhân viên, trả lời theo ý định.
6. [`ProductQueryParser.cs`](EcommerceApi/Chatbot/ProductQueryParser.cs) – regex tách loại / giá / size.
7. [`ChatbotController.cs`](EcommerceApi/Controllers/ChatbotController.cs) – API `predict`, `train`, `report`, `benchmark`,
   `training/messages`.
8. [`SignalR/SignalR.cs`](EcommerceApi/SignalR/SignalR.cs) – `SendUserMessage` → `SendBotReply`.

### 3.14. Bài tập tự làm

Tạo project console riêng (cần .NET SDK 8 trở lên):

```bash
dotnet new console -n MiniBot
cd MiniBot
dotnet add package Microsoft.ML --version 5.0.1
```

#### Bài 1 – Chatbot 3 ý định trong 40 dòng

Thay `Program.cs` bằng:

```csharp
using Microsoft.ML;
using Microsoft.ML.Data;

var ml = new MLContext(seed: 42);

// 1. Dữ liệu: mỗi câu một nhãn
var data = new List<Cau>
{
    new() { Text = "gia bao nhieu", Label = "hoi_gia" },
    new() { Text = "cai nay bao nhieu tien", Label = "hoi_gia" },
    new() { Text = "ao nay gia sao shop", Label = "hoi_gia" },
    new() { Text = "quan jean gia bao nhieu", Label = "hoi_gia" },
    new() { Text = "phi ship bao nhieu", Label = "phi_ship" },
    new() { Text = "giao hang mat may ngay", Label = "phi_ship" },
    new() { Text = "ship ra ha noi bao lau", Label = "phi_ship" },
    new() { Text = "co mien phi van chuyen khong", Label = "phi_ship" },
    new() { Text = "toi muon huy don", Label = "huy_don" },
    new() { Text = "huy don hang giup minh", Label = "huy_don" },
    new() { Text = "minh khong muon mua nua huy di", Label = "huy_don" },
    new() { Text = "cho minh huy don vua dat", Label = "huy_don" },
};
var dataView = ml.Data.LoadFromEnumerable(data);

// 2. Pipeline: nhãn -> số, câu -> vector, thuật toán, số -> nhãn
var pipeline = ml.Transforms.Conversion.MapValueToKey("LabelKey", nameof(Cau.Label))
    .Append(ml.Transforms.Text.FeaturizeText("Features", nameof(Cau.Text)))
    .Append(ml.MulticlassClassification.Trainers.SdcaMaximumEntropy("LabelKey", "Features"))
    .Append(ml.Transforms.Conversion.MapKeyToValue("PredictedLabel"));

// 3. Train
var model = pipeline.Fit(dataView);

// 4. Dự đoán câu mới (chưa có trong dữ liệu)
var engine = ml.Model.CreatePredictionEngine<Cau, DuDoan>(model);
foreach (var q in new[] { "ao khoac gia bao nhieu", "ship mat bao lau vay", "huy don cho minh", "gia bn" })
{
    var p = engine.Predict(new Cau { Text = q });
    Console.WriteLine($"{q,-24} -> {p.Intent,-9} (tin cậy {p.Score.Max():P0})");
}

// 5. Lưu mô hình để lần sau nạp lại, không cần train
ml.Model.Save(model, dataView.Schema, "model.zip");

public class Cau
{
    public string Text { get; set; } = "";
    public string Label { get; set; } = "";
}

public class DuDoan
{
    [ColumnName("PredictedLabel")]
    public string Intent { get; set; } = "";
    public float[] Score { get; set; } = Array.Empty<float>();
}
```

Chạy `dotnet run`, kết quả (đã chạy thử):

```
ao khoac gia bao nhieu   -> hoi_gia   (tin cậy 100%)
ship mat bao lau vay     -> phi_ship  (tin cậy 100%)
huy don cho minh         -> huy_don   (tin cậy 100%)
gia bn                   -> hoi_gia   (tin cậy 98%)
```

Câu hỏi suy nghĩ: vì sao tin cậy toàn 100 %? (Gợi ý: chỉ 12 câu, mỗi ý định có từ khoá riêng không trùng → mô hình **quá tự
tin**, dấu hiệu học vẹt. Thử thêm câu khó như `"ship do bao nhieu tien"` – vừa có `ship` vừa có `bao nhieu`.)

#### Bài 2 – Train trên dữ liệu thật của đồ án và chấm điểm

```csharp
using System.Globalization;
using System.Text;
using Microsoft.ML;
using Microsoft.ML.Data;

var ml = new MLContext(seed: 42);

// 1. Đọc intents.tsv của đồ án (cột 1 = câu, cột 2 = nhãn), chuẩn hoá câu
var rows = File.ReadLines(args[0], Encoding.UTF8).Skip(1)
    .Select(line => line.Split('\t'))
    .Select(c => new Cau { Text = ChuanHoa(c[0]), Label = c[1] })
    .ToList();
var all = ml.Data.LoadFromEnumerable(rows);

// 2. Chia 80 % học, 20 % thi (mô hình chưa thấy 20 % này)
var split = ml.Data.TrainTestSplit(all, testFraction: 0.2, seed: 42);

var pipeline = ml.Transforms.Conversion.MapValueToKey("LabelKey", nameof(Cau.Label))
    .Append(ml.Transforms.Text.FeaturizeText("Features", nameof(Cau.Text)))
    .Append(ml.MulticlassClassification.Trainers.SdcaMaximumEntropy("LabelKey", "Features"))
    .Append(ml.Transforms.Conversion.MapKeyToValue("PredictedLabel"));

var model = pipeline.Fit(split.TrainSet);

// 3. Chấm điểm trên phần thi
var metrics = ml.MulticlassClassification.Evaluate(model.Transform(split.TestSet), labelColumnName: "LabelKey");
Console.WriteLine($"Số câu: {rows.Count}");
Console.WriteLine($"Accuracy (MicroAccuracy): {metrics.MicroAccuracy:P1}");
Console.WriteLine($"MacroAccuracy (trung bình recall các ý định): {metrics.MacroAccuracy:P1}");
Console.WriteLine(metrics.ConfusionMatrix.GetFormattedConfusionTable());

// Chuẩn hoá rút gọn (bản đầy đủ: EcommerceApi/Chatbot/TextNormalizer.cs)
static string ChuanHoa(string s)
{
    var d = s.ToLowerInvariant().Replace('đ', 'd').Normalize(NormalizationForm.FormD);
    var sb = new StringBuilder();
    foreach (var ch in d)
        if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
            sb.Append(char.IsLetterOrDigit(ch) ? ch : ' ');
    return string.Join(' ', sb.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
}

public class Cau
{
    public string Text { get; set; } = "";
    public string Label { get; set; } = "";
}
```

```bash
dotnet run -- "<đường dẫn repo>/EcommerceApi/Chatbot/Data/intents.tsv"
```

Kết quả (đã chạy thử): **Accuracy 94,9 %**, MacroAccuracy 90,9 %, kèm ma trận nhầm lẫn.

#### Bài 3 – Tự nâng cấp Bài 2 lên bằng mô hình của đồ án

Làm lần lượt, mỗi bước chạy lại và ghi điểm:
1. Thêm thay teencode (chép từ điển trong `TextNormalizer.cs`).
2. Thêm cột `Weight` + tính trọng số lớp (mục 3.7), truyền `ExampleWeightColumnName` cho SDCA.
3. Dùng `TextFeaturizingEstimator.Options` giống `BuildPipeline` (n-gram từ 2, n-gram ký tự 3).
4. Đổi chia 80/20 thành `ml.MulticlassClassification.CrossValidate(all, pipeline, 5, "LabelKey")`.
5. Thử thay `SdcaMaximumEntropy` bằng `LbfgsMaximumEntropy`, `NaiveBayes` – so sánh với bảng ở mục 3.6.6.

#### Bài 4 – Thêm một ý định mới vào đồ án

Ví dụ ý định `gio_mo_cua` ("shop mở cửa mấy giờ"):
1. Thêm ≥ 20 câu vào `Data/tools/cau_tu_viet.tsv` (hoặc thẳng vào `intents.tsv`).
2. Thêm nhánh trả lời `"gio_mo_cua" => new Answer("...")` trong `ChatbotService.ReplyAsync`.
3. Thêm nhãn tiếng Việt vào `tech-zone-shop/src/admin/constants.js` (`INTENT_LABELS`).
4. Chạy lại backend (tự train vì `intents.tsv` mới hơn model), hỏi thử trong khung chat.

### 3.15. Giới hạn và hướng phát triển

| Giới hạn | Hướng phát triển |
|---|---|
| Túi n-gram không hiểu thứ tự, phủ định ("không muốn hủy đơn") | Mô hình ngữ cảnh: `TextClassification` (NAS-BERT) của ML.NET, PhoBERT cho tiếng Việt |
| Dữ liệu chủ yếu dịch máy | Thu thêm câu chat thật qua vòng phản hồi (mục 3.11) |
| 4 ý định chỉ có 17–20 câu | Ưu tiên gán nhãn câu thật cho các ý định này |
| Tập kiểm tra độc lập chỉ 28 câu | Mở rộng bằng câu chat thật đã gán nhãn |
| Ngưỡng 0,5 chọn tay | Quét ngưỡng 0,3–0,8, chọn theo tỉ lệ sai / tỉ lệ chuyển nhân viên |
| Mỗi câu chỉ một ý định | Phân loại đa nhãn (một câu hỏi cả giá lẫn phí ship) |

---

## 4. Backend

### 4.1. C# / .NET cần biết trước

| Kiến thức | Ví dụ trong đồ án |
|---|---|
| Class, `record`, thuộc tính | `record UpdateOrderDto(string Address, ...)` trong `DTOs/AuthDtos.cs` |
| `async` / `await`, `Task` | Hầu hết hàm controller: `await _context.SaveChangesAsync()` |
| **LINQ** (`Where`, `Select`, `GroupBy`, `OrderBy`) | `ApplyClassWeights`, `StatsController` |
| Dependency Injection | `builder.Services.AddScoped<ChatbotService>()`; controller nhận qua constructor |
| Vòng đời DI: Singleton / Scoped / Transient | `IntentClassifier` Singleton, `ChatbotService` Scoped |
| Nullable reference types (`string?`) | `Guid? ProductId` trong `OrderItem` |

**Nguồn:** [25] (Microsoft: định nghĩa 3 vòng đời; `AddDbContext` đăng ký DbContext dạng **Scoped** mặc định – vì vậy
`ChatbotService` dùng DbContext cũng phải Scoped).

### 4.2. ASP.NET Core Web API

- **`Program.cs`**: đăng ký dịch vụ (`builder.Services...`) rồi dựng **pipeline middleware** theo thứ tự:
  `UseRouting → UseCors → UseAuthentication → UseAuthorization → MapControllers / MapHub`. Thứ tự quan trọng: phải xác thực
  (biết là ai) trước khi phân quyền (được làm gì).
- **Controller**: lớp có `[ApiController]`, `[Route("api/...")]`; mỗi hàm gắn `[HttpGet]`, `[HttpPost]`…
- **DTO** (Data Transfer Object): lớp chỉ chứa dữ liệu client gửi lên / nhận về, tách khỏi entity của DB → client không sửa
  được trường không được phép (ví dụ không gửi được `TotalAmount` để tự đổi giá).
- **Mã trạng thái HTTP** dùng trong đồ án:

| Mã | Khi nào |
|---|---|
| 200 / 201 | Thành công / đã tạo |
| 400 | Dữ liệu sai (email trùng, giá âm, specs không phải JSON) |
| 401 / 403 | Chưa đăng nhập / không đủ quyền |
| 404 | Không tìm thấy |
| **409 Conflict** | Hết hàng khi đặt; đơn đã bị đổi trạng thái ở nơi khác; admin lưu form cũ (xmin) |

- **CORS**: cho phép frontend `localhost:5173` gọi backend khác cổng (`AddCors` trong `Program.cs`).

**Nguồn:** [24] (Microsoft: thứ tự middleware quan trọng; `UseCors` phải đứng trước `UseAuthentication` và
`UseAuthorization`).

### 4.3. Entity Framework Core + PostgreSQL

| Khái niệm | Nghĩa | Ở đâu |
|---|---|---|
| Entity | Lớp C# ↔ bảng | `Models/model.cs` |
| `DbContext` | Phiên làm việc với DB, khai báo bảng / quan hệ / ràng buộc | `Data/AppDbContext.cs` |
| Migration | File C# mô tả thay đổi cấu trúc DB theo thời gian | `Migrations/`; `dotnet ef migrations add Ten`, `dotnet ef database update` |
| LINQ → SQL | `_context.Products.Where(p => p.Stock > 0)` được dịch thành `SELECT ... WHERE "Stock" > 0` | mọi controller |
| `Include` | Nạp kèm bảng liên quan (JOIN) | `Comments.Include(c => c.User)` trong `CommentsController` |
| `ExecuteUpdateAsync` | Một câu `UPDATE` thẳng xuống DB, không cần đọc lên trước | Trừ kho trong `OrdersController.TryTakeStockAsync` |
| Transaction | Nhiều thao tác cùng thành công hoặc cùng huỷ | Tạo đơn + trừ kho |
| Ràng buộc (CHECK, UNIQUE, FK) | DB tự chặn dữ liệu sai | `CHECK "Stock" >= 0`, unique (UserId, ProductId) cho đánh giá |

**Xử lý nhiều người mua cùng lúc** (đọc kỹ [`README_TON_KHO.md`](EcommerceApi/README_TON_KHO.md)):
- *Race condition*: hai request cùng đọc "còn 1" rồi cùng bán.
- Cách giải: `UPDATE ... SET Stock = Stock - q WHERE Id = @id AND Stock >= q` – kiểm tra và ghi trong **một câu lệnh**;
  PostgreSQL khoá dòng, request sau kiểm tra lại trên dữ liệu mới → 0 dòng bị sửa → báo hết hàng.
- Khoá bi quan `SELECT ... FOR UPDATE` khi hủy / xoá đơn; khoá lạc quan bằng cột hệ thống `xmin` khi admin sửa sản phẩm.

**Nguồn:**
- [17] PostgreSQL mục 13.2: ở mức READ COMMITTED (mặc định), câu UPDATE gặp dòng đang bị giao dịch khác sửa sẽ **chờ** giao
  dịch đó xong, rồi **kiểm tra lại điều kiện WHERE** trên dòng mới – đây chính là lý do câu trừ kho có điều kiện chống bán vượt.
- [18] PostgreSQL mục 13.3: `SELECT ... FOR UPDATE` khoá dòng tới hết giao dịch; UPDATE cũng tự lấy khoá dòng.
- [19] Npgsql: thuộc tính `uint` gắn `[Timestamp]` được ánh xạ vào cột hệ thống `xmin` làm khoá lạc quan.
- [20] Microsoft: `ExecuteUpdate` chạy thẳng một câu UPDATE, bỏ qua change tracking; **không tự mở transaction** – nên đồ án
  tự bọc trừ kho + tạo đơn trong một transaction.
- [21] Microsoft: khoá lạc quan – EF thêm token vào WHERE; 0 dòng bị sửa thì ném `DbUpdateConcurrencyException`.

### 4.4. Đăng nhập và phân quyền

- **BCrypt**: mật khẩu không lưu thẳng mà lưu **mã băm có muối (salt)**; đăng nhập thì băm lại và so sánh. Lộ DB cũng không
  đọc ngược ra mật khẩu.
- **JWT (JSON Web Token)**: chuỗi `header.payload.signature`. Payload chứa *claims* (Id, email, **role**). Server ký bằng
  khoá bí mật (`Jwt:Secret`); client gửi lại trong header `Authorization: Bearer <token>`; server kiểm tra chữ ký là biết
  token thật, không cần tra DB.
- **Phân quyền**: `[Authorize(Roles = "Admin,admin")]` trên các API admin.
- **Lưu ý bảo mật**: ai có `Jwt:Secret` tự tạo được token admin → không để khoá này trong repo công khai (dùng User Secrets
  hoặc biến môi trường).

**Nguồn:** [26] (RFC 7519 – chuẩn JWT của IETF: các phần mã hoá base64url nối bằng dấu chấm; jwt.io: chữ ký dùng để kiểm tra
token không bị sửa).

### 4.5. SignalR – realtime

HTTP thường: client hỏi, server mới trả lời. Chat / thông báo cần **server chủ động gửi** → SignalR. SignalR ưu tiên
WebSocket, nếu không được thì lùi dần về Server-Sent Events rồi Long Polling [22].

| Khái niệm | Trong đồ án |
|---|---|
| Hub (lớp server, client gọi hàm của nó) | `ChatHub.SendUserMessage`, `AdminHub` |
| Group (nhóm kết nối) | `"Admins"`, `"User_<id>"` → gửi riêng cho 1 khách hoặc mọi admin |
| Server gọi client | `Clients.Group("Admins").SendAsync("ReceiveMessage", msg)` |
| Client | `new signalR.HubConnectionBuilder().withUrl(url, { accessTokenFactory }).withAutomaticReconnect()` |
| Xác thực | API WebSocket / SSE của trình duyệt không gửi được header tuỳ ý → token đi qua `?access_token=` (`OnMessageReceived` trong `Program.cs`) [23] |

Thông báo đơn mới: sau khi lưu đơn thành công, `OrdersController` gửi `"OrderCreated"` tới nhóm admin qua `AdminHub`
(xem [`README_THONG_BAO.md`](EcommerceApi/README_THONG_BAO.md)).

### 4.6. Kiểm thử

- **Unit test**: kiểm một hàm riêng lẻ, không cần DB (`ProductQueryParserTests.cs`).
- **Integration test**: dựng **cả backend thật** bằng `WebApplicationFactory<Program>`, gọi API qua HTTP và SignalR như
  trình duyệt, trên PostgreSQL thật (EF InMemory không hỗ trợ transaction / `FOR UPDATE` / `xmin`).
- Ví dụ test đáng nhớ: 30 khách cùng đặt món cuối cùng → đúng 1 người mua được, 29 người nhận 409.

---

## 5. Frontend

| Kiến thức | Nghĩa | Ở đâu |
|---|---|---|
| Component | Hàm trả về giao diện (JSX) | mọi file `.jsx` |
| Props | Dữ liệu cha truyền cho con | `<Header user={user} onLogout={...} />` |
| `useState` | Biến trạng thái, đổi thì giao diện vẽ lại | giỏ hàng, user trong `App.jsx` |
| `useEffect` | Đồng bộ component với hệ thống bên ngoài (gọi API, kết nối SignalR) [27] | `UserChat.jsx`, `data/products.js` |
| Custom hook | Gom logic dùng lại | `useComments`, `useMyOrders`, `useAdminNotifications` |
| `fetch` + JWT | Gọi API, gắn header `Authorization` | `src/data/*.js`, địa chỉ backend ở `src/config.js` (`VITE_API_URL`) |
| `localStorage` | Lưu trên trình duyệt | giỏ hàng theo tài khoản, token |
| Vite | Dev server có tải lại nóng; `import.meta.env.VITE_...` để đọc biến môi trường | `vite.config.js`, `.env` |
| Tailwind CSS | Viết style bằng class: `className="px-4 py-2 rounded-lg bg-black text-white"` | mọi component |
| Three.js | Vẽ 3D trên trình duyệt (scene, camera, mesh) | `tryon/Mannequin3D.jsx` |
| MediaPipe Pose | Mô hình AI có sẵn của Google, tìm các khớp người (vai, hông…) trên ảnh, chạy trong trình duyệt | `tryon/pose.js` |

Lưu ý: **giao diện chỉ chặn sớm cho dễ dùng, server mới là nơi quyết định** (ví dụ giao diện không cho thêm quá tồn kho,
nhưng server vẫn kiểm tra lại khi đặt hàng).

---

## 6. Bảng thuật ngữ Việt – Anh

| Tiếng Việt | Tiếng Anh |
|---|---|
| Phân loại ý định | Intent classification |
| Học máy có giám sát | Supervised learning |
| Nhãn / mẫu / đặc trưng | Label / sample / feature |
| Túi từ, n-gram | Bag of words, n-gram |
| Hồi quy logistic đa lớp | Multinomial logistic regression, softmax regression, Maximum Entropy |
| Hàm mất mát | Loss function (cross-entropy, log-loss) |
| Điều chuẩn | Regularization (L1, L2) |
| Lệch lớp, trọng số lớp | Class imbalance, class weights |
| Kiểm tra chéo k phần | k-fold cross validation |
| Ma trận nhầm lẫn | Confusion matrix |
| Lệch miền dữ liệu | Domain shift |
| Đường cong học | Learning curve |
| Thí nghiệm bỏ từng phần | Ablation study |
| Rò rỉ dữ liệu | Data leakage |
| Lấy mẫu phân tầng | Stratified sampling |
| Con người trong vòng lặp | Human in the loop, active learning |
| Điều kiện tranh chấp | Race condition |
| Khoá bi quan / lạc quan | Pessimistic / optimistic locking |

---

## 7. Câu hỏi tự kiểm tra

Che đáp án, tự trả lời, rồi mở ra so.

<details><summary>1. Chatbot của đồ án có sinh câu trả lời bằng AI không?</summary>

Không. AI chỉ phân loại câu hỏi vào 13 ý định; câu trả lời lấy từ database hoặc câu mẫu theo ý định.
</details>

<details><summary>2. Vì sao phải chuẩn hoá tiếng Việt, và vì sao phải dùng cùng một hàm khi train và khi dự đoán?</summary>

Để các kiểu viết (có dấu, không dấu, teencode) về một dạng → mô hình học được nhiều hơn từ ít dữ liệu. Nếu hai lúc khác
nhau, câu lúc dự đoán chứa từ mô hình chưa từng thấy (train/serve skew). Ablation: bỏ chuẩn hoá giảm 6,4 điểm.
</details>

<details><summary>3. Câu "phi ship bao nhieu" biến thành vector như thế nào?</summary>

Tách n-gram từ (`phi`, `ship`, `bao`, `nhieu`, `phi ship`, `ship bao`, `bao nhieu`) và n-gram ký tự 3; mỗi n-gram là một
chiều, giá trị là số lần xuất hiện; chuẩn hoá L2.
</details>

<details><summary>4. Softmax làm gì? Độ tin cậy của bot lấy từ đâu?</summary>

Đổi 13 điểm `wₖ·x + bₖ` thành 13 xác suất có tổng bằng 1. Độ tin cậy = xác suất lớn nhất.
</details>

<details><summary>5. Train mô hình nghĩa là gì?</summary>

Tìm trọng số w sao cho tổng cross-entropy (−ln xác suất của nhãn đúng, nhân trọng số lớp) cộng phạt điều chuẩn là nhỏ nhất.
SDCA là thuật toán dùng để tìm.
</details>

<details><summary>6. Vì sao chọn SDCA mà không chọn Perceptron dù điểm gần bằng nhau?</summary>

Perceptron không trả xác suất → không áp được ngưỡng 0,5 để quyết định chuyển nhân viên.
</details>

<details><summary>7. Vì sao báo Macro-F1 mà không chỉ báo Accuracy?</summary>

Dữ liệu lệch lớp (17 vs 167 câu). Accuracy có thể cao dù mô hình bỏ qua ý định nhỏ; Macro-F1 tính mỗi ý định ngang nhau.
Đồ án báo cả hai: Accuracy (micro) theo khuyến nghị của Microsoft [10], Macro-F1 vì mọi ý định đều quan trọng [1].
</details>

<details><summary>8. Precision và Recall của một ý định khác nhau thế nào?</summary>

Precision: trong các lần bot nói "X", bao nhiêu lần đúng. Recall: trong các câu thật sự là X, bot bắt được bao nhiêu.
</details>

<details><summary>9. Cross validation 96 % rồi, sao còn cần tập kiểm tra độc lập?</summary>

CV đo trên câu cùng kiểu dữ liệu train (chủ yếu Bitext dịch). Khách thật viết khác (domain shift). Ví dụ dữ liệu toàn Bitext:
CV 99,7 % nhưng câu kiểu khách thật chỉ 64,3 %.
</details>

<details><summary>10. 1.350 câu lấy mẫu có quá ít không?</summary>

Đường cong học trên Bitext tiếng Anh: 1.350 câu đạt 99,4 %, toàn bộ 9.779 câu đạt 99,7 % → thêm gấp 7 lần dữ liệu chỉ
tăng 0,3 %. Cái còn thiếu là câu đúng văn phong khách Việt, được bổ sung qua vòng học từ chat thật.
</details>

<details><summary>11. Bot làm gì khi không chắc? Ngưỡng tăng / giảm thì sao?</summary>

Dưới 0,5 → chuyển nhân viên. Tăng ngưỡng: ít trả lời sai, nhiều câu chuyển nhân viên hơn; giảm thì ngược lại.
</details>

<details><summary>12. Mô hình học thêm từ khách thật như thế nào?</summary>

Câu chat lưu kèm ý định bot đoán + độ tin cậy; admin gán lại nhãn đúng cho câu bot không chắc; "Huấn luyện lại" gộp các câu
này với `intents.tsv` (nhãn admin thắng khi trùng), đánh giá lại và thay mô hình đang chạy.
</details>

<details><summary>13. Hai người cùng mua món cuối cùng, hệ thống xử lý thế nào?</summary>

Câu `UPDATE ... WHERE Stock >= q` kiểm tra và trừ trong một lệnh; PostgreSQL khoá dòng nên người sau kiểm tra lại trên dữ
liệu mới, thấy hết hàng → 409. Thêm `CHECK Stock >= 0` làm chốt chặn cuối.
</details>

<details><summary>14. JWT là gì, vì sao server không cần tra DB mỗi request?</summary>

Token gồm header.payload.signature; payload chứa Id, role; chữ ký tạo bằng khoá bí mật. Server kiểm chữ ký là biết token
do mình phát ra và chưa bị sửa.
</details>

---

## 8. Tài liệu tham khảo

### 8.1. Danh mục tham khảo (đã mở ra đối chiếu ngày 04/12/2026)

Có thể chép thẳng vào phần "Tài liệu tham khảo" của báo cáo. Cột cuối ghi tài liệu đó được dùng để kiểm chứng ý nào.

**Giáo trình, bài báo khoa học**

| # | Tài liệu | Kiểm chứng ý |
|---|---|---|
| [1] | D. Jurafsky, J. H. Martin, *Speech and Language Processing*, 3rd ed. draft, Stanford University, 2026. **Chương 4: Logistic Regression and Text Classification**. https://web.stanford.edu/~jurafsky/slp3/4.pdf (mục lục: https://web.stanford.edu/~jurafsky/slp3/) | Sigmoid, softmax, tên *maxent*, cross-entropy, gradient `(ŷ − y)x`, L1/L2, precision / recall / F1, macro / micro, cross-validation. Phụ lục B: Naive Bayes |
| [2] | S. Shalev-Shwartz, T. Zhang, "Stochastic Dual Coordinate Ascent Methods for Regularized Loss Minimization", *Journal of Machine Learning Research*, 14(16):567–599, 2013. https://jmlr.org/papers/v14/shalev-shwartz13a.html | Thuật toán SDCA |
| [3] | scikit-learn developers, *Feature extraction*, mục 8.2.3 *Text feature extraction*. https://scikit-learn.org/stable/modules/feature_extraction.html | Túi từ, n-gram, n-gram ký tự chịu lỗi chính tả (mục 8.2.3.8), ma trận thưa |
| [4] | scikit-learn developers, *Metrics and scoring*, mục 3.4.4.9 *Precision, recall and F-measures*. https://scikit-learn.org/stable/modules/model_evaluation.html | Macro / micro / weighted average |
| [5] | scikit-learn developers, *Cross-validation: evaluating estimator performance*, mục 3.1. https://scikit-learn.org/stable/modules/cross_validation.html | k-fold, stratified k-fold |
| [6] | Google, *Machine Learning Crash Course* – mô-đun *Logistic Regression*, *Classification*, *Datasets, generalization, and overfitting*. https://developers.google.com/machine-learning/crash-course/logistic-regression , https://developers.google.com/machine-learning/crash-course/classification , https://developers.google.com/machine-learning/crash-course/overfitting | Học vẹt, tổng quát hoá, chia train / validation / test, chỉ số phân loại |

**Tài liệu chính thức của Microsoft về ML.NET**

| # | Tài liệu | Kiểm chứng ý |
|---|---|---|
| [7] | *SdcaMaximumEntropyMulticlassTrainer Class* và *SdcaMulticlassTrainerBase Class*. https://learn.microsoft.com/en-us/dotnet/api/microsoft.ml.trainers.sdcamaximumentropymulticlasstrainer , https://learn.microsoft.com/en-us/dotnet/api/microsoft.ml.trainers.sdcamulticlasstrainerbase-1 | Bộ phân loại maximum entropy, trả xác suất từng lớp, điều chuẩn elastic net (L1 + L2) |
| [8] | *TextFeaturizingEstimator Class* (và lớp `Options`). https://learn.microsoft.com/en-us/dotnet/api/microsoft.ml.transforms.text.textfeaturizingestimator | `FeaturizeText` đếm n-gram từ / ký tự, chuẩn hoá vector; các tuỳ chọn CaseMode, KeepDiacritics… |
| [9] | *How to choose an ML.NET algorithm*. https://learn.microsoft.com/en-us/dotnet/machine-learning/how-to-choose-an-ml-net-algorithm | SDCA không cần tinh chỉnh; L-BFGS; One-versus-all; Naive Bayes |
| [10] | *ML.NET metrics*. https://learn.microsoft.com/en-us/dotnet/machine-learning/resources/metrics | Micro-accuracy, macro-accuracy, log-loss; khuyến nghị dùng micro |
| [11] | *Train a machine learning model using cross validation*. https://learn.microsoft.com/en-us/dotnet/machine-learning/how-to-guides/train-machine-learning-model-cross-validation-ml-net | `CrossValidate` |
| [12] | *Tutorial: Categorize support issues – multiclass classification*. https://learn.microsoft.com/en-us/dotnet/machine-learning/tutorials/github-issue-classification | Khung pipeline của đồ án; đặt seed để lặp lại kết quả |
| [13] | *Deploy a model in an ASP.NET Core Web API*. https://learn.microsoft.com/en-us/dotnet/machine-learning/how-to-guides/serve-model-web-api-ml-net | `PredictionEngine` không an toàn đa luồng; `PredictionEnginePool` |
| [14] | *NaiveBayesMulticlassTrainer Class*. https://learn.microsoft.com/en-us/dotnet/api/microsoft.ml.trainers.naivebayesmulticlasstrainer | Giá trị > 0 được coi là "có" |
| [15] | *String.Normalize Method*. https://learn.microsoft.com/en-us/dotnet/api/system.string.normalize | Dạng chuẩn hoá Unicode FormD |

**Dữ liệu**

| # | Tài liệu | Ghi chú |
|---|---|---|
| [16] | Bitext, *Bitext Retail E-commerce LLM Chatbot Training Dataset*, Hugging Face. https://huggingface.co/datasets/bitext/Bitext-retail-ecommerce-llm-chatbot-training-dataset | Trang bị mạng công ty chặn khi kiểm tra lại; số câu, số ý định, các cột đã kiểm tra trên file gốc trong repo |

**Backend**

| # | Tài liệu | Kiểm chứng ý |
|---|---|---|
| [17] | PostgreSQL Documentation, mục 13.2 *Transaction Isolation*. https://www.postgresql.org/docs/current/transaction-iso.html | READ COMMITTED: UPDATE chờ rồi kiểm tra lại WHERE |
| [18] | PostgreSQL Documentation, mục 13.3 *Explicit Locking*. https://www.postgresql.org/docs/current/explicit-locking.html | `FOR UPDATE`, khoá dòng của UPDATE |
| [19] | Npgsql, *Concurrency Tokens*. https://www.npgsql.org/efcore/modeling/concurrency.html | `uint` + `[Timestamp]` → cột `xmin` |
| [20] | Microsoft, *ExecuteUpdate and ExecuteDelete – EF Core*. https://learn.microsoft.com/en-us/ef/core/saving/execute-insert-update-delete | UPDATE trực tiếp, không tự mở transaction |
| [21] | Microsoft, *Handling Concurrency Conflicts – EF Core*. https://learn.microsoft.com/en-us/ef/core/saving/concurrency | Khoá lạc quan, `DbUpdateConcurrencyException` |
| [22] | Microsoft, *Overview of ASP.NET Core SignalR*. https://learn.microsoft.com/en-us/aspnet/core/signalr/introduction | Hub, WebSocket → SSE → Long Polling |
| [23] | Microsoft, *SignalR authentication and authorization*. https://learn.microsoft.com/en-us/aspnet/core/signalr/authn-and-authz | Token qua `access_token` vì trình duyệt không gửi được header |
| [24] | Microsoft, *ASP.NET Core middleware*. https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/ | Thứ tự CORS → xác thực → phân quyền |
| [25] | Microsoft, *Service lifetimes (dependency injection)*. https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection/service-lifetimes | Singleton / Scoped / Transient; DbContext mặc định Scoped |
| [26] | M. Jones, J. Bradley, N. Sakimura, *RFC 7519: JSON Web Token (JWT)*, IETF, 2015. https://datatracker.ietf.org/doc/html/rfc7519 ; giới thiệu dễ hiểu: https://jwt.io/introduction | Cấu trúc header.payload.signature |
| [27] | React, *useEffect*. https://react.dev/reference/react/useEffect | `useEffect` đồng bộ với hệ thống bên ngoài |

Lưu ý: các trang Microsoft Learn hiện hiển thị mặc định bản .NET / ASP.NET Core mới nhất; nội dung các ý trên không đổi so với
.NET 10 mà đồ án dùng.

### 8.2. Kiểm chứng trực tiếp trên thư viện ML.NET 5.0.1

Những chi tiết tài liệu Microsoft không ghi rõ được kiểm tra bằng một chương trình nhỏ chạy trên chính thư viện đồ án dùng:

| Kiểm tra | Kết quả |
|---|---|
| Giá trị mặc định của `TextFeaturizingEstimator.Options` | `Norm = L2`; `CaseMode = Lower`, `KeepDiacritics = False`, `KeepPunctuations = True`, `KeepNumbers = True`; n-gram từ dài 2 (`UseAllLengths = True`, `Weighting = Tf`); n-gram ký tự dài 3 |
| N-gram ký tự của `gia bn` | `␂gi`, `gia`, `ia␠`, `a␠b`, `␠bn`, `bn␃` (có ký tự đầu / cuối câu), mỗi giá trị 0,408, tổng bình phương = 1 |
| Tham số của hàm `NaiveBayes` | `(labelColumnName, featureColumnName)` – **không có** tham số trọng số mẫu |
| Tham số của hàm `SdcaMaximumEntropy` | có `exampleWeightColumnName`, `l2Regularization`, `l1Regularization`, `maximumNumberOfIterations` |

Lưu ý cho bài tập 1, 2: khi gọi `FeaturizeText` không truyền `Options`, ML.NET mặc định **bỏ dấu** (`KeepDiacritics = False`)
và đổi chữ thường. Đồ án truyền `Options` riêng (`CaseMode = None`, giữ nguyên vì câu đã được `TextNormalizer` xử lý trước).

### 8.3. Đọc thêm (chưa đối chiếu từng ý)

- ML.NET – trang chính: https://learn.microsoft.com/dotnet/machine-learning/
- ASP.NET Core: https://learn.microsoft.com/aspnet/core/ – EF Core: https://learn.microsoft.com/ef/core/
- React: https://react.dev/learn – Vite: https://vite.dev/guide/ – Tailwind CSS v3: https://v3.tailwindcss.com/docs
- Three.js: https://threejs.org/manual/ – MediaPipe Pose Landmarker (web): https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js

### 8.4. Nếu hội đồng hỏi "kiến thức này em lấy ở đâu?"

- **Lý thuyết** (softmax, cross-entropy, precision / recall, cross-validation): giáo trình Jurafsky & Martin [1], chương 4.
- **Thuật toán SDCA**: bài báo gốc [2] và tài liệu Microsoft [7], [9].
- **Cách dùng ML.NET**: hướng dẫn chính thức của Microsoft [12] – đồ án dùng đúng khung pipeline trong hướng dẫn này.
- **Phần tự làm của đồ án** (không lấy từ tài liệu): chuẩn hoá tiếng Việt + teencode, ánh xạ 46 ý định Bitext về 9 ý định shop,
  câu tự viết, ngưỡng chuyển nhân viên, vòng học từ chat thật – và các thí nghiệm chứng minh (ablation, so sánh thuật toán, so
  sánh bộ dữ liệu, đường cong học).

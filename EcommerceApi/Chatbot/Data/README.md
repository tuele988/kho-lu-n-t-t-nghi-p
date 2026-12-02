# Dữ liệu huấn luyện chatbot

Thư mục này chứa **mọi file cần để train mô hình ML.NET**, từ dữ liệu gốc đến dữ liệu cuối cùng, nên trên máy khác chỉ cần clone repo là train được.

## 1. Nguồn dữ liệu

| Nguồn | Link | Dùng để |
|---|---|---|
| **Bitext Retail E-commerce LLM Chatbot Training Dataset** (Bitext, 44.884 câu tiếng Anh, giấy phép CDLA-Sharing 1.0) | Trang bộ dữ liệu: https://huggingface.co/datasets/bitext/Bitext-retail-ecommerce-llm-chatbot-training-dataset <br> File CSV đã tải: https://huggingface.co/datasets/bitext/Bitext-retail-ecommerce-llm-chatbot-training-dataset/resolve/main/bitext-retail-ecommerce-llm-chatbot-training-dataset.csv | 1.297 / 1.497 câu train (dịch sang tiếng Việt) |
| Câu tự viết theo văn phong khách Việt | `tools/cau_tu_viet.tsv` | 200 câu train (gồm 4 ý định Bitext không có: chào hỏi, cảm ơn, hỏi giá, hỏi size) |
| Câu kiểm tra kiểu khách thật | `eval_thuc_te.tsv` | Tập kiểm tra độc lập, **không** dùng để train |
| Câu chat thật do admin gán nhãn | Bảng `ChatMessages` trong database (trang **Huấn luyện chatbot**) | Train thêm khi bấm "Huấn luyện lại" |

## 2. Các file trong thư mục

```
Data/
├── intents.tsv              ← DỮ LIỆU TRAIN mô hình đang dùng: 1.497 câu, 13 nhãn (Text, Label, Source, Original)
├── eval_thuc_te.tsv         ← tập kiểm tra độc lập (28 câu)
├── source/
│   └── bitext-retail-ecommerce-llm-chatbot-training-dataset.csv.gz   ← file Bitext gốc (nén gzip, 5,9 MB; giải nén 41 MB)
├── translation/             ← bước dịch: 1.350 câu tiếng Anh đã lấy mẫu + bản dịch tiếng Việt (xem translation/README.md)
│   ├── all_en.tsv           ← Id, Label (nhãn của shop), BitextIntent (nhãn gốc), English
│   ├── chunk1-4_en.tsv      ← câu cần dịch (không có nhãn)
│   └── chunk1-4_vi.tsv      ← bản dịch tiếng Việt (cùng Id)
├── tools/
│   ├── sample_bitext.py     ← bước 1: lấy mẫu từ file Bitext
│   ├── build_intents.py     ← bước 3: ghép bản dịch + nhãn + câu tự viết -> intents.tsv
│   └── cau_tu_viet.tsv      ← 200 câu tự viết
└── experiments/             ← dữ liệu của bảng so sánh "các bộ dữ liệu" (Chatbot/README.md mục 4.5)
    ├── 1_chi_cau_tu_viet_11_y_dinh.tsv     ← dòng 1: chỉ câu tự viết, phiên bản đầu (200 câu, 11 ý định)
    └── 2_bitext_va_4_y_dinh_tu_viet.tsv    ← dòng 2: Bitext dịch + câu tự viết cho 4 ý định Bitext không có (1.374 câu)
                                              (dòng 3 – đang dùng – chính là intents.tsv)
```

**Nhãn nằm ở đâu:** cột `Label` của `intents.tsv` (mỗi câu một nhãn) và cột `Label` của `translation/all_en.tsv`. Các file `chunk*_vi.tsv` cố ý không có nhãn (dịch "mù" để không dịch lái theo nhãn); nối với nhãn qua cột `Id`.

## 3. Train trên máy khác

Mô hình **không** lưu trong repo (`intent_model.zip` đã được đưa vào `.gitignore`) vì backend tự train từ `intents.tsv`:

1. Clone repo, chạy backend (`dotnet run` hoặc Visual Studio). Lần đầu chưa có model nên backend tự train khoảng 10 giây, rồi lưu `Chatbot/intent_model.zip` và báo cáo `Chatbot/intent_model.report.json`.
2. Sửa / thêm câu trong `intents.tsv` rồi chạy lại backend: file dữ liệu mới hơn model nên backend tự train lại.
3. Train lại khi backend đang chạy: trang admin **Huấn luyện chatbot** → nút **Huấn luyện lại**, hoặc `POST /api/chatbot/train` với token admin. Cách này train `intents.tsv` cộng các câu chat thật đã gán nhãn trong database.

Thử train một bộ dữ liệu khác (ví dụ các bộ trong `experiments/`): sao lưu `intents.tsv`, chép file thí nghiệm đè lên `intents.tsv`, chạy backend để xem báo cáo, rồi trả lại file cũ.

## 4. Tạo lại `intents.tsv` từ dữ liệu gốc

```bash
cd EcommerceApi/Chatbot/Data/tools
python sample_bitext.py ../source/bitext-retail-ecommerce-llm-chatbot-training-dataset.csv.gz ../translation 4
# (bước dịch: chunkN_en.tsv -> chunkN_vi.tsv, đã có sẵn bản dịch trong translation/)
python build_intents.py ../translation cau_tu_viet.tsv ../intents.tsv
```

Đã kiểm tra: chạy hai lệnh trên ra **đúng từng byte** các file `chunk*_en.tsv`, `all_en.tsv` và `intents.tsv` trong repo.

## 5. Giấy phép

Bitext phát hành theo **CDLA-Sharing 1.0**. File gốc trong `source/` và bản dịch trong `translation/` / `intents.tsv` được công bố lại theo cùng giấy phép này, có ghi nguồn Bitext (bộ dữ liệu: https://huggingface.co/datasets/bitext/Bitext-retail-ecommerce-llm-chatbot-training-dataset).

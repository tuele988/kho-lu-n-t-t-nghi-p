# Dữ liệu dịch Bitext → tiếng Việt

Thư mục này chứa **toàn bộ dữ liệu trung gian của bước dịch**. Nhờ đó có thể đối chiếu từng câu tiếng Anh gốc với câu tiếng Việt đã dịch, và tạo lại `../intents.tsv` từ đầu.

| File | Nội dung |
|---|---|
| `all_en.tsv` | 1.350 câu tiếng Anh lấy mẫu từ Bitext: `Id`, `Label` (ý định của shop), `BitextIntent` (ý định gốc của Bitext), `English` |
| `chunk1_en.tsv` … `chunk4_en.tsv` | 1.350 câu trên chia làm 4 phần để dịch: `Id`, `English`. **Không có nhãn**, để người dịch không dịch "lái" theo nhãn |
| `chunk1_vi.tsv` … `chunk4_vi.tsv` | Bản dịch tiếng Việt tương ứng: `Id`, `Vietnamese` (cùng `Id` với file `_en`) |

Ví dụ (`Id` = 1 và 2):

| English (`chunk1_en.tsv`) | Tiếng Việt (`chunk1_vi.tsv`) | Nhãn (`all_en.tsv`) |
|---|---|---|
| I'd likw to make payments how to do it | Tôi muốn thanh toán thì làm thế nào ạ? | `thanh_toan` (Bitext: `pay`) |
| wanna check ru return process how to do it | Mình muốn xem quy trình trả hàng của shop, làm sao vậy? | `doi_tra` (Bitext: `return_policy`) |

## Tạo lại dữ liệu train từ đầu

```bash
cd EcommerceApi/Chatbot/Data/tools

# 1. Lấy mẫu: 150 câu / ý định của shop (bỏ câu tục tĩu – tag W, bỏ câu trùng, seed = 42), chia 4 phần
python sample_bitext.py ../source/bitext-retail-ecommerce-llm-chatbot-training-dataset.csv.gz ../translation 4
#    -> ../translation/all_en.tsv, chunk1_en.tsv ... chunk4_en.tsv

# 2. Dịch: mỗi file chunkN_en.tsv -> chunkN_vi.tsv (giữ nguyên cột Id)

# 3. Ghép bản dịch với nhãn + 200 câu tự viết, bỏ câu trùng
python build_intents.py ../translation cau_tu_viet.tsv ../intents.tsv
#    -> "1550 câu (1350 câu Bitext đã dịch + câu tự viết), bỏ 53 câu trùng -> 1497 câu"
```

File Bitext gốc (44.884 câu) có sẵn trong repo, dạng nén: `../source/bitext-retail-ecommerce-llm-chatbot-training-dataset.csv.gz` (5,9 MB; giải nén ra 41 MB).
Tải trực tiếp: https://huggingface.co/datasets/bitext/Bitext-retail-ecommerce-llm-chatbot-training-dataset/resolve/main/bitext-retail-ecommerce-llm-chatbot-training-dataset.csv
(trang bộ dữ liệu: https://huggingface.co/datasets/bitext/Bitext-retail-ecommerce-llm-chatbot-training-dataset).

**Đã kiểm tra tái lập:**
- Chạy bước 1 trên file Bitext gốc ra `all_en.tsv` và 4 file `chunkN_en.tsv` **giống hệt từng byte** các file trong thư mục này.
- Chạy bước 3 ra `intents.tsv` **giống hệt từng byte** file mô hình đang dùng để train.

## Cách dịch

Dịch máy bằng mô hình ngôn ngữ lớn (Claude – Anthropic), theo hướng dẫn:
- Dịch đúng nghĩa, không thêm bớt thông tin.
- Câu sai chính tả / viết tắt thì dịch theo ý người viết (ví dụ "likw" → "like", "ru" → "your").
- Giữ văn phong: câu suồng sã → "mình", "shop ơi"; câu lịch sự → "tôi", "ạ".
- Dùng thuật ngữ thương mại điện tử tiếng Việt: đơn hàng, phí ship, hoàn tiền, đổi trả…

## Giấy phép

Bitext phát hành theo **CDLA-Sharing 1.0**. Bản dịch là dữ liệu phái sinh, nên khi công bố lại (repo công khai) phải giữ cùng giấy phép CDLA-Sharing 1.0 và ghi nguồn Bitext như trên.

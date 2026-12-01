# Ghép dữ liệu huấn luyện cuối cùng (intents.tsv):
#   - câu Bitext đã lấy mẫu (all_en.tsv, do sample_bitext.py tạo) + bản dịch tiếng Việt (chunk*_vi.tsv)
#   - câu tự viết (cau_tu_viet.tsv): câu ngắn, đúng văn phong khách Việt, gồm cả 4 ý định Bitext không có
# Cách chạy: python build_intents.py <thư mục dịch> cau_tu_viet.tsv ../intents.tsv
import glob, os, sys

translate_dir, self_written, out_path = sys.argv[1:4]

english = {}
with open(os.path.join(translate_dir, "all_en.tsv"), encoding="utf-8") as f:
    next(f)
    for line in f:
        id_, label, bitext_intent, en = line.rstrip("\n").split("\t")
        english[id_] = (label, bitext_intent, en)

vietnamese = {}
for path in sorted(glob.glob(os.path.join(translate_dir, "chunk*_vi.tsv"))):
    with open(path, encoding="utf-8-sig") as f:
        next(f)
        for line in f:
            if not line.strip():
                continue
            id_, vi = line.rstrip("\n").split("\t", 1)
            vietnamese[id_] = vi.strip()

missing = sorted(set(english) - set(vietnamese), key=int)
extra = sorted(set(vietnamese) - set(english), key=int)
empty = [i for i, v in vietnamese.items() if not v or "\t" in v]
if missing or extra or empty:
    sys.exit(f"Bản dịch chưa khớp: thiếu {missing[:10]}, thừa {extra[:10]}, rỗng {empty[:10]}")

rows = []
for id_ in sorted(english, key=int):
    label, bitext_intent, en = english[id_]
    rows.append((vietnamese[id_], label, f"bitext:{bitext_intent}", en))
with open(self_written, encoding="utf-8") as f:
    next(f)  # dòng tiêu đề Text<TAB>Label
    for line in f:
        if line.strip():
            text, label = line.rstrip("\n").split("\t")[:2]
            rows.append((text, label, "tu_viet", ""))

# Nhiều câu tiếng Anh khác nhau được dịch ra cùng một câu tiếng Việt -> chỉ giữ 1 câu
# (câu trùng nằm ở cả tập train và tập test sẽ làm độ chính xác bị đánh giá cao hơn thực tế)
seen, kept = set(), []
for row in rows:
    key = " ".join(row[0].lower().split())
    if key not in seen:
        seen.add(key)
        kept.append(row)

with open(out_path, "w", encoding="utf-8", newline="") as out:
    out.write("Text\tLabel\tSource\tOriginal\n")
    for row in kept:
        out.write("\t".join(row) + "\n")

sys.stdout.reconfigure(encoding="utf-8")
print(f"OK: {len(rows)} câu ({len(english)} câu Bitext đã dịch + câu tự viết), bỏ {len(rows) - len(kept)} câu trùng"
      f" -> {len(kept)} câu trong {out_path}")

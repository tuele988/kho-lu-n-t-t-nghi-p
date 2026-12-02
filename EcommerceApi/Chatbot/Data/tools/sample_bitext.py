# Lấy mẫu câu từ Bitext Retail E-commerce cho các ý định của shop (bỏ câu tục tĩu - tag W)
import csv, gzip, sys, random, os
MAPPING = {
    "tra_cuu_don":  ["track_order", "track_delivery", "order_history"],
    "huy_doi_don":  ["cancel_order", "change_order"],
    "phi_ship":     ["shipping_costs", "delivery_time"],
    "thanh_toan":   ["payment_methods", "pay", "payment_issue"],
    "doi_tra":      ["return_policy", "return_product", "return_product_online", "exchange_product",
                     "refund_policy", "request_refund", "refund_status"],
    "khieu_nai":    ["damaged_delivery", "wrong_item", "missing_item", "product_issue", "delivery_issue"],
    "gap_nhan_vien": ["human_agent", "customer_service"],
    "tim_san_pham": ["availability", "availability_online", "product_information"],
    "khuyen_mai":   ["sales_period"],
}
PER_INTENT = 150
src, out_dir, chunks = sys.argv[1], sys.argv[2], int(sys.argv[3])
rng = random.Random(42)
# Đọc được cả file .csv tải về lẫn bản nén .csv.gz có sẵn trong repo (Data/source/)
opener = gzip.open if src.endswith(".gz") else open
rows = [r for r in csv.DictReader(opener(src, "rt", encoding="utf-8")) if "W" not in r["tags"]]
by_intent = {}
for r in rows:
    by_intent.setdefault(r["intent"], []).append(r["instruction"].strip())

picked = []
for shop, sources in MAPPING.items():
    quota = [PER_INTENT // len(sources) + (1 if i < PER_INTENT % len(sources) else 0) for i in range(len(sources))]
    for bitext, n in zip(sources, quota):
        seen, pool = set(), []
        for s in by_intent[bitext]:
            key = " ".join(s.lower().split())
            if key not in seen:
                seen.add(key); pool.append(s)
        for s in rng.sample(pool, n):
            picked.append((shop, bitext, " ".join(s.split())))

os.makedirs(out_dir, exist_ok=True)
rng.shuffle(picked)
size = -(-len(picked) // chunks)
with open(os.path.join(out_dir, "all_en.tsv"), "w", encoding="utf-8", newline="") as f:
    f.write("Id\tLabel\tBitextIntent\tEnglish\n")
    for i, (shop, bitext, en) in enumerate(picked, 1):
        f.write(f"{i}\t{shop}\t{bitext}\t{en}\n")
for c in range(chunks):
    with open(os.path.join(out_dir, f"chunk{c + 1}_en.tsv"), "w", encoding="utf-8", newline="") as f:
        f.write("Id\tEnglish\n")
        for i in range(c * size, min((c + 1) * size, len(picked))):
            f.write(f"{i + 1}\t{picked[i][2]}\n")
print(len(rows), "clean rows;", len(picked), "picked;", size, "per chunk")

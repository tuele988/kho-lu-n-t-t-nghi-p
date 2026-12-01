// Tách áo / quần ra khỏi ảnh sản phẩm của shop (ảnh chụp trải phẳng, nền sáng một màu) để dùng khi thử đồ:
//   cutout  – ảnh trang phục đã xoá nền, cắt sát viền (dán lên ảnh 2D của khách)
//   texture – trang phục phủ trên màu chủ đạo của chính nó, không còn chỗ trong suốt (dán lên mô hình 3D)
//   color   – màu chủ đạo của trang phục

const MAX_SIZE = 512; // thu nhỏ ảnh cho nhanh
// Ảnh sản phẩm của shop có nền đồng màu tuyệt đối (242,242,242), còn áo trắng chỉ lệch 2–8 đơn vị so với nền,
// nên ngưỡng phải rất nhỏ (đo trên 30 ảnh: ngưỡng 24 làm mất 90 % áo trắng, ngưỡng 4 giữ nguyên áo)
const BG_TOLERANCE = 4;
const EDGE_SOFTNESS = 24; // viền áo: điểm lệch màu nền < 24 thì làm trong suốt một phần, tránh viền xám quanh áo
const MIN_UNIFORM_BORDER = 0.9; // >= 90 % điểm trên mép ảnh phải giống màu nền, nếu không là ảnh chụp ngoài trời / người mẫu
// Bóng đổ trong ảnh sản phẩm: dải xám tối dần đều (238 -> ~170) dày ~20px bên trái / dưới trang phục.
// Khác với trang phục: không có màu (xám), không sáng hơn nền, tối dần từng chút một; mép trang phục thì đổi màu đột ngột.
const SHADOW_MAX_SATURATION = 10;
const SHADOW_MAX_STEP = 8; // mỗi bước đi vào trong tối thêm tối đa 8
const SHADOW_MAX_WIDTH = 28; // bóng dày tối đa 28px (ảnh đã thu về 512px)
// Đồ xám nhạt / trắng cùng tông với bóng: xoá rộng sẽ ăn vào vải (mép răng cưa), nên chỉ xoá dải mỏng;
// phần bóng còn lại cùng màu với vải nên gần như không thấy
const SHADOW_WIDTH_LIGHT_GARMENT = 6;

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

// Xoá nền bằng cách "loang" từ các điểm ở mép ảnh: điểm nào màu gần màu nền thì là nền, lan sang điểm kề nó.
// Chỉ xoá vùng nền nối liền với mép ảnh, nên phần áo có màu gần giống nền (áo trắng) vẫn giữ nếu có đường viền bao quanh.
export const cutOutGarment = (canvas) => {
  const { width: W, height: H } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const image = ctx.getImageData(0, 0, W, H);
  const d = image.data;

  // Màu nền = trung vị màu các điểm trên mép ảnh
  const border = [];
  for (let x = 0; x < W; x += 2) border.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y += 2) border.push(y * W, y * W + W - 1);
  const bg = [0, 1, 2].map((c) => median(border.map((i) => d[i * 4 + c])));
  const distance = (i) => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]);
  const isBg = (i) => distance(i) <= BG_TOLERANCE;

  // Nền không trơn (ảnh lifestyle, người mẫu ngoài trời) -> không tách được
  if (border.filter((i) => distance(i) <= 8).length < border.length * MIN_UNIFORM_BORDER) return null;

  const background = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  for (const i of border) {
    if (!background[i] && isBg(i)) {
      background[i] = 1;
      queue[tail++] = i;
    }
  }
  const neighbors = (i) => {
    const x = i % W;
    return [i - W, i + W, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1].filter((n) => n >= 0 && n < W * H);
  };
  while (head < tail) {
    const i = queue[head++];
    for (const n of neighbors(i)) {
      if (!background[n] && isBg(n)) {
        background[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // Bước 2: xoá bóng đổ – loang tiếp từ nền qua các điểm "giống bóng" (xem SHADOW_*)
  const brightness = (i) => (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
  const saturation = (i) => Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  const bgBrightness = (bg[0] + bg[1] + bg[2]) / 3;

  // Màu trung bình của phần còn lại sau bước 1 -> đồ xám nhạt / trắng thì chỉ xoá bóng mỏng
  let sr = 0, sg = 0, sb = 0, sn = 0;
  for (let i = 0; i < W * H; i += 3) {
    if (background[i]) continue;
    sr += d[i * 4]; sg += d[i * 4 + 1]; sb += d[i * 4 + 2]; sn++;
  }
  const avg = [sr, sg, sb].map((v) => v / Math.max(1, sn));
  const lightGray = Math.max(...avg) - Math.min(...avg) <= 14 && (avg[0] + avg[1] + avg[2]) / 3 >= 150;
  const shadowWidth = lightGray ? SHADOW_WIDTH_LIGHT_GARMENT : SHADOW_MAX_WIDTH;

  const depth = new Uint8Array(W * H); // khoảng cách (px) tính từ nền thật
  head = 0;
  while (head < tail) {
    const i = queue[head++]; // hàng đợi vẫn còn nguyên các điểm nền ở bước 1
    if (depth[i] >= shadowWidth) continue;
    const v = brightness(i);
    for (const n of neighbors(i)) {
      if (background[n]) continue;
      const vn = brightness(n);
      if (saturation(n) <= SHADOW_MAX_SATURATION && vn <= bgBrightness + 1 && vn <= v + 1 && vn >= v - SHADOW_MAX_STEP) {
        background[n] = 1;
        depth[n] = depth[i] + 1;
        queue[tail++] = n;
      }
    }
  }

  // Khung bao trang phục + màu chủ đạo
  let minX = W, minY = H, maxX = -1, maxY = -1, r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < W * H; i++) {
    if (background[i]) {
      d[i * 4 + 3] = 0;
      continue;
    }
    const x = i % W, y = (i / W) | 0;
    // Điểm sát nền: độ trong suốt theo độ lệch màu so với nền (viền mềm, không còn quầng xám)
    const touchesBg = (x > 0 && background[i - 1]) || (x < W - 1 && background[i + 1])
      || (i >= W && background[i - W]) || (i < W * (H - 1) && background[i + W]);
    if (touchesBg) d[i * 4 + 3] = Math.min(255, Math.round((255 * distance(i)) / EDGE_SOFTNESS));
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; n++;
  }
  // Gần như toàn bộ ảnh là nền, hoặc không tách được nền (ảnh chụp người mẫu, nền nhiều màu) -> không dùng
  if (n < W * H * 0.05 || n > W * H * 0.92) return null;
  ctx.putImageData(image, 0, 0);

  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const cutout = document.createElement('canvas');
  cutout.width = cw;
  cutout.height = ch;
  cutout.getContext('2d').drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);

  const hex = (v) => Math.round(v / n).toString(16).padStart(2, '0');
  const color = `#${hex(r)}${hex(g)}${hex(b)}`;

  const texture = document.createElement('canvas');
  texture.width = cw;
  texture.height = ch;
  const tctx = texture.getContext('2d');
  tctx.fillStyle = color;
  tctx.fillRect(0, 0, cw, ch);
  tctx.drawImage(cutout, 0, 0);

  return { cutout, texture, color, coverage: n / (W * H) };
};

// Ảnh lỗi / bị chặn CORS / không tách được nền -> null (phòng thử đồ dùng màu thay thế)
export const loadGarmentImage = async (url) => {
  if (!url) return null;
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, canvas.width, canvas.height);
    return cutOutGarment(canvas);
  } catch {
    return null; // ảnh không tải được hoặc canvas bị "tainted" do khác domain
  }
};

// Kiểu trang phục và màu của sản phẩm, dùng chung cho mô hình 3D và ảnh 2D

// Danh mục sản phẩm (Products.Category) -> kiểu trang phục để dựng hình
export const garmentOf = (category = '') => {
  switch (category) {
    case 'AoThun':
      return { kind: 'top', sleeve: 'short' };
    case 'AoSoMi':
      return { kind: 'top', sleeve: 'long', collar: true };
    case 'AoKhoac':
      return { kind: 'top', sleeve: 'long', outer: true };
    case 'QuanJean':
    case 'QuanTay':
      return { kind: 'bottom', length: 'long' };
    case 'QuanShort':
      return { kind: 'bottom', length: 'short' };
    default:
      return { kind: 'top', sleeve: 'short' };
  }
};

// Màu đọc từ tên sản phẩm (đã bỏ dấu); cụm dài đặt trước
const NAME_COLORS = [
  ['xanh dam', '#1e3a8a'], ['xanh nhat', '#93c5fd'], ['xanh', '#2563eb'], ['trang', '#f5f5f4'], ['den', '#1f2937'],
  ['be', '#d6c7a1'], ['caro', '#b45309'], ['denim', '#3b5b8c'], ['jean', '#3b5b8c'], ['kaki', '#b8a27a'],
  ['xam', '#9ca3af'], ['do', '#b91c1c'], ['hong', '#f9a8d4'], ['nau', '#78350f'],
];

const CATEGORY_COLORS = {
  AoThun: '#e5e7eb', AoSoMi: '#f8fafc', AoKhoac: '#475569', QuanJean: '#3b5b8c', QuanTay: '#1f2937', QuanShort: '#78716c',
};

const removeDiacritics = (s) =>
  s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');

const colorFromName = (name = '') => {
  const padded = ` ${removeDiacritics(name).replace(/[^a-z0-9]+/g, ' ')} `;
  return NAME_COLORS.find(([word]) => padded.includes(` ${word} `))?.[1] ?? null;
};

// Màu trung bình của ảnh sản phẩm, bỏ qua nền gần trắng. Ảnh lỗi / bị chặn CORS -> null
const colorFromImage = (url) =>
  new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 40;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235) continue; // nền trắng
          r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
        }
        if (n < 20) return resolve(null);
        const hex = (v) => Math.round(v / n).toString(16).padStart(2, '0');
        resolve(`#${hex(r)}${hex(g)}${hex(b)}`);
      } catch {
        resolve(null); // canvas bị "tainted" do ảnh khác domain
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

// Ưu tiên màu ghi trong tên ("Áo Sơ Mi Trắng"), rồi màu ảnh, cuối cùng màu mặc định theo danh mục
export const productColor = async (product) =>
  colorFromName(product?.name) ?? (await colorFromImage(product?.img)) ?? CATEGORY_COLORS[product?.category] ?? '#64748b';

// Độ rộng thêm của quần áo so với cơ thể theo độ vừa của size (diff: -2 chật ... +2 rộng)
export const easeOf = (diff = 0) => Math.min(0.3, Math.max(0.005, 0.05 + 0.04 * diff));

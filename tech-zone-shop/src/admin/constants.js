import { Clock, Truck, CheckCircle, XCircle } from 'lucide-react';

export const ORDER_STATUS = [
  { id: 'PENDING', name: 'Chờ xử lý', bgClass: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  { id: 'SHIPPING', name: 'Đang giao hàng', bgClass: 'bg-blue-50 text-blue-700 border-blue-200', icon: Truck },
  { id: 'DELIVERED', name: 'Đã giao thành công', bgClass: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle },
  { id: 'CANCELLED', name: 'Đã hủy', bgClass: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle },
];

export const initialProductFormState = {
  idProduct: '', name: '', category: '', price: '', oldPrice: '',
  totalSold: 0, views: 0, stock: '', isBestSeller: false, img: '', desc: '',
};

// Danh mục quần áo (sửa danh sách này nếu muốn thêm/bớt)
export const PRODUCT_CATEGORIES = [
  { value: 'AoThun', label: 'Áo thun' },
  { value: 'AoSoMi', label: 'Áo sơ mi' },
  { value: 'AoKhoac', label: 'Áo khoác' },
  { value: 'QuanJean', label: 'Quần jean' },
  { value: 'QuanShort', label: 'Quần short' },
  { value: 'QuanTay', label: 'Quần tây' },
];

// 259000 -> "259,000"
export const formatNumber = (value) => {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits === '' ? '' : Number(digits).toLocaleString('en-US');
};

// Hiển thị tiền: 259000 -> "259,000 ₫"
export const formatVND = (value) => `${Number(value || 0).toLocaleString('en-US')} ₫`;
// Tên tiếng Việt của các ý định mà mô hình ML.NET phân loại (nhãn trong EcommerceApi/Chatbot/Data/intents.tsv)
export const INTENT_LABELS = {
  chao_hoi: 'Chào hỏi',
  cam_on: 'Cảm ơn',
  tim_san_pham: 'Tìm sản phẩm',
  hoi_gia: 'Hỏi giá',
  hoi_size: 'Hỏi size',
  tra_cuu_don: 'Tra cứu đơn',
  huy_doi_don: 'Hủy / đổi đơn',
  doi_tra: 'Đổi trả',
  phi_ship: 'Phí ship',
  thanh_toan: 'Thanh toán',
  khuyen_mai: 'Khuyến mãi',
  khieu_nai: 'Khiếu nại',
  gap_nhan_vien: 'Gặp nhân viên',
};
export const intentLabel = (id) => INTENT_LABELS[id] || id || '—';

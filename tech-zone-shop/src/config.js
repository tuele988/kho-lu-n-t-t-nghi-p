// Địa chỉ backend (EcommerceApi) dùng chung cho toàn bộ frontend.
// Đổi bằng biến môi trường VITE_API_URL trong file tech-zone-shop/.env (vd: VITE_API_URL=https://localhost:44361),
// không cần sửa từng file nữa.
export const API_BASE = (import.meta.env.VITE_API_URL || 'https://localhost:44361').replace(/\/+$/, '');

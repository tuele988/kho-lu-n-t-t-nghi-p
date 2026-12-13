import { Navigate } from 'react-router-dom';
import { adminSession, isAdminToken } from '../data/session';

// Chỉ cho vào trang quản trị khi có token admin còn hạn và token đó mang quyền admin
// (trước đây chỉ kiểm tra "có token", nên khách hàng đăng nhập ở shop cũng vào được /admin)
function RequireAuth({ children }) {
  const token = adminSession.token();
  if (!token || !isAdminToken(token)) {
    adminSession.clear();
    return <Navigate to="/admin/login" replace />;
  }
  return children;
}

export default RequireAuth;

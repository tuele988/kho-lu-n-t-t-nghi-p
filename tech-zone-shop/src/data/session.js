// Phiên đăng nhập – tách riêng cho khách hàng (trang shop) và admin (trang quản trị):
// trước đây cả hai cùng lưu vào localStorage.token nên đăng nhập bên này sẽ đè / làm mất phiên bên kia.
// Token JWT hết hạn thì phiên tự xoá, giao diện không còn hiện "Chào, ..." với token đã chết.

// Đọc phần payload của JWT (không kiểm tra chữ ký – việc đó do server làm; ở đây chỉ để biết hạn dùng / quyền)
export const decodeJwt = (token) => {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
};

const isExpired = (claims) => !claims?.exp || claims.exp * 1000 <= Date.now();

// Quyền lấy từ chính token (server ký), không tin thông tin user lưu riêng trong localStorage
export const rolesOf = (token) => {
  const claims = decodeJwt(token || '') || {};
  const role = claims.role ?? claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
  return (Array.isArray(role) ? role : role ? [role] : []).map((r) => String(r).toLowerCase());
};

export const isAdminToken = (token) => rolesOf(token).includes('admin');

const createSession = (tokenKey, userKey) => {
  const clear = () => {
    localStorage.removeItem(tokenKey);
    localStorage.removeItem(userKey);
  };

  // Token còn hạn, hết hạn thì xoá phiên và trả null
  const token = () => {
    const value = localStorage.getItem(tokenKey);
    if (!value) return null;
    if (isExpired(decodeJwt(value))) {
      clear();
      return null;
    }
    return value;
  };

  const user = () => {
    if (!token()) return null;
    try {
      return JSON.parse(localStorage.getItem(userKey));
    } catch {
      return null;
    }
  };

  const save = (newToken, newUser) => {
    localStorage.setItem(tokenKey, newToken);
    localStorage.setItem(userKey, JSON.stringify(newUser));
  };

  const authHeader = () => {
    const value = token();
    return value ? { Authorization: `Bearer ${value}` } : {};
  };

  return { token, user, save, clear, authHeader };
};

// Khách hàng giữ tên khoá cũ ('token', 'user') để người đang đăng nhập không bị đăng xuất
export const userSession = createSession('token', 'user');
export const adminSession = createSession('admin_token', 'admin_user');

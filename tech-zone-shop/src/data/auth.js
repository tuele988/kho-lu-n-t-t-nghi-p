import { useState } from 'react';
import { userSession } from './session';
import { API_BASE } from '../config';

export const useAuth = () => {
  const [user, setUser] = useState(userSession.user());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Hàm đăng ký
  const register = async (userData) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Đăng ký thất bại');
      
      return { success: true };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Hàm đăng nhập
  const login = async (credentials) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Đăng nhập thất bại');

      // Lưu user và token (tùy theo backend trả về)
      // Giả sử backend trả về: { user: { id, name, role, email }, token: "..." }
      setUser(data.user);
      userSession.save(data.token, data.user);
      
      return { success: true, user: data.user };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Hàm đăng xuất
  const logout = () => {
    setUser(null);
    userSession.clear();
  };

  return { user, loading, error, register, login, logout };
};
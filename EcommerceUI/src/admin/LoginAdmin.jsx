import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom'; // 1. Import useNavigate
import { adminSession, isAdminToken } from '../data/session';
import GlobalStyle from '../components/GlobalStyle';
import { API_BASE } from '../config';

export default function Login({ onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const navigate = useNavigate(); // 2. Khởi tạo hook navigate

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      // Server lỗi có thể trả HTML / body rỗng -> đọc text rồi mới parse
      const text = await response.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        /* không phải JSON */
      }

      if (!response.ok) {
        throw new Error(data.message || (response.status >= 500 ? `Máy chủ đang gặp lỗi (${response.status}), vui lòng thử lại sau.` : 'Đăng nhập thất bại, vui lòng kiểm tra lại!'));
      }

      if (data.token) {
        // Tài khoản khách hàng đúng mật khẩu nhưng không có quyền quản trị -> không cho vào
        if (!isAdminToken(data.token)) {
          throw new Error('Tài khoản này không có quyền quản trị.');
        }
        adminSession.save(data.token, data.user);

        // 3. Gọi callback an toàn bằng ?. nếu có truyền từ prop
        if (typeof onLoginSuccess === 'function') {
          onLoginSuccess();
        } else {
          // Nếu không truyền prop, tự động điều hướng sang trang Admin
          navigate('/admin');
        }
      } else {
        throw new Error('Không nhận được token từ hệ thống.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    // Cùng kiểu với trang đăng nhập của shop (pages/Login.jsx): nền ivory, khung trắng góc vuông, tiêu đề chữ có chân
    <div className="font-body min-h-screen bg-ivory text-ink flex flex-col items-center justify-center px-6 py-12">
      <GlobalStyle />
      <a href="/" className="absolute top-8 left-8 text-xs font-semibold uppercase tracking-widest opacity-70 hover:opacity-100 transition">
        ← Về cửa hàng
      </a>

      <div className="font-display italic text-3xl mb-6">Stylezone</div>

      <div className="w-full max-w-md bg-white p-8 md:p-10 rounded-sm border border-line">
        <div className="text-center mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-2 text-brand-600">Dành cho nhân viên cửa hàng</p>
          <h2 className="font-display text-3xl font-medium">Đăng nhập quản trị</h2>
        </div>

        {error && (
          <div className="mb-5 p-3 text-xs bg-red-50 text-red-600 border border-red-200 rounded-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="space-y-5">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-semibold uppercase tracking-wider mb-2 text-slate-500">Email</label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@gmail.com"
              className="w-full p-3 text-sm bg-white border border-line rounded-sm outline-none focus:border-brand-600"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold uppercase tracking-wider mb-2 text-slate-500">Mật khẩu</label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full p-3 text-sm bg-white border border-line rounded-sm outline-none focus:border-brand-600"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 text-xs font-semibold uppercase tracking-widest text-white bg-navy hover:bg-brand-700 disabled:opacity-60 rounded-sm transition-colors"
          >
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>
      </div>
    </div>
  );
}
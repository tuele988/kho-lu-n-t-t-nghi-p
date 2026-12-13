import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom'; // 1. Import useNavigate
import { TrendingUp, Mail, Lock } from 'lucide-react';
import { adminSession, isAdminToken } from '../data/session';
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
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 bg-indigo-50 rounded-xl text-indigo-600 mb-2">
            <TrendingUp className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">NovaAdmin Portal</h2>
          <p className="text-sm text-slate-500">Đăng nhập tài khoản Quản trị viên</p>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl text-sm text-center font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Email / Tài khoản</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input 
                type="email" 
                required 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com" 
                className="w-full pl-10 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none" 
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Mật khẩu</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input 
                type="password" 
                required 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••" 
                className="w-full pl-10 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none" 
              />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 rounded-xl shadow-md transition-colors"
          >
            {loading ? 'Đang xác thực...' : 'Đăng nhập vào Hệ thống'}
          </button>
        </form>
      </div>
    </div>
  );
}
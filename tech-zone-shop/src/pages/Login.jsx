import React, { useState } from 'react';
import { INK, RUST, NAVY, IVORY } from '../theme';

export default function Login({ onLoginSuccess, onBackToStore }) {
  // Trạng thái chuyển đổi giữa Login và Register
  const [isRegistering, setIsRegistering] = useState(false);
  
  // Các state lưu trữ form dữ liệu
  const [name, setName] = useState(''); // Chỉ dùng khi đăng ký
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setLoading(false);

    // 1. Kiểm tra nhanh dữ liệu đầu vào
    if (!email || !password || (isRegistering && !name)) {
      setError('Vui lòng điền đầy đủ thông tin bắt buộc.');
      return;
    }

    setLoading(true);

    try {
      // Xác định endpoint và dữ liệu body gửi đi dựa trên trạng thái form
      const endpoint = isRegistering 
        ? 'https://localhost:44361/api/auth/register' 
        : 'https://localhost:44361/api/auth/login';
        
      const bodyData = isRegistering 
        ? { name, email, password } 
        : { email, password };

      // 2. Gọi API thực tế
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData)
      });
      
      const resData = await response.json();

      // Nếu server trả về mã lỗi (400, 401, 500...), ném lỗi ra khối catch
      if (!response.ok) {
        throw new Error(resData.message || 'Xử lý thất bại. Vui lòng thử lại.');
      }

      // 3. Xử lý phản hồi thành công từ server
      if (isRegistering) {
        // --- TRƯỜNG HỢP ĐĂNG KÝ THÀNH CÔNG ---
        setSuccessMessage('Đăng ký tài khoản thành công! Thử đăng nhập ngay.');
        setIsRegistering(false); // Chuyển người dùng về giao diện đăng nhập
        setName('');
        setPassword('');
      } else {
        // --- TRƯỜNG HỢP ĐĂNG NHẬP THÀNH CÔNG ---
        // Lưu thông tin thật được gửi về từ Backend (JWT Token & thông tin User)
        localStorage.setItem('token', resData.token);
        localStorage.setItem('user', JSON.stringify(resData.user));

        // CHỈNH SỬA TẠI ĐÂY: Load lại trang chủ sau khi đăng nhập thành công
        window.location.href = '/'; 
        
        // Mẹo phụ: Nếu bạn muốn load lại đúng ngay tại trang hiện tại thay vì về trang chủ,
        // bạn có thể dùng: window.location.reload();
      }
    } catch (err) {
      setError(err.message || 'Có lỗi xảy ra khi kết nối đến hệ thống. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="font-body min-h-screen flex flex-col justify-center items-center px-6 py-12 animate-fadeIn" style={{ backgroundColor: IVORY, color: INK }}>
      
      {/* Nút quay lại trang chủ cửa hàng nhanh */}
      <button 
        onClick={onBackToStore || (() => window.location.href = '/')} 
        className="absolute top-8 left-8 text-xs font-semibold uppercase tracking-widest flex items-center gap-1 opacity-70 hover:opacity-100 transition"
      >
        ← Quay lại cửa hàng
      </button>

      <div className="w-full max-w-md bg-white p-8 md:p-10 rounded-sm shadow-sm border" style={{ borderColor: '#E4DFD3' }}>
        
        {/* Tiêu đề động tùy biến theo trạng thái form */}
        <div className="text-center mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-2" style={{ color: RUST }}>
            {isRegistering ? 'Tham gia cùng chúng tôi' : 'Chào mừng bạn trở lại'}
          </p>
          <h2 className="font-display text-3xl font-medium">
            {isRegistering ? 'Đăng Ký' : 'Đăng Nhập'}
          </h2>
        </div>

        {/* Thông báo lỗi nếu có */}
        {error && (
          <div className="mb-5 p-3 text-xs bg-red-50 text-red-600 border border-red-200 rounded-sm">
            {error}
          </div>
        )}

        {/* Thông báo thành công nếu có */}
        {successMessage && (
          <div className="mb-5 p-3 text-xs bg-green-50 text-green-600 border border-green-200 rounded-sm">
            {successMessage}
          </div>
        )}

        {/* Form xử lý */}
        <form onSubmit={handleSubmit} className="space-y-5">
          
          {/* Ô nhập Tên hiển thị (Chỉ xuất hiện khi chọn Đăng ký) */}
          {isRegistering && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-stone-500">
                Họ và tên
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className="w-full p-3 text-sm border rounded-sm focus:outline-none focus:border-stone-500 bg-white"
                style={{ borderColor: '#D8D0BF' }}
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-stone-500">
              Địa chỉ Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@gmail.com"
              className="w-full p-3 text-sm border rounded-sm focus:outline-none focus:border-stone-500 bg-white"
              style={{ borderColor: '#D8D0BF' }}
              required
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Mật khẩu
              </label>
              {!isRegistering && (
                <a href="#forgot" className="text-xs text-stone-400 underline underline-offset-2 hover:text-stone-600">
                  Quên mật khẩu?
                </a>
              )}
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full p-3 text-sm border rounded-sm focus:outline-none focus:border-stone-500 bg-white"
              style={{ borderColor: '#D8D0BF' }}
              required
            />
          </div>

          {/* Nút Submit động */}
          <button
            type="submit"
            disabled={loading}
            className="w-full text-white text-xs font-semibold uppercase tracking-widest py-4 rounded-sm transition duration-300 hover:opacity-90 flex justify-center items-center"
            style={{ backgroundColor: NAVY }}
          >
            {loading ? (
              <span className="inline-block animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
            ) : (
              isRegistering ? "Tạo tài khoản" : "Đăng Nhập"
            )}
          </button>
        </form>

        {/* Khu vực chuyển đổi giữa Đăng Nhập / Đăng Ký */}
        <div className="mt-8 pt-6 border-t text-center text-sm text-stone-500" style={{ borderColor: '#E4DFD3' }}>
          {isRegistering ? (
            <>
              Đã có tài khoản?{' '}
              <button 
                type="button"
                onClick={() => { setIsRegistering(false); setError(''); }} 
                className="font-semibold underline underline-offset-4 focus:outline-none" 
                style={{ color: INK }}
              >
                Đăng nhập ngay
              </button>
            </>
          ) : (
            <>
              Chưa có tài khoản?{' '}
              <button 
                type="button" 
                onClick={() => { setIsRegistering(true); setError(''); }}
                className="font-semibold underline underline-offset-4 focus:outline-none" 
                style={{ color: INK }}
              >
                Tạo tài khoản mới
              </button>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
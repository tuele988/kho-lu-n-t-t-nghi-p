import React, { useState, useEffect } from 'react';
import { INK, NAVY, IVORY } from '../theme';

export default function Header({ cartCount, onLogoClick, onCartClick, onLoginClick }) {
  const [user, setUser] = useState(null);

  // Kiểm tra trạng thái đăng nhập mỗi khi Header component mount hoặc khi chuyển trang
  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        console.error('Lỗi phân tích thông tin user:', e);
      }
    }
  }, []);

  // Hàm xử lý đăng xuất nhanh
  const handleLogout = () => {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    setUser(null);
    window.location.reload(); // Tải lại trang để cập nhật mọi trạng thái ẩn/hiện
  };

  return (
    <header className="font-body sticky top-0 z-50 border-b" style={{ backgroundColor: IVORY, borderColor: '#E4DFD3' }}>
      <div className="max-w-7xl mx-auto px-6 py-5 flex justify-between items-center">

        {/* LOGO */}
        <button onClick={onLogoClick} className="font-display text-2xl tracking-tight italic" style={{ color: INK }}>
          Stylezone
        </button>

        {/* NAVIGATION */}
        <nav className="hidden md:flex items-center space-x-10 text-xs font-semibold uppercase tracking-widest" style={{ color: INK }}>
          <a href="#products" className="hover:opacity-60 transition">Trang Phục</a>
          <a href="#bestsellers" className="hover:opacity-60 transition">Bán Chạy</a>
          <a href="#" className="hover:opacity-60 transition">Hỗ Trợ</a>
        </nav>

        {/* RIGHT ACTIONS (CART & AUTH) */}
        <div className="flex items-center gap-6">

          {/* Nút Đăng nhập / Tên User */}
          <div className="text-xs font-semibold uppercase tracking-widest">
            {user ? (
              <div className="flex items-center gap-3">
                <span className="opacity-70 normal-case">Chào, {user.name}</span>
                <button
                  onClick={handleLogout}
                  className="hover:text-red-600 transition text-[10px] border px-2 py-1 rounded-sm border-stone-300"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <button
                onClick={onLoginClick}
                className="hover:opacity-60 transition"
                style={{ color: INK }}
              >
                Đăng nhập
              </button>
            )}
          </div>

          {/* Giỏ hàng — nhấn sẽ điều hướng sang trang giỏ hàng */}
          <button onClick={onCartClick} className="relative flex items-center gap-2 text-xs font-semibold uppercase tracking-widest" style={{ color: INK }}>
            Giỏ hàng
            <span className="flex items-center justify-center w-5 h-5 rounded-full text-white text-[10px]" style={{ backgroundColor: NAVY }}>
              {cartCount}
            </span>
          </button>
        </div>

      </div>
    </header>
  );
}
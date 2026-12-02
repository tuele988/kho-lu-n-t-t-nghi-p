import React, { useState, useEffect } from 'react';
import { INK, NAVY, IVORY } from '../theme';
import { userSession } from '../data/session';

// Ô tìm kiếm sản phẩm (gõ không dấu cũng được)
function SearchInput({ value, onChange, className = '' }) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">Tìm sản phẩm</span>
      <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#6E838A' }} fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Tìm áo, quần..."
        className="w-full h-9 pl-9 pr-3 text-sm rounded-full bg-white outline-none focus:ring-2"
        style={{ border: '1px solid #D5DFE1', color: INK }}
      />
    </label>
  );
}

export default function Header({ cartCount, onLogoClick, onCartClick, onLoginClick, onOrdersClick, search = '', onSearch }) {
  const [user, setUser] = useState(null);

  // Kiểm tra trạng thái đăng nhập khi Header mount; token hết hạn thì phiên tự xoá -> hiện nút Đăng nhập
  useEffect(() => {
    setUser(userSession.user());
  }, []);

  // Hàm xử lý đăng xuất nhanh
  const handleLogout = () => {
    userSession.clear();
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
        <nav className="hidden lg:flex items-center space-x-10 text-xs font-semibold uppercase tracking-widest" style={{ color: INK }}>
          <a href="#products" className="hover:opacity-60 transition">Trang Phục</a>
          <a href="#bestsellers" className="hover:opacity-60 transition">Bán Chạy</a>
          <a href="#" className="hover:opacity-60 transition">Hỗ Trợ</a>
        </nav>

        {onSearch && <SearchInput value={search} onChange={onSearch} className="hidden md:block w-56 xl:w-72" />}

        {/* RIGHT ACTIONS (CART & AUTH) */}
        <div className="flex items-center gap-4 sm:gap-6">

          {/* Nút Đăng nhập / Tên User */}
          <div className="text-xs font-semibold uppercase tracking-widest">
            {user ? (
              <div className="flex items-center gap-3">
                <span className="opacity-70 normal-case hidden sm:inline">Chào, {user.name}</span>
                {onOrdersClick && (
                  <button onClick={onOrdersClick} className="hover:opacity-60 transition" style={{ color: INK }}>
                    Đơn hàng
                  </button>
                )}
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
      {/* Điện thoại: ô tìm kiếm nằm dòng riêng dưới logo */}
      {onSearch && (
        <div className="md:hidden px-6 pb-4 -mt-1">
          <SearchInput value={search} onChange={onSearch} />
        </div>
      )}
    </header>
  );
}
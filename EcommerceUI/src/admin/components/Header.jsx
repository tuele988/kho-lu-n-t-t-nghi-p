import React from 'react';
import { Menu } from 'lucide-react';

// Thanh trên cùng: nút mở menu (điện thoại), tiêu đề trang, tài khoản admin đang đăng nhập
export default function Header({ title, user, onOpenMenu, children }) {
  const name = user?.fullName || user?.name || user?.email || 'Admin';
  return (
    <header className="h-14 bg-white/90 backdrop-blur border-b border-slate-200 sticky top-0 z-30 flex items-center gap-3 px-4 md:px-6">
      <button onClick={onOpenMenu} aria-label="Mở menu" className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-600 md:hidden">
        <Menu className="w-5 h-5" />
      </button>
      <h1 className="text-base md:text-lg font-bold text-slate-900 truncate">{title}</h1>
      <div className="ml-auto flex items-center gap-2.5 min-w-0">
        {children}
        <div className="hidden sm:block text-right min-w-0">
          <div className="text-sm font-semibold text-slate-800 truncate max-w-[200px]">{name}</div>
          <div className="text-[11px] text-slate-400">Quản trị viên</div>
        </div>
        <div className="w-9 h-9 shrink-0 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-bold">
          {name.trim().charAt(0).toUpperCase()}
        </div>
      </div>
    </header>
  );
}

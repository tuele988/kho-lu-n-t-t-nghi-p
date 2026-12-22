import React from 'react';
import { Menu } from 'lucide-react';

// Thanh trên cùng: nút mở menu (điện thoại), tiêu đề trang, tài khoản admin đang đăng nhập
export default function Header({ title, user, onOpenMenu, children }) {
  const name = user?.fullName || user?.name || user?.email || 'Admin';
  return (
    <header className="h-16 bg-ivory border-b border-line sticky top-0 z-30 flex items-center gap-3 px-4 md:px-8">
      <button onClick={onOpenMenu} aria-label="Mở menu" className="p-2 -ml-2 rounded-md hover:bg-white text-ink md:hidden">
        <Menu className="w-5 h-5" />
      </button>
      <h1 className="font-display text-xl md:text-2xl text-ink truncate">{title}</h1>
      <div className="ml-auto flex items-center gap-3 min-w-0">
        {children}
        <div className="hidden sm:block text-right min-w-0 pl-3 border-l border-line">
          <div className="text-sm font-semibold text-ink truncate max-w-[200px]">{name}</div>
          <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Quản trị viên</div>
        </div>
        <div className="w-9 h-9 shrink-0 rounded-full bg-navy text-white flex items-center justify-center font-display text-sm">
          {name.trim().charAt(0).toUpperCase()}
        </div>
      </div>
    </header>
  );
}

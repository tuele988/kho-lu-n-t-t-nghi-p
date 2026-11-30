import React from 'react';
import { Menu, Bell, LogOut } from 'lucide-react';

export default function Header({ onToggleSidebar, onLogout }) {
  return (
    <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-10 flex items-center justify-between px-6">
      <button onClick={onToggleSidebar} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"><Menu className="w-5 h-5" /></button>
      <div className="flex items-center gap-4">
        <button className="p-2 text-slate-500 hover:bg-slate-100 rounded-full"><Bell className="w-5 h-5" /></button>
        <button
          onClick={onLogout}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors cursor-pointer border border-rose-100 shadow-xs"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Đăng xuất</span>
        </button>
        <img src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=100" alt="Avatar" className="w-9 h-9 rounded-full object-cover border border-slate-200" />
      </div>
    </header>
  );
}

import React from 'react';
import { TrendingUp, ShoppingBag, ClipboardList, LogOut } from 'lucide-react';

const TABS = [
  { id: 'products', label: 'Sản phẩm', icon: ShoppingBag },
  { id: 'orders', label: 'Đơn hàng', icon: ClipboardList },
  { id: 'comments', label: 'Đánh giá sản phẩm', icon: ClipboardList }
];

export default function Sidebar({ isOpen, activeTab, onChangeTab, onLogout }) {
  return (
    <aside 
      className={`bg-white border-r border-slate-200 w-64 fixed inset-y-0 left-0 z-50 flex flex-col justify-between transition-transform duration-300 ease-in-out ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="flex flex-col h-full overflow-y-auto">
        <div className="h-16 flex items-center px-6 border-b border-slate-100 gap-2 shrink-0">
          <TrendingUp className="w-6 h-6 text-indigo-600" />
          <span className="font-bold text-xl tracking-tight bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
            Admin
          </span>
        </div>

        <nav className="p-4 space-y-1 flex-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onChangeTab(id)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-xl transition-colors ${
                activeTab === id 
                  ? 'bg-indigo-50 text-indigo-600' 
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 shrink-0">
          <button 
            onClick={onLogout} 
            className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold rounded-xl text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
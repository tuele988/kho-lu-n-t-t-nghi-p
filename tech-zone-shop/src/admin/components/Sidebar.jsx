import React from 'react';
import { Store, LayoutDashboard, Package, ShoppingCart, Star, BrainCircuit, LogOut, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'orders', label: 'Đơn hàng', icon: ShoppingCart },
  { id: 'comments', label: 'Đánh giá', icon: Star },
  { id: 'chatbot', label: 'Huấn luyện chatbot', icon: BrainCircuit },
];

// mobileOpen: ngăn kéo trên điện thoại; collapsed: thu gọn chỉ còn icon trên máy tính
export default function Sidebar({ mobileOpen, collapsed, activeTab, onChangeTab, onToggleCollapse, onCloseMobile, onLogout }) {
  const narrow = collapsed ? 'md:w-[72px]' : 'md:w-60';
  const hideWhenNarrow = collapsed ? 'md:hidden' : '';

  return (
    <aside
      className={`bg-white border-r border-slate-200 w-64 ${narrow} fixed inset-y-0 left-0 z-50 flex flex-col transition-all duration-200 ${
        mobileOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
      } md:translate-x-0 md:shadow-none`}
    >
      <div className={`h-14 flex items-center gap-2 border-b border-slate-100 shrink-0 ${collapsed ? 'px-4 md:justify-center md:px-0' : 'px-4'}`}>
        <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
          <Store className="w-4 h-4" />
        </div>
        <span className={`font-bold text-slate-900 ${hideWhenNarrow}`}>Quản trị shop</span>
        <button onClick={onCloseMobile} aria-label="Đóng menu" className="ml-auto p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 md:hidden">
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onChangeTab(id)}
              title={collapsed ? label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                collapsed ? 'md:justify-center md:px-0' : ''
              } ${active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className={hideWhenNarrow}>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-100 space-y-1 shrink-0">
        <button
          onClick={onToggleCollapse}
          title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          className={`hidden md:flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-slate-500 hover:bg-slate-100 ${collapsed ? 'justify-center px-0' : ''}`}
        >
          {collapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
          <span className={hideWhenNarrow}>Thu gọn</span>
        </button>
        <button
          onClick={onLogout}
          title={collapsed ? 'Đăng xuất' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-rose-600 hover:bg-rose-50 ${collapsed ? 'md:justify-center md:px-0' : ''}`}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          <span className={hideWhenNarrow}>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}

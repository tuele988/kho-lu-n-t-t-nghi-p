import React from 'react';
import { LayoutDashboard, Package, ShoppingCart, Star, BrainCircuit, LogOut, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'orders', label: 'Đơn hàng', icon: ShoppingCart },
  { id: 'comments', label: 'Đánh giá', icon: Star },
  { id: 'chatbot', label: 'Huấn luyện chatbot', icon: BrainCircuit },
];

// mobileOpen: ngăn kéo trên điện thoại; collapsed: thu gọn chỉ còn icon trên máy tính
// Nền navy + logo chữ "Stylezone" giống trang shop, để trang quản trị cùng phong cách với website
export default function Sidebar({ mobileOpen, collapsed, activeTab, onChangeTab, onToggleCollapse, onCloseMobile, onLogout }) {
  const narrow = collapsed ? 'md:w-[72px]' : 'md:w-60';
  const hideWhenNarrow = collapsed ? 'md:hidden' : '';

  return (
    <aside
      className={`bg-navy text-white w-64 ${narrow} fixed inset-y-0 left-0 z-50 flex flex-col transition-all duration-200 ${
        mobileOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
      } md:translate-x-0 md:shadow-none`}
    >
      <div className={`h-16 flex items-center border-b border-white/10 shrink-0 ${collapsed ? 'px-5 md:justify-center md:px-0' : 'px-5'}`}>
        <div className={hideWhenNarrow}>
          <div className="font-display italic text-2xl leading-none tracking-tight">Stylezone</div>
          <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">Quản trị</div>
        </div>
        {/* Thu gọn: chỉ còn chữ cái đầu của logo */}
        <div className={`hidden font-display italic text-2xl leading-none ${collapsed ? 'md:block' : ''}`}>S</div>
        <button onClick={onCloseMobile} aria-label="Đóng menu" className="ml-auto p-1.5 rounded-md text-white/60 hover:bg-white/10 md:hidden">
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="py-4 flex-1 overflow-y-auto">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onChangeTab(id)}
              title={collapsed ? label : undefined}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-5 py-2.5 text-sm border-l-2 transition-colors ${
                collapsed ? 'md:justify-center md:px-0' : ''
              } ${active ? 'border-brand-300 bg-white/10 text-white font-semibold' : 'border-transparent text-white/65 hover:text-white hover:bg-white/5'}`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              <span className={hideWhenNarrow}>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="py-3 border-t border-white/10 shrink-0">
        <button
          onClick={onToggleCollapse}
          title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          className={`hidden md:flex w-full items-center gap-3 px-5 py-2 text-sm text-white/55 hover:text-white ${collapsed ? 'justify-center px-0' : ''}`}
        >
          {collapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.75} /> : <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.75} />}
          <span className={hideWhenNarrow}>Thu gọn</span>
        </button>
        <button
          onClick={onLogout}
          title={collapsed ? 'Đăng xuất' : undefined}
          className={`w-full flex items-center gap-3 px-5 py-2 text-sm text-white/55 hover:text-rose-300 ${collapsed ? 'md:justify-center md:px-0' : ''}`}
        >
          <LogOut className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
          <span className={hideWhenNarrow}>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ProductsPage from './products/ProductsPage';
import OrdersPage from './orders/OrdersPage';
import AdminChat from '../chatui/AdminChat';
import CommentsPage from './comments/comment';
import { adminSession } from '../data/session';
export { ORDER_STATUS } from './constants';

const PAGE_TITLES = {
  products: 'Sản phẩm',
  orders: 'Đơn hàng',
  comments: 'Đánh giá sản phẩm',
};

const COLLAPSE_KEY = 'admin_sidebar_collapsed';

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

export default function AdminDashboard({ onLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [activeTab, setActiveTab] = useState('products');
  const navigate = useNavigate();

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      try { localStorage.setItem(COLLAPSE_KEY, prev ? '0' : '1'); } catch { /* bỏ qua */ }
      return !prev;
    });
  };

  const handleLogoutClick = () => {
    if (window.confirm('Bạn có chắc chắn muốn đăng xuất khỏi hệ thống quản trị?')) {
      // 1. Xóa phiên admin (phiên khách hàng ở trang shop giữ nguyên)
      adminSession.clear();
      sessionStorage.clear();

      // 2. Gọi prop onLogout nếu có
      if (typeof onLogout === 'function') {
        onLogout();
      }

      // 3. Điều hướng chính xác về đường dẫn /admin/login theo AppRoutes
      navigate('/admin/login', { replace: true });
    }
  };

  // Token admin hết hạn / không còn quyền khi đang thao tác -> về trang đăng nhập admin
  const handleSessionExpired = () => {
    adminSession.clear();
    if (typeof onLogout === 'function') onLogout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans overflow-x-hidden">
      {/* Nền mờ khi mở menu trên điện thoại */}
      {mobileOpen && (
        <div className="fixed inset-0 bg-slate-900/40 z-40 md:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <Sidebar
        mobileOpen={mobileOpen}
        collapsed={collapsed}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          setMobileOpen(false);
        }}
        onToggleCollapse={toggleCollapsed}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogoutClick}
      />

      <div className={`flex flex-col min-w-0 min-h-screen transition-all duration-200 ${collapsed ? 'md:ml-[72px]' : 'md:ml-60'}`}>
        <Header
          title={PAGE_TITLES[activeTab]}
          user={adminSession.user()}
          onOpenMenu={() => setMobileOpen(true)}
        />

        {/* pb-24: chừa chỗ cho nút chat nổi ở góc phải dưới */}
        <main className="flex-1 w-full p-3 md:p-5 pb-24 md:pb-24 space-y-4">
          {activeTab === 'products' && <ProductsPage onLogout={handleSessionExpired} />}
          {activeTab === 'orders' && <OrdersPage />}
          {activeTab === 'comments' && <CommentsPage />}
        </main>
      </div>

      <AdminChat />
    </div>
  );
}

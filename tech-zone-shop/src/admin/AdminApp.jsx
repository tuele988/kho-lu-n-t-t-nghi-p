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
  products: 'Quản Lý Kho Sản Phẩm',
  orders: 'Quản Lý Đơn Hàng',
  comments: 'Quản Lý Đánh Giá Sản Phẩm'
};

export default function AdminDashboard({ onLogout }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('products');
  const navigate = useNavigate();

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
    <div className="min-h-screen bg-slate-50 text-slate-800 flex font-sans overflow-x-hidden relative">
      {/* Backdrop mờ cho Mobile khi Sidebar mở */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/40 z-40 md:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <Sidebar
        isOpen={isSidebarOpen}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (window.innerWidth < 768) setIsSidebarOpen(false);
        }}
        onLogout={handleLogoutClick}
      />

      {/* Main Content Area */}
      <div 
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out ml-0 ${
          isSidebarOpen ? 'md:ml-64' : 'md:ml-0'
        }`}
      >
        <Header 
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} 
          onLogout={handleLogoutClick} 
        />

        <main className="p-4 md:p-6 space-y-6 flex-1 max-w-[1600px] w-full mx-auto">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              {PAGE_TITLES[activeTab]}
            </h1>
            <p className="text-sm text-slate-500">Hệ thống API kết hợp Custom Hooks quản lý</p>
          </div>

          {activeTab === 'products' && <ProductsPage onLogout={handleSessionExpired} />}
          {activeTab === 'orders' && <OrdersPage />}
          {activeTab === 'comments' && <CommentsPage />}
          
          <AdminChat />
        </main>
      </div>
    </div>
  );
}
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import OverviewPage from './overview/OverviewPage';
import ProductsPage from './products/ProductsPage';
import OrdersPage from './orders/OrdersPage';
import AdminChat from '../chatui/AdminChat';
import CommentsPage from './comments/comment';
import TrainingPage from './chatbot/TrainingPage';
import { adminSession } from '../data/session';
import { useAdminNotifications, playChime } from '../data/adminHub';
import { NotificationBell, NewOrderToasts } from './components/Notifications';
import GlobalStyle from '../components/GlobalStyle';
export { ORDER_STATUS } from './constants';

const PAGE_TITLES = {
  overview: 'Tổng quan',
  products: 'Sản phẩm',
  orders: 'Đơn hàng',
  comments: 'Đánh giá sản phẩm',
  chatbot: 'Huấn luyện chatbot',
};

const COLLAPSE_KEY = 'admin_sidebar_collapsed';
const MUTE_KEY = 'admin_notify_muted';
const MAX_NOTIFICATIONS = 30;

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
  const [activeTab, setActiveTab] = useState('overview');
  const navigate = useNavigate();

  // ===== Thông báo realtime: đơn hàng mới =====
  const [notifications, setNotifications] = useState([]); // mới nhất ở đầu, { ...thông báo, read }
  const [toasts, setToasts] = useState([]);
  const [refreshSignal, setRefreshSignal] = useState(0);   // tăng mỗi khi có đơn mới -> các trang tự tải lại
  const [openOrderId, setOpenOrderId] = useState(null);     // bấm thông báo -> mở chi tiết đơn đó
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
  });

  // Mỗi thông báo có key riêng: cùng một đơn có thể vừa "đặt" vừa "hủy"
  const hubStatus = useAdminNotifications((type, payload) => {
    const n = { ...payload, type, key: `${type}-${payload.orderId}`, createdAt: payload.createdAt ?? payload.cancelledAt };
    setNotifications((prev) => [{ ...n, read: false }, ...prev.filter((x) => x.key !== n.key)].slice(0, MAX_NOTIFICATIONS));
    setToasts((prev) => [n, ...prev.filter((x) => x.key !== n.key)].slice(0, 3));
    setRefreshSignal((k) => k + 1);
    if (!muted) playChime();
  });

  const unread = notifications.filter((n) => !n.read).length;
  // Số thông báo chưa đọc hiện trên tab trình duyệt: "(2) Quản trị shop"
  useEffect(() => {
    const base = 'Quản trị shop';
    document.title = unread > 0 ? `(${unread}) ${base}` : base;
  }, [unread]);

  const openNotification = (n) => {
    setNotifications((prev) => prev.map((x) => (x.key === n.key ? { ...x, read: true } : x)));
    setToasts((prev) => prev.filter((x) => x.key !== n.key));
    setOpenOrderId(n.orderId);
    setActiveTab('orders');
  };
  const dismissToast = useCallback((key) => setToasts((prev) => prev.filter((x) => x.key !== key)), []);
  const toggleMute = () => {
    setMuted((m) => {
      try { localStorage.setItem(MUTE_KEY, m ? '0' : '1'); } catch { /* bỏ qua */ }
      return !m;
    });
  };
  const newOrderIds = new Set(notifications.filter((n) => !n.read && n.type === 'created').map((n) => n.orderId));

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
    <div className="min-h-screen bg-ivory text-slate-800 font-body overflow-x-hidden">
      {/* Cùng font với trang shop (Fraunces cho tiêu đề, Work Sans cho chữ thường) */}
      <GlobalStyle />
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
        >
          <NotificationBell
            items={notifications}
            status={hubStatus}
            muted={muted}
            onToggleMute={toggleMute}
            onOpen={openNotification}
            onMarkAllRead={() => setNotifications((prev) => prev.map((x) => ({ ...x, read: true })))}
            onShowList={() => setToasts([])}
          />
        </Header>

        {/* pb-24: chừa chỗ cho nút chat nổi ở góc phải dưới */}
        <main className="flex-1 w-full p-3 md:px-8 md:py-6 pb-24 md:pb-24 space-y-4">
          {activeTab === 'overview' && <OverviewPage onNavigate={setActiveTab} onLogout={handleSessionExpired} refreshSignal={refreshSignal} />}
          {activeTab === 'products' && <ProductsPage onLogout={handleSessionExpired} />}
          {activeTab === 'orders' && (
            <OrdersPage
              refreshSignal={refreshSignal}
              newOrderIds={newOrderIds}
              openOrderId={openOrderId}
              onOrderOpened={() => setOpenOrderId(null)}
            />
          )}
          {activeTab === 'comments' && <CommentsPage />}
          {activeTab === 'chatbot' && <TrainingPage onLogout={handleSessionExpired} />}
        </main>
      </div>

      <AdminChat />
      <NewOrderToasts toasts={toasts} onOpen={openNotification} onDismiss={dismissToast} />
    </div>
  );
}

import React, { useState } from 'react';
import { useMyOrders, cancelMyOrder, getStatusLabel, getStatusColor } from '../data/order';
import { fmt } from '../data/products';
import { INK, RUST, NAVY, SAND } from '../theme';

const STEPS = ['PENDING', 'SHIPPING', 'DELIVERED'];

const formatDate = (value) =>
  new Date(value).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Thanh tiến trình đơn: Chờ xử lý -> Đang giao -> Đã giao (đơn hủy thì không hiện)
function Progress({ status }) {
  const current = STEPS.indexOf(status);
  return (
    <ol className="flex items-center gap-2 text-[11px] uppercase tracking-widest" aria-label="Tiến trình đơn hàng">
      {STEPS.map((s, i) => {
        const done = i <= current;
        return (
          <li key={s} className="flex items-center gap-2" aria-current={i === current ? 'step' : undefined}>
            {i > 0 && <span className="w-6 sm:w-10 h-px" style={{ backgroundColor: done ? NAVY : '#C9D3D6' }} />}
            <span style={{ color: done ? INK : '#9BAEB2', fontWeight: i === current ? 700 : 500 }}>{getStatusLabel(s).replace(' thành công', '').replace(' hàng', '')}</span>
          </li>
        );
      })}
    </ol>
  );
}

function OrderCard({ order, onCancelled }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const status = String(order.status || '').toUpperCase();

  const handleCancel = async () => {
    if (!window.confirm(`Hủy đơn #${order.id.slice(0, 8).toUpperCase()}? Sản phẩm sẽ được trả lại kho và không khôi phục được đơn này.`)) return;
    setBusy(true);
    const result = await cancelMyOrder(order.id);
    setBusy(false);
    if (result.success) onCancelled();
    else setMessage(result.error);
  };

  return (
    <article className="bg-white rounded-sm p-5 sm:p-6" style={{ border: `1px solid ${SAND}` }}>
      <header className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-lg" style={{ color: INK }}>Đơn #{order.id.slice(0, 8).toUpperCase()}</h2>
          <p className="text-xs mt-0.5" style={{ color: '#6E838A' }}>Đặt lúc {formatDate(order.createdAt)}</p>
        </div>
        <span
          className="text-[11px] font-semibold uppercase tracking-widest px-3 py-1 rounded-full"
          style={{ color: getStatusColor(status), backgroundColor: `${getStatusColor(status)}1A`, border: `1px solid ${getStatusColor(status)}55` }}
        >
          {getStatusLabel(status)}
        </span>
      </header>

      {status !== 'CANCELLED' && <div className="mb-5"><Progress status={status} /></div>}

      <ul className="divide-y" style={{ borderColor: SAND }}>
        {order.items.map((item) => (
          <li key={item.id} className="py-3 flex items-center gap-3">
            {item.productImg ? (
              <img src={item.productImg} alt="" className="w-14 h-14 object-cover rounded-sm" style={{ border: `1px solid ${SAND}` }} />
            ) : (
              <div className="w-14 h-14 rounded-sm" style={{ backgroundColor: SAND }} />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm truncate" style={{ color: INK }}>{item.productName}</p>
              <p className="text-xs" style={{ color: '#6E838A' }}>
                {[item.size && `Size ${item.size}`, item.color && `Màu ${item.color}`].filter(Boolean).join(' · ')}
                {(item.size || item.color) && ' · '}
                {fmt(item.price)} × {item.quantity}
              </p>
            </div>
            <span className="text-sm font-semibold whitespace-nowrap" style={{ color: INK }}>{fmt(item.price * item.quantity)}</span>
          </li>
        ))}
      </ul>

      <footer className="mt-4 pt-4 flex flex-wrap items-end justify-between gap-4" style={{ borderTop: `1px solid ${SAND}` }}>
        <div className="text-xs leading-relaxed" style={{ color: '#5B6B70' }}>
          <p>Giao tới: <span style={{ color: INK }}>{order.receiverName}</span> · {order.phone}</p>
          <p>{order.address}</p>
          {order.note && <p>Ghi chú: {order.note}</p>}
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-widest" style={{ color: '#6E838A' }}>Tổng cộng</p>
          <p className="font-display text-2xl" style={{ color: RUST }}>{fmt(order.totalAmount)}</p>
        </div>
      </footer>

      {status === 'PENDING' && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
          {message && <p className="text-sm mr-auto" style={{ color: '#B42318' }} role="alert">{message}</p>}
          <button
            onClick={handleCancel}
            disabled={busy}
            className="text-xs font-semibold uppercase tracking-widest px-5 py-2.5 rounded-sm disabled:opacity-50"
            style={{ border: '1px solid #B42318', color: '#B42318' }}
          >
            {busy ? 'Đang hủy...' : 'Hủy đơn'}
          </button>
        </div>
      )}
      {status === 'SHIPPING' && (
        <p className="mt-4 text-xs text-right" style={{ color: '#6E838A' }}>Đơn đang được giao nên không tự hủy được. Cần hỗ trợ, bạn nhắn shop ở khung chat góc màn hình.</p>
      )}
    </article>
  );
}

// Trang "Đơn hàng của tôi": lịch sử đơn + trạng thái + hủy đơn đang chờ xử lý
export default function MyOrders({ onBack, onLogin, onStockChanged }) {
  const { orders, loading, error, reload } = useMyOrders();
  const [filter, setFilter] = useState('ALL');
  const visible = filter === 'ALL' ? orders : orders.filter((o) => String(o.status).toUpperCase() === filter);

  return (
    <section className="font-body max-w-3xl mx-auto px-2 sm:px-6 py-6">
      <button onClick={onBack} className="text-xs uppercase tracking-widest mb-6" style={{ color: NAVY }}>← Tiếp tục mua sắm</button>
      <h1 className="font-display text-3xl mb-1" style={{ color: INK }}>Đơn hàng của tôi</h1>
      <p className="text-sm mb-6" style={{ color: '#6E838A' }}>Theo dõi trạng thái và hủy đơn khi đơn còn đang chờ xử lý.</p>

      {orders.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {['ALL', 'PENDING', 'SHIPPING', 'DELIVERED', 'CANCELLED'].map((s) => {
            const count = s === 'ALL' ? orders.length : orders.filter((o) => String(o.status).toUpperCase() === s).length;
            const active = filter === s;
            return (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className="text-xs px-3 py-1.5 rounded-full"
                style={{ border: `1px solid ${active ? NAVY : '#C9D3D6'}`, backgroundColor: active ? NAVY : 'transparent', color: active ? '#fff' : INK }}
              >
                {s === 'ALL' ? 'Tất cả' : getStatusLabel(s)} ({count})
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <p className="py-16 text-center" style={{ color: '#6E838A' }}>Đang tải đơn hàng...</p>
      ) : error ? (
        <div className="py-16 text-center">
          <p className="mb-4" style={{ color: '#B42318' }}>{error}</p>
          {onLogin && <button onClick={onLogin} className="text-xs font-semibold uppercase tracking-widest px-6 py-3 text-white rounded-sm" style={{ backgroundColor: NAVY }}>Đăng nhập</button>}
        </div>
      ) : orders.length === 0 ? (
        <div className="py-16 text-center">
          <p className="mb-4" style={{ color: '#6E838A' }}>Bạn chưa có đơn hàng nào.</p>
          <button onClick={onBack} className="text-xs font-semibold uppercase tracking-widest px-6 py-3 text-white rounded-sm" style={{ backgroundColor: NAVY }}>Mua sắm ngay</button>
        </div>
      ) : (
        <div className="space-y-5">
          {visible.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              onCancelled={() => {
                reload();
                onStockChanged?.(); // hàng vừa trả về kho -> cập nhật tồn kho trên shop
              }}
            />
          ))}
          {visible.length === 0 && <p className="py-10 text-center" style={{ color: '#6E838A' }}>Không có đơn nào ở trạng thái này.</p>}
        </div>
      )}
    </section>
  );
}

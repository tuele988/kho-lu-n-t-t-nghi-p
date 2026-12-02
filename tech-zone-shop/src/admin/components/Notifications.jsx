import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, ShoppingCart, XCircle, X, AlertTriangle, Volume2, VolumeX } from 'lucide-react';
import { formatVND } from '../constants';

const timeAgo = (iso) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
};

const STATUS_TEXT = {
  connected: 'Đang nhận thông báo realtime',
  connecting: 'Đang kết nối...',
  reconnecting: 'Mất kết nối, đang thử lại...',
  disconnected: 'Không kết nối được máy chủ thông báo',
};

// Icon theo loại thông báo: đơn mới (xanh) / khách hủy đơn (đỏ)
function TypeIcon({ n, size = 'w-8 h-8', icon = 'w-4 h-4' }) {
  const cancelled = n.type === 'cancelled';
  const Icon = cancelled ? XCircle : ShoppingCart;
  return (
    <span className={`${size} shrink-0 rounded-full flex items-center justify-center ${cancelled ? 'bg-rose-100 text-rose-600' : 'bg-indigo-100 text-indigo-600'}`}>
      <Icon className={icon} />
    </span>
  );
}

function OrderLine({ n }) {
  if (n.type === 'cancelled') {
    return (
      <>
        <div className="text-sm text-slate-900">
          <span className="font-semibold">Khách hủy đơn #{n.code}</span> · {formatVND(n.totalAmount)}
        </div>
        <div className="text-xs text-slate-500 truncate">{n.receiverName} · hàng đã được trả về kho</div>
      </>
    );
  }
  return (
    <>
      <div className="text-sm text-slate-900">
        <span className="font-semibold">Đơn mới #{n.code}</span> · {formatVND(n.totalAmount)}
      </div>
      <div className="text-xs text-slate-500 truncate">
        {n.receiverName} · {n.itemCount} sản phẩm ({n.firstItemName}{n.itemCount > 1 ? ', ...' : ''})
      </div>
      {n.lowStock?.length > 0 && (
        <div className="mt-1 flex items-start gap-1 text-xs text-amber-700">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden />
          <span>
            {n.lowStock.map((s) => (s.stock <= 0 ? `${s.name} vừa hết hàng` : `${s.name} còn ${s.stock}`)).join('; ')}
          </span>
        </div>
      )}
    </>
  );
}

// Chuông trên thanh header: số chưa đọc + danh sách thông báo gần đây
export function NotificationBell({ items, status, muted, onToggleMute, onOpen, onMarkAllRead, onShowList }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const unread = items.filter((n) => !n.read).length;

  // Bấm ra ngoài thì đóng
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const live = status === 'connected';
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => {
          if (!open) onShowList?.(); // mở danh sách thì ẩn các thẻ nổi (cùng nội dung, tránh che nhau)
          setOpen(!open);
        }}
        aria-label={unread ? `${unread} thông báo chưa đọc` : 'Thông báo'}
        title={STATUS_TEXT[status]}
        className="relative w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100"
      >
        {live ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5 text-slate-400" />}
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[min(360px,calc(100vw-24px))] bg-white rounded-xl shadow-xl ring-1 ring-slate-200 z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
            <span className="font-semibold text-slate-900">Thông báo</span>
            <span className={`ml-1 inline-flex items-center gap-1 text-[11px] ${live ? 'text-emerald-600' : 'text-slate-400'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              {live ? 'Realtime' : 'Ngoại tuyến'}
            </span>
            <button onClick={onToggleMute} title={muted ? 'Bật âm báo' : 'Tắt âm báo'} aria-label={muted ? 'Bật âm báo' : 'Tắt âm báo'} className="ml-auto p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {unread > 0 && (
              <button onClick={onMarkAllRead} className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">Đã đọc hết</button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">
              Chưa có thông báo nào.
              <br />
              Đơn hàng mới sẽ hiện ở đây ngay khi khách đặt.
            </p>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
              {items.map((n) => (
                <li key={n.key}>
                  <button
                    onClick={() => { setOpen(false); onOpen(n); }}
                    className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-slate-50 ${n.read ? '' : 'bg-indigo-50/50'}`}
                  >
                    <TypeIcon n={n} />
                    <span className="min-w-0 flex-1">
                      <OrderLine n={n} />
                      <span className="block text-[11px] text-slate-400 mt-0.5">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="w-2 h-2 mt-1.5 shrink-0 rounded-full bg-indigo-500" aria-label="Chưa đọc" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// Thẻ nổi góc trên phải khi vừa có đơn mới, tự ẩn sau 8 giây (rê chuột vào thì giữ lại)
export function NewOrderToasts({ toasts, onOpen, onDismiss }) {
  return (
    <div className="fixed top-16 right-3 z-[70] flex flex-col gap-2 w-[min(340px,calc(100vw-24px))]" aria-live="polite">
      {toasts.map((n) => (
        <Toast key={n.key} n={n} onOpen={onOpen} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function Toast({ n, onOpen, onDismiss }) {
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (hover) return;
    const t = setTimeout(() => onDismiss(n.key), 8000);
    return () => clearTimeout(t);
  }, [hover, n.key, onDismiss]);

  return (
    <div
      role="status"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={`bg-white rounded-xl shadow-xl ring-1 ring-slate-200 p-3 flex gap-3 border-l-4 ${n.type === 'cancelled' ? 'border-l-rose-500' : 'border-l-indigo-500'}`}
    >
      {n.firstItemImg ? (
        <img src={n.firstItemImg} alt="" className="w-11 h-11 shrink-0 rounded-lg object-cover border border-slate-200 bg-slate-100" />
      ) : (
        <TypeIcon n={n} size="w-11 h-11" icon="w-5 h-5" />
      )}
      <div className="min-w-0 flex-1">
        <OrderLine n={n} />
        <button onClick={() => onOpen(n)} className="mt-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700">
          Xem đơn →
        </button>
      </div>
      <button onClick={() => onDismiss(n.key)} aria-label="Đóng" className="self-start p-1 rounded text-slate-400 hover:bg-slate-100">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

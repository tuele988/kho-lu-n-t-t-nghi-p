import React, { useEffect } from 'react';
import { X, Package } from 'lucide-react';
import OrderStatusBadge from '../components/OrderStatusBadge';
import { formatVND } from '../constants';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Chờ xử lý (Pending)' },
  { value: 'SHIPPING', label: 'Đang giao hàng (Shipping)' },
  { value: 'DELIVERED', label: 'Đã giao hàng thành công (Delivered)' },
  { value: 'CANCELLED', label: 'Hủy đơn hàng (Cancelled)' },
];

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '—';

function InfoRow({ label, children }) {
  return (
    <div className="flex gap-3 py-2">
      <dt className="w-28 shrink-0 text-slate-400">{label}</dt>
      <dd className="flex-1 min-w-0 font-semibold text-slate-800 break-words">{children}</dd>
    </div>
  );
}

// Một dòng sản phẩm trong đơn
function ItemRow({ item }) {
  const options = [item.size && `Size ${item.size}`, item.color && `Màu ${item.color}`].filter(Boolean);

  return (
    <li className="flex items-center gap-3 py-3">
      {item.productImg ? (
        <img
          src={item.productImg}
          alt={item.productName}
          className="w-14 h-14 shrink-0 rounded-lg object-cover border border-slate-200 bg-slate-100"
        />
      ) : (
        <div className="w-14 h-14 shrink-0 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-300">
          <Package className="w-5 h-5" />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="font-semibold text-slate-900 truncate" title={item.productName}>{item.productName}</p>
        {options.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {options.map((o) => (
              <span key={o} className="px-2 py-0.5 text-xs font-semibold bg-indigo-50 text-indigo-600 rounded-md">
                {o}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 mt-1">Không chọn size / màu</p>
        )}
        <p className="text-xs text-slate-400 mt-1">
          {formatVND(item.price)} x {item.quantity}
        </p>
      </div>

      <span className="shrink-0 font-bold text-slate-900">{formatVND(item.price * item.quantity)}</span>
    </li>
  );
}

export default function OrderModal({ order, status, setStatus, saving = false, onSubmit, onClose }) {
  // Nhấn Esc để đóng
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const changed = (order.status || '').toString().toUpperCase() !== status;
  const items = order.items || [];
  const totalQty = items.reduce((s, i) => s + (i.quantity || 0), 0);

  return (
    <div
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-bold text-slate-900">
              Đơn hàng #{order.id.toString().slice(0, 8).toUpperCase()}
            </h3>
            <OrderStatusBadge statusId={order.status} />
          </div>
          <button onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col min-h-0 flex-1 text-sm">
          <div className="p-6 space-y-5 overflow-y-auto">
            {/* Thông tin đơn hàng (chỉ xem) */}
            <dl className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-2 divide-y divide-slate-100">
              <InfoRow label="Người nhận">{order.receiverName || order.userName || '—'}</InfoRow>
              {order.userName && order.userName !== order.receiverName && (
                <InfoRow label="Tài khoản đặt">{order.userName}</InfoRow>
              )}
              <InfoRow label="Số điện thoại">{order.phone || '—'}</InfoRow>
              <InfoRow label="Địa chỉ">{order.address || '—'}</InfoRow>
              {order.note && <InfoRow label="Ghi chú">{order.note}</InfoRow>}
              <InfoRow label="Ngày đặt">{formatDate(order.createdAt)}</InfoRow>
              <InfoRow label="Tổng tiền">
                <span className="text-indigo-600">{formatVND(order.totalAmount ?? order.totalPrice)}</span>
              </InfoRow>
            </dl>

            {/* Danh sách sản phẩm */}
            <div>
              <h4 className="text-xs font-bold text-slate-500 mb-1">
                Sản phẩm trong đơn ({items.length} loại, {totalQty} sản phẩm)
              </h4>
              {items.length === 0 ? (
                <p className="text-slate-400 italic py-3">Đơn hàng này không có chi tiết sản phẩm.</p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl px-4">
                  {items.map((item) => <ItemRow key={item.id} item={item} />)}
                </ul>
              )}
            </div>

            {/* Cập nhật trạng thái */}
            <div>
              <label htmlFor="order-status" className="block text-xs font-bold text-slate-500 mb-2">
                Trạng thái xử lý đơn hàng
              </label>
              <select
                id="order-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={saving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium text-slate-700 disabled:opacity-60"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 font-semibold text-slate-500 hover:bg-slate-100 rounded-xl disabled:opacity-60"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || !changed}
              className="px-4 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md disabled:bg-slate-300 disabled:shadow-none disabled:cursor-not-allowed"
            >
              {saving ? 'Đang lưu...' : 'Cập nhật'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
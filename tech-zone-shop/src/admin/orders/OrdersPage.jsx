import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Trash2, Search, CheckCircle2, AlertCircle } from 'lucide-react';
import { useOrders } from '../../data/order';
import OrderModal from './OrderModal';
import OrderStatusBadge from '../components/OrderStatusBadge';
import { formatVND } from '../constants';

const STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'PENDING', label: 'Chờ xử lý' },
  { id: 'SHIPPING', label: 'Đang giao' },
  { id: 'DELIVERED', label: 'Đã giao' },
  { id: 'CANCELLED', label: 'Đã hủy' },
];

const shortId = (id) => id.toString().slice(0, 8).toUpperCase();

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '—';

const normalize = (s) => (s || '').toString().toUpperCase();

// "Size M · Màu Đen"
const optionText = (item) =>
  [item.size && `Size ${item.size}`, item.color && `Màu ${item.color}`].filter(Boolean).join(' · ');

// Tóm tắt sản phẩm trong đơn (hiện tối đa 2 dòng, còn lại gộp "+N")
function ItemsSummary({ items = [] }) {
  if (items.length === 0) return <span className="text-slate-400">—</span>;

  const shown = items.slice(0, 2);
  const rest = items.length - shown.length;

  return (
    <div className="space-y-1.5 min-w-[220px]">
      {shown.map((item) => (
        <div key={item.id} className="flex items-center gap-2">
          {item.productImg ? (
            <img
              src={item.productImg}
              alt=""
              className="w-8 h-8 shrink-0 rounded-md object-cover border border-slate-200 bg-slate-100"
            />
          ) : (
            <div className="w-8 h-8 shrink-0 rounded-md bg-slate-100 border border-slate-200" />
          )}
          <div className="min-w-0">
            <p className="text-slate-800 font-semibold truncate max-w-[200px]" title={item.productName}>
              {item.productName} <span className="text-slate-400 font-medium">x{item.quantity}</span>
            </p>
            {optionText(item) && <p className="text-xs text-slate-400">{optionText(item)}</p>}
          </div>
        </div>
      ))}
      {rest > 0 && <p className="text-xs font-semibold text-indigo-600">+{rest} sản phẩm khác</p>}
    </div>
  );
}

export default function OrdersPage() {
  const { orders, loading, error, updateOrder, deleteOrder } = useOrders();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentOrder, setCurrentOrder] = useState(null);
  const [status, setStatus] = useState('PENDING');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', text }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const openEditModal = (order) => {
    setCurrentOrder(order);
    setStatus(normalize(order.status) || 'PENDING');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSaving(true);
    const result = await updateOrder(currentOrder.id, { ...currentOrder, status });
    setSaving(false);
    if (result.success) {
      setIsModalOpen(false);
      setToast({ type: 'success', text: 'Cập nhật trạng thái đơn hàng thành công' });
    } else {
      setToast({ type: 'error', text: 'Cập nhật thất bại: ' + result.error });
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa vĩnh viễn đơn hàng này?')) return;
    const result = await deleteOrder(id);
    setToast(
      result.success
        ? { type: 'success', text: 'Xóa đơn hàng thành công' }
        : { type: 'error', text: 'Xóa thất bại: ' + result.error }
    );
  };

  const counts = useMemo(() => {
    const c = { ALL: orders.length };
    orders.forEach((o) => {
      const k = normalize(o.status);
      c[k] = (c[k] || 0) + 1;
    });
    return c;
  }, [orders]);

  // Tìm theo mã đơn, tên khách, SĐT, địa chỉ, tên sản phẩm, size, màu
  const visibleOrders = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== 'ALL' && normalize(o.status) !== filter) return false;
      if (!q) return true;

      const itemText = (o.items || []).flatMap((i) => [i.productName, i.size, i.color]);
      return [shortId(o.id), o.userName, o.phone, o.address, ...itemText]
        .some((v) => (v || '').toString().toLowerCase().includes(q));
    });
  }, [orders, filter, keyword]);

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Tiêu đề + tìm kiếm */}
        <div className="px-6 py-5 border-b border-slate-100 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Danh sách đơn hàng</h2>
            <p className="text-sm text-slate-400 mt-0.5">Sắp xếp theo đơn mới nhất</p>
          </div>
          <div className="relative w-full md:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm mã đơn, khách hàng, SĐT, địa chỉ, sản phẩm..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Lọc theo trạng thái */}
        <div className="px-6 py-3 border-b border-slate-100 flex gap-2 overflow-x-auto">
          {STATUS_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm font-semibold border transition-all ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 text-xs ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                  {counts[tab.id] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-500">Đang tải danh sách đơn hàng...</div>
        ) : error ? (
          <div className="text-center py-12 text-rose-500">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm font-medium">
              <thead>
                <tr className="bg-slate-50/70 text-slate-400 text-xs font-bold border-b border-slate-100">
                  <th className="px-6 py-3.5">Mã đơn</th>
                  <th className="px-6 py-3.5">Khách hàng</th>
                  <th className="px-6 py-3.5">Sản phẩm</th>
                  <th className="px-6 py-3.5">Địa chỉ giao hàng</th>
                  <th className="px-6 py-3.5">Ngày đặt</th>
                  <th className="px-6 py-3.5 text-right">Tổng tiền</th>
                  <th className="px-6 py-3.5">Trạng thái</th>
                  <th className="px-6 py-3.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleOrders.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center py-12 text-slate-400">
                      {orders.length === 0
                        ? 'Chưa có đơn hàng nào.'
                        : 'Không có đơn hàng phù hợp với bộ lọc.'}
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((order) => {
                    const name = order.userName || 'Khách ẩn danh';
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/60 align-top">
                        <td className="px-6 py-4 font-bold text-slate-900">#{shortId(order.id)}</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 shrink-0 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center text-sm font-bold">
                              {name.trim().charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className={`font-semibold truncate ${order.userName ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                                {name}
                              </div>
                              <div className="text-xs text-slate-400">{order.phone || 'Không có SĐT'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <ItemsSummary items={order.items} />
                        </td>
                        <td className="px-6 py-4 text-slate-500 max-w-xs truncate" title={order.address}>
                          {order.address || '—'}
                        </td>
                        <td className="px-6 py-4 text-slate-500 whitespace-nowrap">{formatDate(order.createdAt)}</td>
                        <td className="px-6 py-4 text-right text-indigo-600 font-bold whitespace-nowrap">
                          {formatVND(order.totalAmount ?? order.totalPrice)}
                        </td>
                        <td className="px-6 py-4"><OrderStatusBadge statusId={order.status} /></td>
                        <td className="px-6 py-4">
                          <div className="flex justify-center gap-1.5">
                            <button
                              onClick={() => openEditModal(order)}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-600 rounded-lg transition-all border border-slate-200 flex items-center gap-1"
                            >
                              <Edit2 className="w-3 h-3" /> Chi tiết
                            </button>
                            <button
                              onClick={() => handleDelete(order.id)}
                              aria-label="Xóa đơn hàng"
                              className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 border border-transparent hover:border-rose-100 transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && orders.length > 0 && (
          <div className="px-6 py-3 border-t border-slate-100 text-xs text-slate-400">
            Hiển thị {visibleOrders.length} / {orders.length} đơn hàng
          </div>
        )}
      </div>

      {isModalOpen && currentOrder && (
        <OrderModal
          order={currentOrder}
          status={status}
          setStatus={setStatus}
          saving={saving}
          onSubmit={handleUpdate}
          onClose={closeModal}
        />
      )}

      {/* Thông báo */}
      {toast && (
        <div
          role="status"
          className={`fixed top-6 right-6 z-[60] flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}
    </>
  );
}
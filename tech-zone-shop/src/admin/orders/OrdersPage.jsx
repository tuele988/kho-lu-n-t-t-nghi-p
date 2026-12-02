import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Trash2 } from 'lucide-react';
import { useOrders } from '../../data/order';
import OrderModal from './OrderModal';
import { formatVND, ORDER_STATUS } from '../constants';
import { SearchBox, FilterChips, Pager, RowButton, Toast, TableMessage, cardCls, thCls, tdCls } from '../components/ui';

const PAGE_SIZE = 15;

const STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'PENDING', label: 'Chờ xử lý' },
  { id: 'SHIPPING', label: 'Đang giao' },
  { id: 'DELIVERED', label: 'Đã giao' },
  { id: 'CANCELLED', label: 'Đã hủy' },
];

// Màu ô chọn trạng thái ngay trên dòng (lấy từ ORDER_STATUS cho đồng bộ với badge)
const statusCls = (id) => ORDER_STATUS.find((s) => s.id === id)?.bgClass || 'bg-slate-50 text-slate-600 border-slate-200';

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

// Tóm tắt sản phẩm trong đơn: ảnh nhỏ xếp chồng + tên sản phẩm đầu tiên + "+N"
function ItemsSummary({ items = [] }) {
  if (items.length === 0) return <span className="text-slate-400">—</span>;

  const first = items[0];
  const quantity = items.reduce((sum, i) => sum + (i.quantity || 0), 0);

  return (
    <div className="flex items-center gap-2.5 min-w-[220px]">
      <div className="flex -space-x-3 shrink-0">
        {items.slice(0, 3).map((item) =>
          item.productImg ? (
            <img key={item.id} src={item.productImg} alt="" className="w-9 h-9 rounded-lg object-cover border-2 border-white bg-slate-100" />
          ) : (
            <div key={item.id} className="w-9 h-9 rounded-lg bg-slate-100 border-2 border-white" />
          )
        )}
      </div>
      <div className="min-w-0">
        <p className="text-slate-800 font-medium truncate max-w-[240px]" title={items.map((i) => `${i.productName} x${i.quantity}`).join('\n')}>
          {first.productName} <span className="text-slate-400">x{first.quantity}</span>
        </p>
        <p className="text-xs text-slate-400 truncate">
          {items.length > 1 ? `+${items.length - 1} sản phẩm khác · ${quantity} món` : optionText(first) || `${quantity} món`}
        </p>
      </div>
    </div>
  );
}

export default function OrdersPage({ refreshSignal = 0, newOrderIds, openOrderId, onOrderOpened }) {
  const { orders, loading, error, updateOrder, deleteOrder, refetch } = useOrders();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentOrder, setCurrentOrder] = useState(null);
  const [status, setStatus] = useState('PENDING');
  const [saving, setSaving] = useState(false);
  const [rowSaving, setRowSaving] = useState(null); // id đơn đang đổi trạng thái trên dòng
  const [filter, setFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', text }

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
    const result = await updateOrder(currentOrder.id, { ...currentOrder, status, expectedStatus: currentOrder.status });
    setSaving(false);
    if (result.success) {
      setIsModalOpen(false);
      setToast({ type: 'success', text: 'Cập nhật trạng thái đơn hàng thành công' });
    } else {
      setToast({ type: 'error', text: 'Cập nhật thất bại: ' + result.error });
    }
  };

  // Đổi trạng thái ngay trên bảng, không cần mở cửa sổ chi tiết
  const handleQuickStatus = async (order, newStatus) => {
    if (newStatus === normalize(order.status)) return;
    setRowSaving(order.id);
    const result = await updateOrder(order.id, { ...order, status: newStatus, expectedStatus: order.status });
    setRowSaving(null);
    const label = ORDER_STATUS.find((s) => s.id === newStatus)?.name || newStatus;
    setToast(
      result.success
        ? { type: 'success', text: `Đơn #${shortId(order.id)}: ${label}` }
        : { type: 'error', text: 'Cập nhật thất bại: ' + result.error }
    );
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
      return [shortId(o.id), o.receiverName, o.userName, o.phone, o.address, o.note, ...itemText]
        .some((v) => (v || '').toString().toLowerCase().includes(q));
    });
  }, [orders, filter, keyword]);

  useEffect(() => { setPage(1); }, [filter, keyword]);

  // Có đơn mới (thông báo realtime) -> tải lại danh sách
  useEffect(() => {
    if (refreshSignal > 0) refetch({ silent: true });
  }, [refreshSignal, refetch]);

  // Bấm vào thông báo -> mở chi tiết đúng đơn đó khi danh sách đã có
  useEffect(() => {
    if (!openOrderId) return;
    const target = orders.find((o) => o.id === openOrderId);
    if (target) {
      openEditModal(target);
      onOrderOpened?.();
    }
    // openEditModal chỉ set state, không cần nằm trong deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOrderId, orders]);
  const totalPages = Math.max(1, Math.ceil(visibleOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = visibleOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <>
      <div className={cardCls}>
        {/* Thanh công cụ: tìm kiếm + lọc theo trạng thái */}
        <div className="p-3 md:px-4 border-b border-slate-100 space-y-3">
          <SearchBox
            value={keyword}
            onChange={setKeyword}
            placeholder="Tìm mã đơn, khách hàng, SĐT, địa chỉ, sản phẩm..."
            className="w-full md:max-w-md"
          />
          <FilterChips
            items={STATUS_TABS.map((t) => ({ ...t, count: counts[t.id] || 0 }))}
            value={filter}
            onChange={setFilter}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className={thCls}>Đơn hàng</th>
                <th className={`${thCls} hidden sm:table-cell`}>Khách hàng</th>
                <th className={`${thCls} hidden lg:table-cell`}>Sản phẩm</th>
                <th className={`${thCls} text-right hidden sm:table-cell`}>Tổng tiền</th>
                <th className={thCls}>Trạng thái</th>
                <th className={`${thCls} text-right w-px`}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableMessage colSpan={6}>Đang tải danh sách đơn hàng...</TableMessage>
              ) : error ? (
                <TableMessage colSpan={6} tone="error">{error}</TableMessage>
              ) : pageItems.length === 0 ? (
                <TableMessage colSpan={6}>
                  {orders.length === 0 ? 'Chưa có đơn hàng nào.' : 'Không có đơn hàng phù hợp với bộ lọc.'}
                </TableMessage>
              ) : (
                pageItems.map((order) => {
                  const current = normalize(order.status);
                  return (
                    <tr key={order.id} className={newOrderIds?.has(order.id) ? 'bg-indigo-50/60 hover:bg-indigo-50' : 'hover:bg-slate-50/70'}>
                      <td className={`${tdCls} sm:whitespace-nowrap`}>
                        <button onClick={() => openEditModal(order)} className="font-semibold text-slate-900 hover:text-indigo-600">
                          #{shortId(order.id)}
                        </button>
                        {newOrderIds?.has(order.id) && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold align-middle">MỚI</span>
                        )}
                        <div className="text-xs text-slate-400">{formatDate(order.createdAt)}</div>
                        {/* Màn hình hẹp: gộp khách + tổng tiền vào cột này */}
                        <div className="sm:hidden text-xs text-slate-600 mt-0.5">
                          {order.receiverName || order.userName || 'Khách ẩn danh'} · <span className="font-semibold">{formatVND(order.totalAmount ?? order.totalPrice)}</span>
                        </div>
                      </td>
                      <td className={`${tdCls} hidden sm:table-cell`}>
                        <div className="font-medium truncate max-w-[180px] text-slate-900" title={order.address}>
                          {order.receiverName || order.userName || 'Khách ẩn danh'}
                        </div>
                        <div className="text-xs text-slate-400">{order.phone || 'Không có SĐT'}</div>
                      </td>
                      <td className={`${tdCls} hidden lg:table-cell`}>
                        <ItemsSummary items={order.items} />
                      </td>
                      <td className={`${tdCls} text-right font-semibold text-slate-900 whitespace-nowrap hidden sm:table-cell`}>
                        {formatVND(order.totalAmount ?? order.totalPrice)}
                      </td>
                      <td className={tdCls}>
                        <select
                          value={current}
                          disabled={rowSaving === order.id}
                          onChange={(e) => handleQuickStatus(order, e.target.value)}
                          aria-label={`Trạng thái đơn #${shortId(order.id)}`}
                          className={`h-8 max-w-[124px] sm:max-w-[170px] pl-2.5 pr-7 text-xs font-semibold rounded-full border outline-none cursor-pointer disabled:opacity-50 ${statusCls(current)}`}
                        >
                          {!STATUS_TABS.some((t) => t.id === current) && <option value={current}>{order.status}</option>}
                          {STATUS_TABS.filter((t) => t.id !== 'ALL').map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                        </select>
                      </td>
                      <td className={`${tdCls} text-right`}>
                        <div className="flex justify-end gap-0.5">
                          <RowButton icon={Eye} label="Chi tiết" onClick={() => openEditModal(order)} className="max-sm:hidden" />
                          <RowButton icon={Trash2} label="Xóa" danger onClick={() => handleDelete(order.id)} />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && !error && visibleOrders.length > 0 && (
          <Pager page={currentPage} pageSize={PAGE_SIZE} total={visibleOrders.length} unit="đơn hàng" onChange={setPage} />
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

      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

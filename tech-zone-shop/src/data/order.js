import { useState, useEffect, useCallback } from 'react';
import { adminSession, userSession } from './session';
import { API_BASE } from '../config';

const API_URL = `${API_BASE}/api/orders`;

// Khách đặt hàng bằng token khách; trang quản lý đơn (admin) dùng token admin
const userHeaders = () => ({ 'Content-Type': 'application/json', ...userSession.authHeader() });
const adminHeaders = () => ({ 'Content-Type': 'application/json', ...adminSession.authHeader() });

const parseError = async (res, fallback) => {
  try {
    const body = await res.json();
    return body?.message || fallback;
  } catch {
    return fallback;
  }
};

// Chuẩn hoá payload đúng với CreateOrderDto
export const buildOrderPayload = ({ userId, totalAmount, receiverName, address, phone, note, items = [] }) => ({
  userId,
  totalAmount,
  receiverName: receiverName || null,
  address,
  phone,
  note: note || null,
  items: items.map(i => ({
    productId: i.productId ?? i.id,
    quantity: i.quantity ?? i.qty,
    price: i.price,
    size: i.size ?? null,
    color: i.color ?? null,
  })),
});

// MỚI: gọi thẳng API tạo đơn, không tải cả danh sách đơn hàng
export const placeOrder = async (orderData) => {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: userHeaders(),
      body: JSON.stringify(buildOrderPayload(orderData)),
    });
    if (res.status === 401) throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại!');
    // 409: không đủ hàng (có thể do người khác vừa mua mất). Trả kèm danh sách { productId, name, available }
    if (res.status === 409) {
      const body = await res.json().catch(() => ({}));
      return { success: false, outOfStock: true, error: body.message || 'Không đủ hàng', items: body.items || [] };
    }
    if (!res.ok) throw new Error(await parseError(res, 'Không thể đặt hàng'));
    return { success: true, data: await res.json() };
  } catch (err) {
    console.error(err);
    return { success: false, error: err.message };
  }
};

// ===== Khách hàng: đơn hàng của tôi =====

// Danh sách đơn của khách đang đăng nhập (mới nhất trước); reload() để tải lại sau khi hủy đơn
export const useMyOrders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    if (!userSession.token()) {
      setOrders([]);
      setLoading(false);
      setError('Vui lòng đăng nhập để xem đơn hàng của bạn.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/my`, { headers: userHeaders() });
      if (res.status === 401) throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      if (!res.ok) throw new Error(await parseError(res, 'Không tải được danh sách đơn hàng'));
      setOrders(await res.json());
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);
  return { orders, loading, error, reload };
};

// Khách tự hủy đơn đang "Chờ xử lý" (server trả hàng về kho). Trả về { success, error? }
export const cancelMyOrder = async (id) => {
  try {
    const res = await fetch(`${API_URL}/${id}/cancel`, { method: 'POST', headers: userHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Không hủy được đơn hàng'));
    return { success: true, data: await res.json() };
  } catch (err) {
    return { success: false, error: err.message };
  }
};

export const useOrders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // silent: tải lại ngầm (khi có đơn mới), bảng giữ nguyên dữ liệu cũ thay vì hiện "Đang tải..."
  const fetchOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch(API_URL, { headers: adminHeaders() });
      if (res.status === 401 || res.status === 403) throw new Error('Phiên quản trị đã hết hạn, vui lòng đăng nhập lại');
      if (!res.ok) throw new Error(await parseError(res, 'Không thể tải dữ liệu đơn hàng'));
      setOrders(await res.json());
    } catch (err) {
      console.error(err);
      setError(err.message || 'Không thể tải dữ liệu');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const createOrder = async (orderData) => {
    const result = await placeOrder(orderData);
    if (result.success) setOrders(prev => [result.data, ...prev]);
    return result;
  };

  const updateOrder = async (id, updatedData) => {
    try {
      // Tổng tiền không gửi: server luôn giữ đúng tổng của các dòng trong đơn.
      // expectedStatus = trạng thái admin đang thấy; khách vừa tự hủy đơn thì server trả 409 thay vì ghi đè
      const { address, phone, status, expectedStatus } = updatedData;
      const res = await fetch(`${API_URL}/${id}`, {
        method: 'PUT',
        headers: adminHeaders(),
        body: JSON.stringify({ address, phone, status, expectedStatus }),
      });
      if (res.status === 409) {
        fetchOrders({ silent: true }); // tải lại để admin thấy trạng thái mới
        throw new Error(await parseError(res, 'Đơn vừa được cập nhật ở nơi khác'));
      }
      if (!res.ok) throw new Error(await parseError(res, 'Không thể cập nhật đơn hàng'));
      const updatedOrder = await res.json();
      setOrders(prev => prev.map(o => (o.id === id ? updatedOrder : o)));
      return { success: true, data: updatedOrder };
    } catch (err) {
      console.error(err);
      return { success: false, error: err.message };
    }
  };

  const deleteOrder = async (id) => {
    try {
      const res = await fetch(`${API_URL}/${id}`, { method: 'DELETE', headers: adminHeaders() });
      if (!res.ok) throw new Error(await parseError(res, 'Không thể xóa đơn hàng'));
      setOrders(prev => prev.filter(o => o.id !== id));
      return { success: true };
    } catch (err) {
      console.error(err);
      return { success: false, error: err.message };
    }
  };

  return { orders, loading, error, createOrder, updateOrder, deleteOrder, refetch: fetchOrders };
};

export const useOrderDetail = (orderId) => {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!orderId) {
      setOrder(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`${API_URL}/${orderId}`, { headers: adminHeaders() })
      .then(async res => {
        if (!res.ok) throw new Error(await parseError(res, 'Không tìm thấy chi tiết đơn hàng'));
        return res.json();
      })
      .then(data => { if (!cancelled) setOrder(data); })
      .catch(err => {
        console.error(err);
        if (!cancelled) setError(err.message);
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [orderId]);

  return { order, loading, error };
};

// Cùng chuẩn với backend (WebApi.Models.OrderStatus) và trang admin (admin/constants.js)
export const ORDER_STATUS = [
  { id: 'PENDING', name: 'Chờ xử lý', color: '#ffa500' },
  { id: 'SHIPPING', name: 'Đang giao hàng', color: '#17a2b8' },
  { id: 'DELIVERED', name: 'Đã giao thành công', color: '#28a745' },
  { id: 'CANCELLED', name: 'Đã hủy', color: '#dc3545' },
];

const findStatus = (statusId) =>
  ORDER_STATUS.find(s => s.id === String(statusId ?? '').toUpperCase());

export const getStatusLabel = (statusId) => findStatus(statusId)?.name || 'Không xác định';
export const getStatusColor = (statusId) => findStatus(statusId)?.color || '#6c757d';
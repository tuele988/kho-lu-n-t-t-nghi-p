import { useState, useEffect, useCallback } from 'react';

const API_URL = 'https://localhost:44361/api/orders';

const parseError = async (res, fallback) => {
  try {
    const body = await res.json();
    return body?.message || fallback;
  } catch {
    return fallback;
  }
};

// Chuẩn hoá payload đúng với CreateOrderDto
export const buildOrderPayload = ({ userId, totalAmount, address, phone, note, items = [] }) => ({
  userId,
  totalAmount,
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildOrderPayload(orderData)),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể đặt hàng'));
    return { success: true, data: await res.json() };
  } catch (err) {
    console.error(err);
    return { success: false, error: err.message };
  }
};

export const useOrders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(API_URL);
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
      const { address, phone, status, totalAmount } = updatedData;
      const res = await fetch(`${API_URL}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address, phone, status, totalAmount }),
      });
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
      const res = await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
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

    fetch(`${API_URL}/${orderId}`)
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

export const ORDER_STATUS = [
  { id: 'pending', name: 'Chờ duyệt', color: '#ffa500' },
  { id: 'processing', name: 'Đang xử lý', color: '#007bff' },
  { id: 'shipped', name: 'Đang giao', color: '#17a2b8' },
  { id: 'delivered', name: 'Đã giao thành công', color: '#28a745' },
  { id: 'cancelled', name: 'Đã hủy', color: '#dc3545' },
];

const findStatus = (statusId) =>
  ORDER_STATUS.find(s => s.id === String(statusId ?? '').toLowerCase());

export const getStatusLabel = (statusId) => findStatus(statusId)?.name || 'Không xác định';
export const getStatusColor = (statusId) => findStatus(statusId)?.color || '#6c757d';
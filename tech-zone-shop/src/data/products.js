// src/data/products.js
import { useState, useEffect, useMemo, useCallback } from 'react';
import { adminSession, userSession } from './session';
import { API_BASE } from '../config';

const API = API_BASE;

// Khách (bình luận) dùng token khách; thêm / sửa sản phẩm dùng token admin
const authHeaders = (session = userSession) => ({
  'Content-Type': 'application/json',
  ...session.authHeader(),
});

// Đọc body an toàn (PUT/POST có thể trả rỗng, ví dụ 204 NoContent)
const readBody = async (res) => {
  const text = await res.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
};

// API có thể trả idProduct hoặc id
const getId = (p) => p.idProduct ?? p.id;

// 1. Hook lấy toàn bộ sản phẩm + thêm/sửa
export const useProducts = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // reload(): tải lại để có tồn kho mới nhất (sau khi đặt hàng, hoặc khi server báo hết hàng)
  const reload = useCallback(() =>
    fetch(`${API}/api/products`)
      .then((res) => {
        if (!res.ok) throw new Error('Không thể tải dữ liệu sản phẩm');
        return res.json();
      })
      .then((data) => {
        setProducts(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setError(err.message || 'Không thể tải dữ liệu');
        setLoading(false);
      }), []);

  useEffect(() => { reload(); }, [reload]);

  const updateProduct = async (id, updatedData) => {
    try {
      // API sửa sản phẩm nằm ở /api/admin/products (trước đây gọi nhầm /api/products -> 404)
      const res = await fetch(`${API}/api/admin/products/${id}`, {
        method: 'PUT',
        headers: authHeaders(adminSession),
        body: JSON.stringify(updatedData),
      });
      if (!res.ok) throw new Error(`Cập nhật thất bại (${res.status}): ${await res.text()}`);

      const updated = (await readBody(res)) ?? updatedData;
      setProducts((prev) => prev.map((p) => (getId(p) === id ? { ...p, ...updated } : p)));
      return { success: true, data: updated };
    } catch (err) {
      console.error(err);
      return { success: false, error: err.message };
    }
  };

  const createProduct = async (newData) => {
    try {
      const res = await fetch(`${API}/api/admin/products`, {
        method: 'POST',
        headers: authHeaders(adminSession),
        body: JSON.stringify(newData),
      });
      if (!res.ok) throw new Error(`Thêm mới thất bại (${res.status}): ${await res.text()}`);

      const created = (await readBody(res)) ?? newData;
      setProducts((prev) => [...prev, created]);
      return { success: true, data: created };
    } catch (err) {
      console.error(err);
      return { success: false, error: err.message };
    }
  };

  return { products, loading, error, updateProduct, createProduct, reload };
};

// 2. Hook lấy sản phẩm bán chạy
export const useBestSellers = () => {
  const [bestsellers, setBestsellers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/api/products/bestsellers`)
      .then((res) => {
        if (!res.ok) throw new Error('Không thể tải sản phẩm bán chạy');
        return res.json();
      })
      .then((data) => {
        setBestsellers(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  return { bestsellers, loading };
};

// 3. Hook bình luận (dùng riêng ở đâu cần)
export const useComments = (productId) => {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Đổi sản phẩm: xoá bình luận cũ ngay và bỏ kết quả của request trước (tránh hiện bình luận của sản phẩm khác)
  useEffect(() => {
    let cancelled = false;
    setComments([]);
    if (!productId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    fetch(`${API}/api/products/${productId}/comments`)
      .then((res) => {
        if (!res.ok) throw new Error('Không thể tải bình luận');
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setComments(data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const createComment = async (commentData) => {
    if (!productId) return { success: false, error: 'Không tìm thấy ID sản phẩm' };

    try {
      if (!userSession.token()) {
        return { success: false, error: 'Bạn cần đăng nhập để thực hiện chức năng này' };
      }

      const res = await fetch(`${API}/api/comments`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(commentData),
      });

      if (!res.ok) throw new Error('Không thể gửi bình luận');
      const newComment = await res.json();
      // Mới nhất lên đầu (giống thứ tự API trả); khách đánh giá lại thì thay đánh giá cũ của mình
      setComments((prev) => [newComment, ...prev.filter((c) => c.id !== newComment.id)]);
      return { success: true, data: newComment };
    } catch (err) {
      console.error(err);
      return { success: false, error: err.message };
    }
  };

  return { comments, setComments, loading, createComment };
};

// 4. Hook tổng hợp
export const useStoreData = () => {
  const { products, loading: productsLoading, error, updateProduct, createProduct, reload: reloadProducts } = useProducts();
  const { bestsellers } = useBestSellers();

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedId, setSelectedId] = useState(null);

  // Sản phẩm đang xem chi tiết
  const currentProduct = useMemo(() => {
    return products.find((p) => getId(p) === selectedId) || null;
  }, [products, selectedId]);

  // Lọc sản phẩm theo danh mục
  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'All') return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  // Tên danh mục để hiển thị tiêu đề
  const currentCategoryLabel = useMemo(() => {
    return CATEGORIES.find((c) => c.id === selectedCategory)?.name || '';
  }, [selectedCategory]);

  return {
    products,
    bestsellers,
    loading: productsLoading,
    error,
    updateProduct,
    createProduct,
    reloadProducts,

    selectedCategory,
    setSelectedCategory,
    filteredProducts,
    currentCategoryLabel,

    selectedId,
    setSelectedId,
    currentProduct,
  };
};

// Phải khớp mã danh mục bên admin (admin/constants.js PRODUCT_CATEGORIES) và dữ liệu seed,
// nếu không sản phẩm thuộc danh mục thiếu tab sẽ chỉ hiện ở "Tất cả"
export const CATEGORIES = [
  { id: 'All', name: 'Tất cả' },
  { id: 'AoThun', name: 'Áo Thun & Polo' },
  { id: 'AoSoMi', name: 'Áo Sơ Mi' },
  { id: 'AoKhoac', name: 'Áo Khoác & Hoodie' },
  { id: 'QuanJean', name: 'Quần Jean' },
  { id: 'QuanShort', name: 'Quần Short' },
  { id: 'QuanTay', name: 'Quần Tây & Jogger' },
];

// Bỏ dấu tiếng Việt + chữ thường để tìm kiếm: "Áo Khoác" ~ "ao khoac"
export const normalizeText = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

export const fmt = (n) => (n ? n.toLocaleString('vi-VN') + ' đ' : '0 đ');
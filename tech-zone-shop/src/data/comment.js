import { useCallback, useEffect, useState } from 'react';
import { adminSession } from './session';

const API_URL = 'https://localhost:44361/api'; // đổi cho đúng port backend

// Trang quản lý bình luận (admin) -> dùng token admin
const authHeaders = () => adminSession.authHeader();

const request = async (url, options = {}) => {
  const res = await fetch(url, { ...options, headers: { ...authHeaders(), ...options.headers } });
  if (res.status === 401) throw new Error('Chưa đăng nhập hoặc phiên đã hết hạn (401)');
  if (res.status === 403) throw new Error('Bạn không có quyền Admin (403)');
  if (!res.ok) throw new Error(`Lỗi máy chủ (${res.status})`);
  return res.status === 204 ? null : res.json();
};

// Danh sách bình luận, lọc + phân trang phía server
export function useComments({ page, pageSize, rating, search }) {
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams({ page, pageSize });
    if (rating) params.set('rating', rating);
    if (search) params.set('search', search);

    request(`${API_URL}/comments?${params}`)
      .then((json) => {
        if (cancelled) return;
        setData(json);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError('Không tải được danh sách bình luận: ' + err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, pageSize, rating, search, reloadKey]);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  const deleteComment = async (id) => {
    try {
      await request(`${API_URL}/comments/${id}`, { method: 'DELETE' });
      refetch();
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  // API trả kèm stats (tổng, điểm TB, số lượng theo sao) trong cùng response danh sách
  return { comments: data.items, total: data.total, stats: data.stats ?? null, loading, error, refetch, deleteComment };
}

// Thống kê: tổng số, điểm trung bình, số lượng theo sao
export function useCommentStats() {
  const [stats, setStats] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    request(`${API_URL}/comments/stats`)
      .then((json) => !cancelled && setStats(json))
      .catch(() => !cancelled && setStats(null));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);
  return { stats, refetch };
}
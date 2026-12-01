import { useCallback, useEffect, useState } from 'react';
import { adminSession } from './session';

const API_URL = 'https://localhost:44361/api/admin/stats/overview'; // đổi cho đúng port backend

// Số liệu trang Tổng quan của admin. days: 7 | 30 | 90.
// Khi đổi kỳ, data cũ vẫn giữ (loading = true) để trang không nháy trắng
export function useOverview(days, onUnauthorized) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${API_URL}?days=${days}`, { headers: adminSession.authHeader() })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          onUnauthorized?.();
          throw new Error('Phiên quản trị đã hết hạn');
        }
        if (!res.ok) throw new Error(`Lỗi máy chủ (${res.status})`);
        return res.json();
      })
      .then((json) => {
        if (cancelled) return;
        setData(json);
        setError(null);
      })
      .catch((err) => !cancelled && setError('Không tải được số liệu: ' + err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // onUnauthorized là callback của trang cha, không cần tải lại khi nó đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  return { data, loading, error, reload };
}

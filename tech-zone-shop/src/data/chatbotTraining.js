import { useCallback, useEffect, useState } from 'react';
import { adminSession } from './session';
import { API_BASE } from '../config';

const API = `${API_BASE}/api/chatbot`;
const headers = () => ({ 'Content-Type': 'application/json', ...adminSession.authHeader() });

const request = async (url, options = {}) => {
  const res = await fetch(url, { ...options, headers: headers() });
  if (res.status === 401 || res.status === 403) {
    const err = new Error('Phiên quản trị đã hết hạn');
    err.status = res.status;
    throw err;
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || `Lỗi máy chủ (${res.status})`);
  return body;
};

// Danh sách câu khách hỏi để gán nhãn. status: 'review' (cần xem) | 'labeled' | 'all'
export function useTrainingMessages({ status, search, page, pageSize = 20 }, onUnauthorized) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ status, page, pageSize });
    if (search) params.set('search', search);
    request(`${API}/training/messages?${params}`)
      .then((json) => { if (!cancelled) { setData(json); setError(null); } })
      .catch((err) => {
        if (cancelled) return;
        if (err.status) onUnauthorized?.();
        setError(err.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
    // onUnauthorized là callback của trang cha, không cần tải lại khi nó đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, search, page, pageSize, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  return { data, loading, error, reload, setData };
}

// Gán nhãn đúng cho một câu (intent = null để bỏ nhãn)
export const labelMessage = (id, intent) =>
  request(`${API}/training/messages/${id}/label`, { method: 'PUT', body: JSON.stringify({ intent }) });

// Train lại mô hình (intents.tsv + câu đã gán nhãn). Trả về { before, after, feedbackSamples }
export const retrainModel = () => request(`${API}/train`, { method: 'POST' });

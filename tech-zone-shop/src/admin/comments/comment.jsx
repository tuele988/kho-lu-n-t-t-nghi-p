import React, { useEffect, useState } from 'react';
import {
  Trash2, Search, Star, MessageSquare, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle,
} from 'lucide-react';
import { useComments } from '../../data/comment';

const PAGE_SIZE = 10;

const RATING_TABS = [
  { id: 0, label: 'Tất cả' },
  { id: 5, label: '5 sao' },
  { id: 4, label: '4 sao' },
  { id: 3, label: '3 sao' },
  { id: 2, label: '2 sao' },
  { id: 1, label: '1 sao' },
];

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '—';

function Stars({ value, size = 'w-4 h-4' }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${value} sao`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`}
        />
      ))}
    </div>
  );
}

export default function CommentsPage() {
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', text }
  const [expandedId, setExpandedId] = useState(null);

  const { comments, total, stats, loading, error, deleteComment } = useComments({
    page, pageSize: PAGE_SIZE, rating, search,
  });

  // Chờ người dùng ngừng gõ 400ms mới gọi API
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Xóa hết bình luận ở trang cuối thì lùi về trang trước
  useEffect(() => {
    if (!loading && comments.length === 0 && page > 1) setPage((p) => p - 1);
  }, [loading, comments.length, page]);

  const changeRating = (id) => {
    setRating(id);
    setPage(1);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa vĩnh viễn bình luận này?')) return;
    const result = await deleteComment(id);
    if (result.success) {
      setToast({ type: 'success', text: 'Xóa bình luận thành công' });
    } else {
      setToast({ type: 'error', text: 'Xóa thất bại: ' + result.error });
    }
  };

  const maxCount = stats ? Math.max(...stats.byRating.map((r) => r.count), 1) : 1;

  return (
    <>
      {/* Thống kê */}
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{stats ? stats.total : '—'}</div>
            <div className="text-sm text-slate-400">Tổng số bình luận</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-end gap-3">
            <div className="text-3xl font-bold text-slate-900">{stats ? stats.average.toFixed(1) : '—'}</div>
            <div className="pb-1">
              <Stars value={stats ? Math.round(stats.average) : 0} />
              <div className="text-sm text-slate-400 mt-0.5">Điểm đánh giá trung bình</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-1.5">
          {(stats ? stats.byRating : []).map((r) => (
            <div key={r.rating} className="flex items-center gap-2 text-xs text-slate-500">
              <span className="w-8">{r.rating} sao</span>
              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 rounded-full"
                  style={{ width: `${(r.count / maxCount) * 100}%` }}
                />
              </div>
              <span className="w-8 text-right font-semibold text-slate-700">{r.count}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Tiêu đề + tìm kiếm */}
        <div className="px-6 py-5 border-b border-slate-100 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Quản lý bình luận</h2>
            <p className="text-sm text-slate-400 mt-0.5">Sắp xếp theo bình luận mới nhất</p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm nội dung, tên khách, sản phẩm..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Lọc theo số sao */}
        <div className="px-6 py-3 border-b border-slate-100 flex gap-2 overflow-x-auto">
          {RATING_TABS.map((tab) => {
            const active = rating === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => changeRating(tab.id)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm font-semibold border transition-all ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-500">Đang tải bình luận...</div>
        ) : error ? (
          <div className="text-center py-12 text-rose-500">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm font-medium">
              <thead>
                <tr className="bg-slate-50/70 text-slate-400 text-xs font-bold border-b border-slate-100">
                  <th className="px-6 py-3.5">Khách hàng</th>
                  <th className="px-6 py-3.5">Sản phẩm</th>
                  <th className="px-6 py-3.5">Đánh giá</th>
                  <th className="px-6 py-3.5">Nội dung</th>
                  <th className="px-6 py-3.5">Ngày đăng</th>
                  <th className="px-6 py-3.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comments.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-12 text-slate-400">
                      {search || rating ? 'Không có bình luận phù hợp với bộ lọc.' : 'Chưa có bình luận nào.'}
                    </td>
                  </tr>
                ) : (
                  comments.map((c) => {
                    const name = c.userName || 'Khách ẩn danh';
                    const expanded = expandedId === c.id;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/60 align-top">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 shrink-0 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center text-sm font-bold">
                              {name.trim().charAt(0).toUpperCase()}
                            </div>
                            <div className={`font-semibold ${c.userName ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                              {name}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-slate-700 max-w-[200px]">
                          <div className="truncate" title={c.productName}>
                            {c.productName || <span className="text-slate-400 italic">Sản phẩm đã xóa</span>}
                          </div>
                        </td>
                        <td className="px-6 py-4"><Stars value={c.rating} /></td>
                        <td className="px-6 py-4 text-slate-600 max-w-sm">
                          <div className={expanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-2 break-words'}>
                            {c.content || '—'}
                          </div>
                          {c.content && c.content.length > 90 && (
                            <button
                              onClick={() => setExpandedId(expanded ? null : c.id)}
                              className="mt-1 text-xs font-semibold text-indigo-600 hover:underline"
                            >
                              {expanded ? 'Thu gọn' : 'Xem thêm'}
                            </button>
                          )}
                        </td>
                        <td className="px-6 py-4 text-slate-500 whitespace-nowrap">{formatDate(c.createdAt)}</td>
                        <td className="px-6 py-4">
                          <div className="flex justify-center">
                            <button
                              onClick={() => handleDelete(c.id)}
                              aria-label="Xóa bình luận"
                              className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 border border-slate-200 hover:border-rose-100 transition-all flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Xóa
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

        {/* Phân trang */}
        {!loading && !error && total > 0 && (
          <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-sm">
            <span className="text-xs text-slate-400">
              Trang {page} / {totalPages} ({total} bình luận)
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold flex items-center gap-1 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" /> Trước
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold flex items-center gap-1 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Sau <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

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
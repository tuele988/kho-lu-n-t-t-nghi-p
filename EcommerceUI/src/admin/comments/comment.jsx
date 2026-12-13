import React, { useEffect, useState } from 'react';
import { Trash2, Star } from 'lucide-react';
import { useComments } from '../../data/comment';
import { SearchBox, FilterChips, Pager, RowButton, Toast, TableMessage, cardCls, thCls, tdCls } from '../components/ui';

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

// Thẻ thống kê: điểm trung bình + tổng số + phân bố theo sao (bấm vào thanh để lọc)
function StatsCard({ stats, onPick }) {
  const byRating = stats?.byRating ?? [5, 4, 3, 2, 1].map((rating) => ({ rating, count: 0 }));
  const maxCount = Math.max(...byRating.map((r) => r.count), 1);
  return (
    <div className={`${cardCls} p-4 flex flex-col sm:flex-row gap-4 sm:gap-8 sm:items-center`}>
      <div className="flex items-center gap-4 shrink-0">
        <div className="text-4xl font-bold text-slate-900 leading-none">{stats ? stats.average.toFixed(1) : '—'}</div>
        <div>
          <Stars value={stats ? Math.round(stats.average) : 0} />
          <div className="text-xs text-slate-500 mt-1">
            {stats ? `${stats.total} lượt đánh giá` : 'Đang tải...'}
          </div>
        </div>
      </div>
      <div className="flex-1 grid gap-1 max-w-xl">
        {byRating.map((r) => (
          <button key={r.rating} onClick={() => onPick(r.rating)} className="flex items-center gap-2 text-xs text-slate-500 group">
            <span className="w-9 text-left group-hover:text-indigo-600">{r.rating} sao</span>
            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-amber-400 rounded-full" style={{ width: `${(r.count / maxCount) * 100}%` }} />
            </div>
            <span className="w-7 text-right font-semibold text-slate-700">{r.count}</span>
          </button>
        ))}
      </div>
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

  return (
    <>
      <StatsCard stats={stats} onPick={changeRating} />

      <div className={cardCls}>
        {/* Thanh công cụ: tìm kiếm + lọc theo số sao */}
        <div className="p-3 md:px-4 border-b border-slate-100 space-y-3">
          <SearchBox
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Tìm nội dung, tên khách, sản phẩm..."
            className="w-full md:max-w-md"
          />
          <FilterChips
            items={RATING_TABS.map((t) => ({
              ...t,
              count: t.id === 0 ? stats?.total : stats?.byRating.find((r) => r.rating === t.id)?.count,
            }))}
            value={rating}
            onChange={changeRating}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className={`${thCls} hidden sm:table-cell`}>Khách hàng</th>
                <th className={`${thCls} hidden md:table-cell`}>Sản phẩm</th>
                <th className={thCls}>Đánh giá</th>
                <th className={`${thCls} text-right w-px`}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableMessage colSpan={4}>Đang tải bình luận...</TableMessage>
              ) : error ? (
                <TableMessage colSpan={4} tone="error">{error}</TableMessage>
              ) : comments.length === 0 ? (
                <TableMessage colSpan={4}>
                  {search || rating ? 'Không có bình luận phù hợp với bộ lọc.' : 'Chưa có bình luận nào.'}
                </TableMessage>
              ) : (
                comments.map((c) => {
                  const expanded = expandedId === c.id;
                  const productName = c.productName || <span className="text-slate-400 italic">Sản phẩm đã xóa</span>;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 align-top">
                      <td className={`${tdCls} whitespace-nowrap hidden sm:table-cell`}>
                        <div className={`font-medium ${c.userName ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                          {c.userName || 'Khách ẩn danh'}
                        </div>
                        <div className="text-xs text-slate-400">{formatDate(c.createdAt)}</div>
                      </td>
                      <td className={`${tdCls} hidden md:table-cell text-slate-700`}>
                        <div className="truncate max-w-[240px]" title={c.productName}>{productName}</div>
                      </td>
                      <td className={`${tdCls} sm:min-w-[260px]`}>
                        {/* Màn hình hẹp: tên khách + ngày nằm ngay trên số sao */}
                        <div className="sm:hidden mb-1 text-xs">
                          <span className="font-semibold text-slate-800">{c.userName || 'Khách ẩn danh'}</span>
                          <span className="text-slate-400"> · {formatDate(c.createdAt)}</span>
                        </div>
                        <Stars value={c.rating} size="w-3.5 h-3.5" />
                        <div className="md:hidden text-xs text-slate-400 mt-0.5">{productName}</div>
                        <div className={`mt-1 text-slate-600 break-words ${expanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
                          {c.content || '—'}
                        </div>
                        {c.content && c.content.length > 120 && (
                          <button
                            onClick={() => setExpandedId(expanded ? null : c.id)}
                            className="mt-0.5 text-xs font-semibold text-indigo-600 hover:underline"
                          >
                            {expanded ? 'Thu gọn' : 'Xem thêm'}
                          </button>
                        )}
                      </td>
                      <td className={`${tdCls} text-right`}>
                        <RowButton icon={Trash2} label="Xóa" danger onClick={() => handleDelete(c.id)} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && !error && total > 0 && (
          <Pager page={page} pageSize={PAGE_SIZE} total={total} unit="bình luận" onChange={setPage} />
        )}
      </div>

      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

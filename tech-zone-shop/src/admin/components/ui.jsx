import React, { useEffect, useRef } from 'react';
import { Search, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react';

// Các mảnh giao diện dùng chung cho 3 trang quản trị (sản phẩm, đơn hàng, đánh giá)

export function SearchBox({ value, onChange, placeholder, className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
      />
    </div>
  );
}

// Nhóm nút lọc dạng "chip": [{ id, label, count? }]
export function FilterChips({ items, value, onChange }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5">
      {items.map((it) => {
        const active = value === it.id;
        return (
          <button
            key={it.id}
            onClick={() => onChange(it.id)}
            className={`shrink-0 h-8 px-3 rounded-full text-[13px] font-medium border transition-colors ${
              active
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            {it.label}
            {it.count !== undefined && (
              <span className={`ml-1.5 text-xs ${active ? 'text-indigo-100' : 'text-slate-400'}`}>{it.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// Chân bảng: "1–15 / 30 sản phẩm" + nút trang trước/sau
export function Pager({ page, pageSize, total, unit, onChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn = 'h-8 w-8 rounded-lg border border-slate-200 text-slate-600 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
      <span>{from}–{to} / {total} {unit}</span>
      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Trang trước" className={btn}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-semibold text-slate-700">{page} / {totalPages}</span>
          <button onClick={() => onChange(page + 1)} disabled={page >= totalPages} aria-label="Trang sau" className={btn}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

// Thông báo góc trên phải, tự ẩn sau 3 giây. toast = { type: 'success' | 'error', text } | null
export function Toast({ toast, onDone }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => doneRef.current(), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  return (
    <div
      role="status"
      className={`fixed top-16 right-4 z-[60] flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium text-white ${
        toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
      }`}
    >
      {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
      {toast.text}
    </div>
  );
}

// Nút thao tác nhỏ trong bảng (icon + chữ ẩn trên màn hình hẹp)
export function RowButton({ icon: Icon, label, onClick, danger = false, className = '' }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`h-8 px-2 inline-flex items-center gap-1 whitespace-nowrap rounded-lg text-xs font-medium transition-colors ${className} ${
        danger ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50' : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50'
      }`}
    >
      <Icon className="w-4 h-4" />
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}

export const LOW_STOCK = 5; // cùng ngưỡng "sắp hết" với API thống kê

// Nhãn tồn kho: hết hàng (đỏ) / sắp hết (vàng) / số lượng
export function StockBadge({ stock }) {
  const n = stock ?? 0;
  if (n <= 0) return <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200 whitespace-nowrap">Hết hàng</span>;
  if (n <= LOW_STOCK) return <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">Còn {n}</span>;
  return <span className="text-slate-700">{n.toLocaleString('vi-VN')}</span>;
}

export const cardCls = 'bg-white rounded-xl border border-slate-200 shadow-sm';
export const thCls = 'px-3 sm:px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap';
export const tdCls = 'px-3 sm:px-4 py-2.5';

// Trạng thái tải / lỗi / rỗng, dùng trong <tbody>
export function TableMessage({ colSpan, children, tone = 'muted' }) {
  return (
    <tr>
      <td colSpan={colSpan} className={`text-center py-12 text-sm ${tone === 'error' ? 'text-rose-500' : 'text-slate-400'}`}>
        {children}
      </td>
    </tr>
  );
}

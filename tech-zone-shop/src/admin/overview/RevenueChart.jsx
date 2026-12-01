import React, { useEffect, useRef, useState } from 'react';
import { formatVND } from '../constants';

// Biểu đồ cột doanh thu theo ngày (một chuỗi số liệu -> một màu, không cần chú thích).
// Cột tối đa 24px, bo 4px ở đầu cột, vuông ở đáy; lưới mảnh; rê chuột / tab vào cột để xem số liệu.
const BAR = '#6366f1';       // indigo-500 (đã kiểm tra tương phản với nền trắng)
const BAR_HOVER = '#818cf8'; // indigo-400
const GRID = '#e2e8f0';      // slate-200
const AXIS_TEXT = '#64748b'; // slate-500
const PAD = { top: 12, right: 8, bottom: 26, left: 52 };
const HEIGHT = 260;

// 1.500.000 -> "1,5tr"; 250.000 -> "250k"
const formatCompact = (v) => {
  if (v >= 1e9) return `${+(v / 1e9).toFixed(1)}tỷ`.replace('.', ',');
  if (v >= 1e6) return `${+(v / 1e6).toFixed(1)}tr`.replace('.', ',');
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(v);
};

// Bước chia trục "đẹp" (1, 2, 2.5, 5 x 10^n) sao cho 4 bước phủ được giá trị lớn nhất
const TICK_COUNT = 4;
const niceStep = (maxValue) => {
  const raw = Math.max(maxValue, 1) / TICK_COUNT;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].find((m) => m * p >= raw) * p;
};

const dayLabel = (iso) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};

export default function RevenueChart({ points }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState(null); // index cột đang rê chuột

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const step = niceStep(Math.max(...points.map((p) => p.revenue), 0) || 1_000_000);
  const max = step * TICK_COUNT;
  const ticks = Array.from({ length: TICK_COUNT + 1 }, (_, i) => i * step);
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / points.length;
  const barW = Math.max(2, Math.min(24, slot * 0.6));
  const y = (v) => PAD.top + plotH - (v / max) * plotH;
  // Nhãn trục X thưa để không chồng chữ (khoảng 6-8 nhãn)
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(plotW / 70))));

  // Cột bo tròn 4px ở đầu, vuông ở đáy
  const barPath = (x, top, w) => {
    const h = PAD.top + plotH - top;
    const r = Math.min(4, w / 2, h);
    const bottom = PAD.top + plotH;
    return `M${x},${bottom} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${bottom} Z`;
  };

  const hovered = active != null ? points[active] : null;
  // Tooltip nằm trên đỉnh cột; cột cao quá thì đặt sang cạnh cột để không che số liệu
  const TIP_H = 52;
  let tipStyle = null;
  if (hovered) {
    const center = PAD.left + slot * active + slot / 2;
    const top = y(hovered.revenue);
    if (top - TIP_H - 6 >= 0) {
      tipStyle = { left: Math.min(Math.max(center, 70), width - 70), top: top - TIP_H - 6, transform: 'translateX(-50%)' };
    } else {
      const right = center + barW / 2 + 8;
      tipStyle = right + 150 < width
        ? { left: right, top: Math.max(0, top) }
        : { left: center - barW / 2 - 8, top: Math.max(0, top), transform: 'translateX(-100%)' };
    }
  }

  return (
    <div ref={wrapRef} className="relative" onMouseLeave={() => setActive(null)}>
      <svg width={width} height={HEIGHT} role="img" aria-label="Biểu đồ doanh thu theo ngày" className="block">
        {/* Lưới + nhãn trục Y */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
            <text x={PAD.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill={AXIS_TEXT} style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatCompact(t)}
            </text>
          </g>
        ))}

        {points.map((p, i) => {
          const x = PAD.left + slot * i + (slot - barW) / 2;
          return (
            <g key={p.date}>
              {p.revenue > 0 && <path d={barPath(x, y(p.revenue), barW)} fill={active === i ? BAR_HOVER : BAR} />}
              {i % labelEvery === 0 && (
                <text x={PAD.left + slot * i + slot / 2} y={HEIGHT - 8} textAnchor="middle" fontSize="11" fill={AXIS_TEXT}>
                  {dayLabel(p.date)}
                </text>
              )}
              {/* Vùng bắt chuột = cả cột dọc (to hơn thanh), cũng nhận focus bằng bàn phím */}
              <rect
                x={PAD.left + slot * i}
                y={PAD.top}
                width={slot}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                aria-label={`${dayLabel(p.date)}: ${formatVND(p.revenue)}, ${p.orders} đơn`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                style={{ outline: 'none' }}
              />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-slate-200 whitespace-nowrap"
          style={tipStyle}
        >
          <div className="text-sm font-semibold text-slate-900">{formatVND(hovered.revenue)}</div>
          <div className="text-slate-500">
            {dayLabel(hovered.date)} · {hovered.orders} đơn
          </div>
        </div>
      )}

      {/* Bảng số liệu cho trình đọc màn hình (biểu đồ không phải cách duy nhất để đọc số) */}
      <table className="sr-only">
        <caption>Doanh thu theo ngày</caption>
        <thead><tr><th>Ngày</th><th>Doanh thu</th><th>Số đơn</th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}><td>{dayLabel(p.date)}</td><td>{formatVND(p.revenue)}</td><td>{p.orders}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

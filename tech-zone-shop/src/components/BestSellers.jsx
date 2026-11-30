import React from 'react';
import { useBestSellers, fmt } from '../data/products';
import { INK, RUST, NAVY, IVORY } from '../theme';

export default function BestSellers({ onSelect }) {
  const { bestsellers, loading } = useBestSellers();

  if (loading) {
    return (
      <section className="font-body max-w-7xl mx-auto px-6 py-20">
        <div className="text-center">Đang tải sản phẩm bán chạy...</div>
      </section>
    );
  }
  return (
    <section id="bestsellers" className="font-body max-w-7xl mx-auto px-6 py-20">
      <div className="flex items-end justify-between mb-10 border-b pb-6" style={{ borderColor: '#D2DFE0' }}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] mb-2" style={{ color: RUST }}>Được yêu thích nhất</p>
          <h2 className="font-display text-3xl md:text-4xl" style={{ color: INK }}>Bán Chạy Tuần Này</h2>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-10">
        {bestsellers.slice(0, 3).map((p, i) => (
          <button key={p.id || p.idProduct} onClick={() => onSelect(p.id || p.idProduct)} className="text-left group">
            <div className="relative overflow-hidden mb-5">
              <span
                className="font-display absolute -top-3 -left-2 z-10 leading-none select-none"
                style={{ fontSize: '5.5rem', color: IVORY, WebkitTextStroke: `1.5px ${NAVY}`, opacity: 0.85 }}
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="h-80 overflow-hidden rounded-sm bg-stone-100">
                <img 
                  src={p.img} 
                  alt={p.name} 
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-500" 
                />
              </div>
            </div>
            <p className="text-[10px] uppercase tracking-widest mb-2" style={{ color: '#6E838A' }}>
              {p.sold || p.totalSold} đã bán
            </p>
            <h3 className="font-display text-lg mb-1" style={{ color: INK }}>{p.name}</h3>
            <div className="flex items-center gap-3">
              <span className="font-semibold" style={{ color: RUST }}>{fmt(p.price)}</span>
              {p.oldPrice && <span className="text-sm line-through" style={{ color: '#9BAEB2' }}>{fmt(p.oldPrice)}</span>}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
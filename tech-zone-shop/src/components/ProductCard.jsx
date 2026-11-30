import React from 'react';
import { fmt, CATEGORIES } from '../data/products';
import { INK, RUST, NAVY } from '../theme';

export default function ProductCard({ product, onSelect, onAddToCart }) {
  return (
    <div className="group">
      <button onClick={() => onSelect(product.id)} className="block w-full text-left relative overflow-hidden rounded-sm bg-stone-100 mb-4">
        <img src={product.img} alt={product.name} className="w-full h-72 object-cover group-hover:scale-105 transition duration-500" />
        <div className="absolute inset-x-0 bottom-0 p-3 translate-y-full group-hover:translate-y-0 transition duration-300">
          <span
            onClick={(e) => { e.stopPropagation(); onAddToCart(product); }}
            className="block text-center text-white text-xs font-semibold uppercase tracking-widest py-3 rounded-sm cursor-pointer"
            style={{ backgroundColor: NAVY }}
          >
            Thêm Vào Giỏ
          </span>
        </div>
      </button>
      <button onClick={() => onSelect(product.id)} className="text-left w-full">
        <p className="text-[10px] uppercase tracking-widest mb-1" style={{ color: '#8A8477' }}>
          {CATEGORIES.find((c) => c.id === product.category)?.name}
        </p>
        <h3 className="font-display text-base mb-1" style={{ color: INK }}>{product.name}</h3>
        <p className="text-sm font-semibold" style={{ color: RUST }}>{fmt(product.price)}</p>
      </button>
    </div>
  );
}

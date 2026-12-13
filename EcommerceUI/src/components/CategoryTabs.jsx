import React from 'react';
import { CATEGORIES } from '../data/products';
import { INK, RUST, SAND } from '../theme';

export default function CategoryTabs({ selected, onSelect }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-3 border-b pb-5 mb-10" style={{ borderColor: SAND }}>
      {CATEGORIES.map((c) => (
        <button
          key={c.id}
          onClick={() => onSelect(c.id)}
          className="text-sm font-semibold uppercase tracking-widest pb-1 transition"
          style={{
            color: selected === c.id ? INK : `${INK}80`,
            borderBottom: selected === c.id ? `2px solid ${RUST}` : '2px solid transparent',
          }}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}
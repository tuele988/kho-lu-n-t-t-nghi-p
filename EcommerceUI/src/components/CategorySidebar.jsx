import React from 'react';
import { CATEGORIES } from '../data/products';

export default function CategorySidebar({ selected, onSelect }) {
  return (
    <div className="lg:col-span-1">
      <div className="bg-white p-6 rounded-2xl shadow-sm sticky top-24 border border-slate-100">
        <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-900">
          👗 Danh Mục
        </h3>
        <div className="flex flex-col space-y-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              className={`w-full text-left px-4 py-3 rounded-xl font-medium transition ${
                selected === c.id ? 'bg-slate-900 text-white shadow-md' : 'hover:bg-slate-100 text-slate-600'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

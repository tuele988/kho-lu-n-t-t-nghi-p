import React from 'react';
import ProductCard from './ProductCard';

export default function ProductGrid({ products, categoryLabel, onSelect, onAddToCart }) {
  return (
    <div>
      <p className="text-sm mb-6" style={{ color: '#8A8477' }}>{categoryLabel} — {products.length} sản phẩm</p>
      {products.length === 0 && (
        <p className="py-16 text-center text-sm" style={{ color: '#8A8477' }}>Không tìm thấy sản phẩm phù hợp. Thử từ khoá khác, ví dụ "hoodie", "jean", "polo".</p>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} onSelect={onSelect} onAddToCart={onAddToCart} />
        ))}
      </div>
    </div>
  );
}

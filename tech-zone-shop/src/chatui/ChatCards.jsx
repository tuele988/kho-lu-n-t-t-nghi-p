import React, { useState } from 'react';

// Thẻ sản phẩm / thẻ đơn hàng bot gửi kèm tin nhắn (dùng chung cho khung chat khách và admin)

const money = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;

const ORDER_COLORS = {
  PENDING: { bg: '#fef3c7', fg: '#92400e' },
  SHIPPING: { bg: '#dbeafe', fg: '#1e40af' },
  DELIVERED: { bg: '#dcfce7', fg: '#166534' },
  CANCELLED: { bg: '#fee2e2', fg: '#991b1b' },
};

const listStyle = (align) => ({
  display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6,
  maxWidth: '90%', marginLeft: align === 'right' ? 'auto' : 0, textAlign: 'left',
});

const cardStyle = {
  display: 'flex', alignItems: 'center', gap: 10, padding: 8,
  background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12,
};

function ProductCard({ product: p, onView }) {
  // Sản phẩm chưa có ảnh hoặc ảnh lỗi thì hiện biểu tượng thay thế
  const [imgOk, setImgOk] = useState(Boolean(p.img));
  const discount = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;

  return (
    <div style={cardStyle}>
      <div
        style={{
          position: 'relative', width: 56, height: 56, flexShrink: 0, borderRadius: 8, overflow: 'hidden',
          background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24,
        }}
      >
        {imgOk ? (
          <img src={p.img} alt={p.name} onError={() => setImgOk(false)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          '🛍️'
        )}
        {discount > 0 && (
          <span style={{ position: 'absolute', top: 2, left: 2, background: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 700, borderRadius: 4, padding: '0 4px' }}>
            -{discount}%
          </span>
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          title={p.name}
          style={{
            fontSize: 13, fontWeight: 600, color: '#111827', lineHeight: 1.3, overflow: 'hidden',
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', // tên dài xuống tối đa 2 dòng
          }}
        >
          {p.name}
        </div>
        <div style={{ fontSize: 13 }}>
          <span style={{ color: '#dc2626', fontWeight: 700 }}>{money(p.price)}</span>
          {p.oldPrice && (
            <span style={{ color: '#9ca3af', textDecoration: 'line-through', fontSize: 11, marginLeft: 6 }}>{money(p.oldPrice)}</span>
          )}
        </div>
        {p.sizes?.length > 0 && (
          <div style={{ fontSize: 11, color: '#6b7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Size: {p.sizes.join(', ')}
            {p.material && ` · ${p.material}`}
          </div>
        )}
      </div>

      {onView && (
        <button
          onClick={() => onView(p.id)}
          style={{ flexShrink: 0, padding: '6px 10px', borderRadius: 14, border: 'none', background: '#0084ff', color: '#fff', fontSize: 12, cursor: 'pointer' }}
        >
          Xem
        </button>
      )}
    </div>
  );
}

// onView(id): mở trang chi tiết sản phẩm (khung chat khách); không truyền thì không có nút "Xem" (khung chat admin)
export function ProductCards({ products, onView, align = 'left' }) {
  if (!products?.length) return null;
  return (
    <div style={listStyle(align)}>
      {products.map((p) => (
        <ProductCard key={p.id} product={p} onView={onView} />
      ))}
    </div>
  );
}

export function OrderCards({ orders, align = 'left' }) {
  if (!orders?.length) return null;
  return (
    <div style={listStyle(align)}>
      {orders.map((o) => {
        const color = ORDER_COLORS[o.status] ?? { bg: '#f3f4f6', fg: '#374151' };
        return (
          <div key={o.code} style={cardStyle}>
            <div style={{ fontSize: 22, flexShrink: 0 }}>📦</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#111827' }}>Đơn #{o.code}</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>
                {new Date(o.createdAt).toLocaleDateString('vi-VN')} · <span style={{ color: '#dc2626', fontWeight: 600 }}>{money(o.totalAmount)}</span>
              </div>
            </div>
            <span style={{ flexShrink: 0, background: color.bg, color: color.fg, borderRadius: 10, padding: '2px 8px', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
              {o.statusText}
            </span>
          </div>
        );
      })}
    </div>
  );
}

import React from 'react';
import { fmt } from '../data/products';
import { INK, RUST, NAVY, IVORY } from '../theme';

// Khoá duy nhất cho mỗi dòng giỏ hàng: cùng sản phẩm nhưng khác size/màu là dòng khác nhau
const getKey = (item) => item.cartKey ?? `${item.id}-${item.size ?? ''}-${item.color ?? ''}`;

export default function CartPage({ cart, onClear, onUpdateQty, onRemove, total, onCheckout, onBack, maxQtyFor }) {
  const overStock = maxQtyFor ? cart.some((item) => item.qty > maxQtyFor(item)) : false;
  return (
    <div className="font-body min-h-screen py-14 px-6" style={{ backgroundColor: '#FAF8F3' }}>
      <div className="max-w-6xl mx-auto">
        <button onClick={onBack} className="text-xs uppercase tracking-widest mb-8" style={{ color: NAVY }}>
          ← Tiếp tục mua sắm
        </button>

        <div className="flex justify-between items-end mb-10 border-b pb-6" style={{ borderColor: '#E4DFD3' }}>
          <div>
            <h1 className="font-display text-4xl mb-2" style={{ color: INK }}>Giỏ Hàng</h1>
            {cart.length > 0 && (
              <p className="text-sm" style={{ color: '#B3AC9C' }}>
                {cart.reduce((s, i) => s + i.qty, 0)} sản phẩm trong giỏ
              </p>
            )}
          </div>
          {cart.length > 0 && (
            <button onClick={onClear} className="text-xs uppercase tracking-widest" style={{ color: RUST }}>
              Xóa tất cả
            </button>
          )}
        </div>

        {cart.length === 0 ? (
          <div className="text-center py-32">
            <p className="text-lg mb-6" style={{ color: '#B3AC9C' }}>Giỏ hàng của bạn đang trống.</p>
            <button
              onClick={onBack}
              className="text-white text-sm font-semibold uppercase tracking-widest py-3.5 px-8 rounded-sm"
              style={{ backgroundColor: NAVY }}
            >
              Khám phá sản phẩm
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
            {/* DANH SÁCH SẢN PHẨM */}
            <div className="lg:col-span-2 space-y-5">
              {cart.map((item) => {
                const key = getKey(item);
                // Số tối đa dòng này được đặt (tồn kho trừ các dòng khác cùng sản phẩm)
                const max = maxQtyFor ? maxQtyFor(item) : 99;
                return (
                  <div
                    key={key}
                    className="flex items-center gap-5 rounded-sm p-5"
                    style={{ backgroundColor: IVORY, border: '1px solid #E4DFD3' }}
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-24 h-24 object-cover rounded-sm flex-shrink-0"
                        style={{ border: '1px solid #E4DFD3' }}
                      />
                    ) : (
                      <div
                        className="w-24 h-24 rounded-sm flex-shrink-0 flex items-center justify-center font-display text-xl"
                        style={{ backgroundColor: '#F0ECE1', color: '#B3AC9C' }}
                      >
                        {item.name?.[0]}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-base mb-1 truncate" style={{ color: INK }}>{item.name}</p>

                      {(item.size || item.color) && (
                        <p className="text-sm mb-1" style={{ color: '#5B564C' }}>
                          {[item.size && `Size ${item.size}`, item.color && `Màu ${item.color}`].filter(Boolean).join(', ')}
                        </p>
                      )}

                      <p className="text-sm" style={{ color: '#B3AC9C' }}>{fmt(item.price)} / sản phẩm</p>

                      <div className="flex items-center gap-3 mt-4">
                        <button
                          onClick={() => onUpdateQty?.(key, Math.max(1, item.qty - 1))}
                          className="w-8 h-8 flex items-center justify-center rounded-sm text-sm"
                          style={{ border: '1px solid #E4DFD3', color: INK }}
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-sm" style={{ color: INK }}>{item.qty}</span>
                        <button
                          onClick={() => onUpdateQty?.(key, item.qty + 1)}
                          disabled={item.qty >= max}
                          title={item.qty >= max ? 'Đã đạt số lượng còn trong kho' : undefined}
                          className="w-8 h-8 flex items-center justify-center rounded-sm text-sm disabled:opacity-30 disabled:cursor-not-allowed"
                          style={{ border: '1px solid #E4DFD3', color: INK }}
                        >
                          +
                        </button>

                        <button
                          onClick={() => onRemove?.(key)}
                          className="ml-4 text-xs uppercase tracking-widest"
                          style={{ color: RUST }}
                        >
                          Xóa
                        </button>
                      </div>

                      {/* Kho đã giảm sau khi khách bỏ vào giỏ (người khác mua mất) */}
                      {item.qty > max && (
                        <p className="text-xs mt-2" style={{ color: RUST }} role="alert">
                          {item.missing
                            ? 'Sản phẩm đã ngừng bán, vui lòng xóa khỏi giỏ'
                            : max <= 0 ? 'Sản phẩm đã hết hàng, vui lòng xóa khỏi giỏ' : `Chỉ còn ${max} sản phẩm, vui lòng giảm số lượng`}
                        </p>
                      )}
                    </div>

                    <span className="font-semibold text-lg flex-shrink-0" style={{ color: INK }}>
                      {fmt(item.price * item.qty)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* TÓM TẮT ĐƠN HÀNG */}
            <div className="lg:col-span-1">
              <div
                className="rounded-sm p-8 sticky top-24"
                style={{ backgroundColor: IVORY, border: '1px solid #E4DFD3' }}
              >
                <h2 className="font-display text-xl mb-6" style={{ color: INK }}>Tóm Tắt Đơn Hàng</h2>

                <div className="space-y-3 mb-6 text-sm">
                  <div className="flex justify-between">
                    <span style={{ color: '#8A8371' }}>Tạm tính</span>
                    <span style={{ color: INK }}>{fmt(total)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: '#8A8371' }}>Phí vận chuyển</span>
                    <span style={{ color: '#2E7D53' }}>Miễn phí</span>
                  </div>
                </div>

                <div
                  className="border-t pt-6 flex justify-between items-center mb-8"
                  style={{ borderColor: '#E4DFD3' }}
                >
                  <span className="font-semibold text-lg" style={{ color: INK }}>Tổng cộng</span>
                  <span className="font-display text-3xl" style={{ color: RUST }}>{fmt(total)}</span>
                </div>

                <button
                  onClick={onCheckout}
                  disabled={overStock}
                  className="w-full text-white text-sm font-semibold uppercase tracking-widest py-4 rounded-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundColor: NAVY }}
                >
                  Tiến Hành Thanh Toán
                </button>
                {overStock && (
                  <p className="text-xs mt-3 text-center" style={{ color: RUST }}>
                    Có sản phẩm vượt quá số lượng còn trong kho, vui lòng điều chỉnh giỏ hàng.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
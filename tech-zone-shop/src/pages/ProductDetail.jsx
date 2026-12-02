import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useComments, CATEGORIES, fmt } from '../data/products';
import { userSession } from '../data/session';
import { INK, RUST, NAVY } from '../theme';

// Phòng thử đồ ảo dùng Three.js + MediaPipe (nặng) nên chỉ tải khi khách bấm "Thử đồ ảo"
const TryOnModal = lazy(() => import('../tryon/TryOnModal'));

// specs từ API có thể là chuỗi JSON hoặc object
const parseSpecs = (specs) => {
  if (!specs) return {};
  if (typeof specs === 'object') return specs;
  try {
    return JSON.parse(specs);
  } catch {
    return {};
  }
};

// "M,L,XL" -> ["M","L","XL"]; hỗ trợ cả mảng
const toOptions = (value) => {
  if (!value) return [];
  const arr = Array.isArray(value) ? value : String(value).split(',');
  return arr.map((s) => String(s).trim()).filter(Boolean);
};

// Nút chọn (size / màu)
const OptionChip = ({ label, selected, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={selected}
    className="min-w-[48px] px-4 py-2 text-sm font-medium rounded-sm transition"
    style={{
      border: `1px solid ${selected ? NAVY : '#D8D0BF'}`,
      backgroundColor: selected ? NAVY : 'transparent',
      color: selected ? '#FFFFFF' : INK,
    }}
  >
    {label}
  </button>
);

// allProducts: danh sách App vừa tải lại khi mở trang (một nguồn tồn kho chung với giỏ hàng)
export default function ProductDetail({ product, allProducts = [], onBack, onAddToCart, cartQtyOf, onSelect, onNavigate }) {
  const [qty, setQty] = useState(1);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [optionError, setOptionError] = useState('');
  const [addNotice, setAddNotice] = useState('');
  const [newComment, setNewComment] = useState('');
  const [rating, setRating] = useState(5);
  const [tryOnOpen, setTryOnOpen] = useState(false);

  const { comments, loading: commentsLoading, createComment } = useComments(product?.id);

  // Đổi sang sản phẩm khác (từ "Sản phẩm liên quan") thì reset lựa chọn
  useEffect(() => {
    setQty(1);
    setSelectedSize('');
    setSelectedColor('');
    setOptionError('');
    setAddNotice('');
    setTryOnOpen(false);
  }, [product?.id]);

  // Sản phẩm không còn (đã bị xoá) hoặc chưa có trong danh sách (vừa thêm, App đang tải lại): không để trắng trang
  if (!product) {
    return (
      <section className="font-body max-w-7xl mx-auto px-6 py-20 text-center" style={{ color: INK }}>
        <p className="mb-6">Không tìm thấy sản phẩm này. Có thể sản phẩm đã ngừng bán hoặc danh sách đang được cập nhật.</p>
        <button onClick={onBack} className="text-xs font-semibold uppercase tracking-widest px-6 py-3 text-white rounded-sm" style={{ backgroundColor: NAVY }}>
          ← Quay lại danh sách
        </button>
      </section>
    );
  }

  const specs = parseSpecs(product?.specs);
  const sizes = toOptions(specs.size);
  const colors = toOptions(specs.color);

  // Tồn kho: App tải lại danh sách mỗi lần mở trang chi tiết -> cùng một nguồn với giỏ hàng
  const stock = product.stock ?? 0;
  const inCart = cartQtyOf ? cartQtyOf(product.id) : 0;
  const canAdd = Math.max(0, stock - inCart); // còn thêm được bao nhiêu vào giỏ
  const soldOut = stock <= 0;

  const related = allProducts?.filter((p) => p.category === product.category && p.id !== product.id) || [];

  // Kiểm tra đăng nhập chung (giỏ hàng & bình luận)
  const checkAuthAndRedirect = () => {
    // Token hết hạn cũng tính là chưa đăng nhập (userSession tự xoá phiên hết hạn)
    if (!userSession.token()) {
      alert('Vui lòng đăng nhập để thực hiện thao tác này!');
      if (onNavigate) onNavigate('login');
      else window.location.href = '/login';
      return false;
    }
    return true;
  };

  // Thêm vào giỏ: bắt buộc chọn size/màu nếu sản phẩm có
  const handleAddToCartClick = () => {
    if (!checkAuthAndRedirect()) return;

    if (sizes.length > 0 && !selectedSize) {
      setOptionError('Vui lòng chọn size');
      return;
    }
    if (colors.length > 0 && !selectedColor) {
      setOptionError('Vui lòng chọn màu sắc');
      return;
    }
    setOptionError('');

    const result = onAddToCart(product, qty, {
      size: selectedSize || null,
      color: selectedColor || null,
    });
    setAddNotice(result?.message || (result?.added ? `Đã thêm ${result.added} sản phẩm vào giỏ` : ''));
    setQty(1);
  };

  const handleSendComment = async (e) => {
    e.preventDefault();
    if (!checkAuthAndRedirect()) return;
    if (!newComment.trim()) return;

    const savedUser = userSession.user() || {};
    const res = await createComment({
      content: newComment,
      rating,
      productId: product.id,
      author: savedUser.name || 'Thành viên',
    });

    if (res.success) {
      setNewComment('');
      setRating(5);
    } else {
      alert('Gửi bình luận thất bại: ' + res.error);
    }
  };

  return (
    <div className="font-body max-w-7xl mx-auto px-6 py-14" style={{ color: INK }}>
      <button onClick={onBack} className="text-xs font-semibold uppercase tracking-widest mb-8 flex items-center gap-1" style={{ color: '#8A8477' }}>
        ← Quay lại danh sách
      </button>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-14">
        <div className="rounded-sm overflow-hidden bg-stone-100 h-[520px]">
          <img src={product.img} alt={product.name} className="w-full h-full object-cover" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: RUST }}>
            {CATEGORIES.find((c) => c.id === product.category)?.name}
          </p>
          <h1 className="font-display text-4xl mb-4">{product.name}</h1>
          <p className="leading-relaxed mb-6" style={{ color: '#5B564C' }}>{product.desc}</p>

          <div className="flex items-center gap-3 mb-8">
            <p className="text-2xl font-semibold" style={{ color: RUST }}>{fmt(product.price)}</p>
            {product.oldPrice && <p className="text-base line-through" style={{ color: '#B3AC9C' }}>{fmt(product.oldPrice)}</p>}
          </div>

          {/* Tình trạng kho */}
          <p className="text-sm font-semibold -mt-5 mb-6" style={{ color: soldOut ? RUST : stock <= 5 ? '#B7791F' : '#4A7C59' }}>
            {soldOut ? 'Hết hàng' : stock <= 5 ? `Chỉ còn ${stock} sản phẩm` : `Còn hàng (${stock} sản phẩm)`}
            {!soldOut && inCart > 0 && <span className="font-normal" style={{ color: '#8A8477' }}> · đã có {inCart} trong giỏ</span>}
          </p>

          {/* Thông số */}
          <div className="border-t border-b py-6 mb-6" style={{ borderColor: '#E4DFD3' }}>
            <dl className="grid grid-cols-2 gap-y-3 text-sm">
              <dt style={{ color: '#8A8477' }}>Chất liệu</dt>
              <dd className="font-medium">{specs.material || 'Đang cập nhật'}</dd>
              <dt style={{ color: '#8A8477' }}>Xuất xứ</dt>
              <dd className="font-medium">{specs.origin || 'Đang cập nhật'}</dd>
            </dl>
          </div>

          {/* Chọn size */}
          {sizes.length > 0 && (
            <div className="mb-5">
              <p className="text-sm font-semibold mb-2">
                Size{selectedSize && <span className="font-normal" style={{ color: '#8A8477' }}>: {selectedSize}</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                {sizes.map((s) => (
                  <OptionChip
                    key={s}
                    label={s}
                    selected={selectedSize === s}
                    onClick={() => { setSelectedSize(s); setOptionError(''); }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Chọn màu */}
          {colors.length > 0 && (
            <div className="mb-5">
              <p className="text-sm font-semibold mb-2">
                Màu sắc{selectedColor && <span className="font-normal" style={{ color: '#8A8477' }}>: {selectedColor}</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                {colors.map((c) => (
                  <OptionChip
                    key={c}
                    label={c}
                    selected={selectedColor === c}
                    onClick={() => { setSelectedColor(c); setOptionError(''); }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Phòng thử đồ ảo: gợi ý size theo chiều cao / cân nặng, xem mô hình 3D hoặc ảnh của mình */}
          <button
            type="button"
            onClick={() => setTryOnOpen(true)}
            className="mb-5 w-full flex items-center justify-center gap-2 text-sm font-semibold uppercase tracking-widest py-3 rounded-sm"
            style={{ border: `1px solid ${NAVY}`, color: NAVY }}
          >
            <span aria-hidden>🧍</span> Thử đồ ảo & tìm size
          </button>

          {optionError && (
            <p className="text-sm mb-4" style={{ color: RUST }} role="alert">{optionError}</p>
          )}

          {/* Số lượng & Thêm vào giỏ */}
          <div className="flex items-center gap-4 mt-6">
            <div className="flex items-center border rounded-sm" style={{ borderColor: '#D8D0BF' }}>
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-4 py-3 font-bold">−</button>
              <span className="px-4 font-semibold">{qty}</span>
              <button
                onClick={() => setQty((q) => Math.min(Math.max(1, canAdd), q + 1))}
                disabled={qty >= canAdd}
                className="px-4 py-3 font-bold disabled:opacity-30"
              >
                +
              </button>
            </div>

            <button
              onClick={handleAddToCartClick}
              disabled={canAdd <= 0}
              className="flex-1 text-white text-sm font-semibold uppercase tracking-widest py-4 rounded-sm disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ backgroundColor: canAdd <= 0 ? '#8A8477' : NAVY }}
            >
              {soldOut ? 'Hết Hàng' : canAdd <= 0 ? 'Đã Có Đủ Trong Giỏ' : 'Thêm Vào Giỏ Hàng'}
            </button>
          </div>
          {addNotice && (
            <p className="text-sm mt-3" style={{ color: '#5B564C' }} role="status">{addNotice}</p>
          )}
        </div>
      </div>

      {tryOnOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-[10000] bg-black/40 flex items-center justify-center text-white">Đang mở phòng thử đồ...</div>}>
          <TryOnModal
            product={product}
            onClose={() => setTryOnOpen(false)}
            onPickSize={(s) => {
              if (sizes.includes(s)) {
                setSelectedSize(s);
                setOptionError('');
              }
            }}
          />
        </Suspense>
      )}

      <hr className="my-16" style={{ borderColor: '#E4DFD3' }} />

      {/* BÌNH LUẬN VÀ ĐÁNH GIÁ */}
      <div className="max-w-3xl">
        <h3 className="font-display text-2xl mb-6">Đánh giá từ khách hàng ({comments.length})</h3>

        <form onSubmit={handleSendComment} className="mb-10 p-5 bg-stone-50 rounded-sm border border-stone-200">
          <h4 className="text-sm font-semibold mb-3 uppercase tracking-wider text-stone-600">Viết bình luận của bạn</h4>

          <div className="flex items-center gap-2 mb-4">
            <span className="text-sm text-stone-500">Đánh giá sản phẩm:</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onClick={() => setRating(star)}
                  className="text-xl focus:outline-none"
                  style={{ color: star <= rating ? '#F59E0B' : '#D1D5DB' }}
                >
                  ★
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Chia sẻ trải nghiệm của bạn về sản phẩm này..."
            rows="3"
            className="w-full p-3 text-sm border border-stone-300 rounded-sm focus:outline-none focus:border-stone-500 bg-white"
            required
          ></textarea>

          <button
            type="submit"
            className="mt-3 text-white text-xs font-semibold uppercase tracking-widest px-6 py-3 rounded-sm transition duration-300 hover:opacity-90"
            style={{ backgroundColor: NAVY }}
          >
            Gửi bình luận
          </button>
        </form>

        <div className="space-y-6">
          {commentsLoading ? (
            <p className="text-sm text-stone-400">Đang tải bình luận...</p>
          ) : comments.length === 0 ? (
            <p className="text-sm italic text-stone-400">Chưa có bình luận nào cho sản phẩm này. Hãy là người đầu tiên đánh giá!</p>
          ) : (
            comments.map((comment, index) => (
              <div key={comment.id || index} className="pb-6 border-b border-stone-100 last:border-b-0">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-sm">
                    {comment.user?.name || comment.author || 'Ẩn danh'}
                  </span>
                  <span className="text-xs text-stone-400">
                    {comment.createdAt ? new Date(comment.createdAt).toLocaleDateString('vi-VN') : 'Mới đây'}
                  </span>
                </div>
                <div className="text-amber-500 text-xs mb-2">
                  {'★'.repeat(comment.rating || 5)}{'☆'.repeat(5 - (comment.rating || 5))}
                </div>
                <p className="text-sm leading-relaxed text-stone-600">{comment.content}</p>
              </div>
            ))
          )}
        </div>
      </div>

      <hr className="my-16" style={{ borderColor: '#E4DFD3' }} />

      {/* SẢN PHẨM LIÊN QUAN */}
      {related.length > 0 && (
        <div className="mt-20">
          <h3 className="font-display text-2xl mb-8">Sản phẩm liên quan</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            {related.slice(0, 3).map((p) => (
              <button key={p.id} onClick={() => onSelect(p.id)} className="text-left group">
                <div className="h-56 rounded-sm overflow-hidden bg-stone-100 mb-3">
                  <img src={p.img} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                </div>
                <h4 className="font-display text-base mb-1">{p.name}</h4>
                <p className="text-sm font-semibold" style={{ color: RUST }}>{fmt(p.price)}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
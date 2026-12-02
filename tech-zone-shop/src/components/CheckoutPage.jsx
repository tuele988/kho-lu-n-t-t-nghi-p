import React, { useState } from 'react';
import { fmt, useProducts } from '../data/products';
import { placeOrder } from '../data/order';
import { userSession } from '../data/session';
import { INK, RUST, NAVY, IVORY, SAND } from '../theme';

const getKey = (item) => item.cartKey ?? `${item.id}-${item.size ?? ''}-${item.color ?? ''}`;

// Khách đang đăng nhập (token hết hạn -> null). Người đặt hàng do server lấy từ token, không lấy từ đây.
const getUser = () => userSession.user();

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

// "M,L,XL" -> ["M","L","XL"]
const toOptions = (value) => {
  if (!value) return [];
  const arr = Array.isArray(value) ? value : String(value).split(',');
  return arr.map((s) => String(s).trim()).filter(Boolean);
};

// Danh sách mặc định khi sản phẩm chưa khai báo size/màu trong specs
// (chỉ để chọn thêm, không bắt buộc). Sửa lại cho khớp với shop của bạn.
const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const DEFAULT_COLORS = ['Đen', 'Trắng', 'Xám', 'Xanh navy', 'Đỏ'];

const Chip = ({ label, selected, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={selected}
    className="px-3 py-1 text-xs font-medium rounded-sm transition"
    style={{
      border: `1px solid ${selected ? NAVY : SAND}`,
      backgroundColor: selected ? NAVY : 'transparent',
      color: selected ? '#FFFFFF' : INK,
    }}
  >
    {label}
  </button>
);

// Dòng sản phẩm chỉ đọc (màn hình thành công)
const ItemLine = ({ item }) => (
  <div className="flex justify-between text-sm gap-4">
    <span style={{ color: INK }}>
      {item.name} x{item.qty}
      {(item.size || item.color) && (
        <span className="block text-xs" style={{ color: `${INK}80` }}>
          {[item.size && `Size ${item.size}`, item.color && `Màu ${item.color}`].filter(Boolean).join(' · ')}
        </span>
      )}
    </span>
    <span style={{ color: INK }}>{fmt(item.price * item.qty)}</span>
  </div>
);

// Dòng sản phẩm có chọn size / màu (form thanh toán)
const EditableItemLine = ({ item, sizes, colors, error, onChange }) => (
  <div className="text-sm">
    <div className="flex justify-between gap-4">
      <span style={{ color: INK }}>{item.name} x{item.qty}</span>
      <span style={{ color: INK }}>{fmt(item.price * item.qty)}</span>
    </div>

    {sizes.length > 0 && (
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <span className="text-xs w-12" style={{ color: `${INK}80` }}>Size</span>
        {sizes.map((s) => (
          <Chip key={s} label={s} selected={item.size === s} onClick={() => onChange({ size: s })} />
        ))}
      </div>
    )}

    {colors.length > 0 && (
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <span className="text-xs w-12" style={{ color: `${INK}80` }}>Màu</span>
        {colors.map((c) => (
          <Chip key={c} label={c} selected={item.color === c} onClick={() => onChange({ color: c })} />
        ))}
      </div>
    )}

    {error && <p className="text-xs mt-2" style={{ color: RUST }}>{error}</p>}
  </div>
);

export default function CheckoutPage({ cart, total, onBack, onDone, onOrderPlaced, onStockChanged }) {
  const [form, setForm] = useState({ name: '', phone: '', address: '', note: '' });
  const [errors, setErrors] = useState({});
  const [itemErrors, setItemErrors] = useState({});
  const [choices, setChoices] = useState({}); // { [cartKey]: { size, color } }
  const [placing, setPlacing] = useState(false);
  const [serverError, setServerError] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [placedOrder, setPlacedOrder] = useState(null); // đơn server trả về (giá, tổng tiền do server tính)

  const { products, reload: reloadProducts } = useProducts();

  // Gộp lựa chọn size/màu ở trang này vào từng sản phẩm trong giỏ
  const items = cart.map((i) => {
    const key = getKey(i);
    return { ...i, _key: key, ...(choices[key] || {}) };
  });

  // Lấy danh sách size/màu có thể chọn của từng sản phẩm
  const getOptions = (item) => {
    const product = products?.find((p) => p.id === (item.productId ?? item.id));
    const specs = parseSpecs(product?.specs);
    const specSizes = toOptions(specs.size);
    const specColors = toOptions(specs.color);
    return {
      sizes: specSizes.length > 0 ? specSizes : DEFAULT_SIZES,
      colors: specColors.length > 0 ? specColors : DEFAULT_COLORS,
      // Chỉ bắt buộc chọn khi sản phẩm thật sự có khai báo size/màu
      sizeRequired: specSizes.length > 0,
      colorRequired: specColors.length > 0,
    };
  };

  const handleChange = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: '' }));
  };

  const handleItemChange = (key, patch) => {
    setChoices((c) => ({ ...c, [key]: { ...c[key], ...patch } }));
    setItemErrors((er) => ({ ...er, [key]: '' }));
  };

  const validate = () => {
    const err = {};
    if (!form.name.trim()) err.name = 'Vui lòng nhập họ tên';
    if (!form.phone.trim()) err.phone = 'Vui lòng nhập số điện thoại';
    else if (!/^[0-9]{9,11}$/.test(form.phone.trim())) err.phone = 'Số điện thoại không hợp lệ';
    if (!form.address.trim()) err.address = 'Vui lòng nhập địa chỉ giao hàng';
    setErrors(err);

    // Mỗi sản phẩm có size/màu thì bắt buộc phải chọn
    const itemErr = {};
    items.forEach((item) => {
      const { sizeRequired, colorRequired } = getOptions(item);
      if (sizeRequired && !item.size) itemErr[item._key] = 'Vui lòng chọn size';
      else if (colorRequired && !item.color) itemErr[item._key] = 'Vui lòng chọn màu sắc';
    });
    // Kiểm tra tồn kho theo dữ liệu vừa tải (cộng mọi dòng cùng sản phẩm). Server vẫn kiểm tra lại khi đặt
    const needed = {};
    items.forEach((item) => {
      const pid = item.productId ?? item.id;
      needed[pid] = (needed[pid] || 0) + item.qty;
    });
    items.forEach((item) => {
      if (item.missing) itemErr[item._key] = 'Sản phẩm đã ngừng bán, vui lòng quay lại giỏ hàng để xóa';
      const stock = products?.find((p) => p.id === (item.productId ?? item.id))?.stock;
      if (!itemErr[item._key] && stock != null && needed[item.productId ?? item.id] > stock) {
        itemErr[item._key] = stock <= 0 ? 'Sản phẩm đã hết hàng' : `Chỉ còn ${stock} sản phẩm trong kho`;
      }
    });
    setItemErrors(itemErr);

    return Object.keys(err).length === 0 && Object.keys(itemErr).length === 0;
  };

  const handlePlaceOrder = async () => {
    setServerError('');
    if (!validate()) return;

    const user = getUser();
    if (!user?.id) {
      setServerError('Không tìm thấy thông tin đăng nhập. Vui lòng đăng nhập lại!');
      return;
    }

    setPlacing(true);
    const result = await placeOrder({
      userId: user.id,
      totalAmount: total,
      receiverName: form.name.trim(),
      address: form.address.trim(),
      phone: form.phone.trim(),
      note: form.note.trim(),
      items: items.map((i) => ({
        productId: i.productId ?? i.id,
        quantity: i.qty,
        price: i.price,
        size: i.size ?? null,
        color: i.color ?? null,
      })),
    });
    setPlacing(false);

    if (result.success) {
      setPlacedOrder(result.data);
      setOrderCode(result.data.id.substring(0, 8).toUpperCase());
      onOrderPlaced?.(); // App xoá giỏ ngay, không đợi khách bấm "Về trang chủ"
    } else if (result.outOfStock) {
      // Người khác vừa mua mất hàng: đánh dấu đúng dòng thiếu, tải lại tồn kho cho trang này và cả shop
      const itemErr = {};
      items.forEach((item) => {
        const short = result.items.find((s) => s.productId === (item.productId ?? item.id));
        if (short) itemErr[item._key] = short.available > 0 ? `Chỉ còn ${short.available} sản phẩm trong kho` : 'Sản phẩm vừa hết hàng';
      });
      setItemErrors(itemErr);
      setServerError(result.error);
      reloadProducts();
      onStockChanged?.();
    } else {
      setServerError(result.error || 'Đã có lỗi xảy ra khi đặt hàng. Vui lòng thử lại!');
    }
  };

  // ---- MÀN HÌNH ĐẶT HÀNG THÀNH CÔNG ----
  if (orderCode) {
    return (
      <div className="font-body min-h-screen flex items-center justify-center px-6" style={{ backgroundColor: IVORY }}>
        <div className="text-center max-w-md">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6"
            style={{ backgroundColor: `${RUST}20` }}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path d="M4 12.5L9.5 18L20 6" stroke={RUST} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 className="font-display text-2xl mb-2" style={{ color: INK }}>Đặt hàng thành công!</h1>
          <p className="text-sm mb-1" style={{ color: `${INK}AA` }}>
            Mã đơn hàng: <span className="font-semibold" style={{ color: INK }}>#{orderCode}</span>
          </p>
          <p className="text-sm mb-8" style={{ color: `${INK}80` }}>
            Cảm ơn <span style={{ color: INK }}>{form.name}</span>, đơn hàng sẽ được giao tới{' '}
            <span style={{ color: INK }}>{form.address}</span>.
          </p>

          <div
            className="rounded-sm p-5 mb-8 text-left space-y-2"
            style={{ backgroundColor: '#FFFFFF', border: `1px solid ${SAND}` }}
          >
            {/* Hiển thị đúng đơn server đã lưu (giỏ đã được xoá; giá / tổng tiền là số server tính) */}
            {(placedOrder?.items ?? []).map((i) => (
              <ItemLine key={i.id} item={{ name: i.productName, qty: i.quantity, price: i.price, size: i.size, color: i.color }} />
            ))}
            <div className="border-t pt-3 mt-3 flex justify-between font-semibold" style={{ borderColor: SAND }}>
              <span style={{ color: INK }}>Tổng cộng</span>
              <span style={{ color: RUST }}>{fmt(placedOrder?.totalAmount ?? total)}</span>
            </div>
          </div>

          {/* Giỏ đã được xoá ngay khi đặt hàng thành công; nút này chỉ quay về trang chủ */}
          <button
            onClick={onDone}
            className="text-white text-sm font-semibold uppercase tracking-widest py-3.5 px-8 rounded-sm transition-opacity hover:opacity-90"
            style={{ backgroundColor: NAVY }}
          >
            Về trang chủ
          </button>
        </div>
      </div>
    );
  }

  // ---- FORM THANH TOÁN ----
  return (
    <div className="font-body min-h-screen py-12 px-6" style={{ backgroundColor: IVORY }}>
      <div className="max-w-lg mx-auto">
        <button onClick={onBack} className="text-xs uppercase tracking-widest mb-6" style={{ color: NAVY }}>
          ← Quay lại giỏ hàng
        </button>

        <h1 className="font-display text-2xl mb-8" style={{ color: INK }}>Thông Tin Giao Hàng</h1>

        <div className="rounded-sm p-5 mb-6 space-y-4" style={{ backgroundColor: '#FFFFFF', border: `1px solid ${SAND}` }}>
          {items.map((item) => {
            const { sizes, colors } = getOptions(item);
            return (
              <EditableItemLine
                key={item._key}
                item={item}
                sizes={sizes}
                colors={colors}
                error={itemErrors[item._key]}
                onChange={(patch) => handleItemChange(item._key, patch)}
              />
            );
          })}
          <div className="border-t pt-3 flex justify-between font-semibold" style={{ borderColor: SAND }}>
            <span style={{ color: INK }}>Tổng cộng</span>
            <span style={{ color: RUST }}>{fmt(total)}</span>
          </div>
        </div>

        <div className="space-y-4 mb-6">
          {[
            { field: 'name', placeholder: 'Họ và tên', type: 'text' },
            { field: 'phone', placeholder: 'Số điện thoại', type: 'tel' },
            { field: 'address', placeholder: 'Địa chỉ giao hàng', type: 'text' },
          ].map(({ field, placeholder, type }) => (
            <div key={field}>
              <input
                type={type}
                placeholder={placeholder}
                value={form[field]}
                onChange={handleChange(field)}
                className="w-full p-3 rounded-sm text-sm outline-none"
                style={{ border: `1px solid ${errors[field] ? RUST : SAND}`, backgroundColor: '#FFFFFF', color: INK }}
              />
              {errors[field] && <p className="text-xs mt-1" style={{ color: RUST }}>{errors[field]}</p>}
            </div>
          ))}

          <textarea
            placeholder="Ghi chú (tuỳ chọn)"
            value={form.note}
            onChange={handleChange('note')}
            rows={3}
            className="w-full p-3 rounded-sm text-sm resize-none outline-none"
            style={{ border: `1px solid ${SAND}`, backgroundColor: '#FFFFFF', color: INK }}
          />
        </div>

        {serverError && (
          <p className="text-sm mb-4 p-3 rounded-sm" style={{ color: RUST, border: `1px solid ${RUST}`, backgroundColor: `${RUST}10` }}>
            {serverError}
          </p>
        )}

        <button
          onClick={handlePlaceOrder}
          disabled={placing || cart.length === 0}
          className="w-full text-white text-sm font-semibold uppercase tracking-widest py-4 rounded-sm disabled:opacity-60 transition-opacity hover:opacity-95"
          style={{ backgroundColor: NAVY }}
        >
          {placing ? 'Đang xử lý...' : 'Đặt Hàng'}
        </button>
      </div>
    </div>
  );
}
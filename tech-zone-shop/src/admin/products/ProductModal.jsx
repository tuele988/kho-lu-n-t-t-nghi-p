import React, { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { PRODUCT_CATEGORIES, formatNumber } from '../constants';

const inputCls = 'w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none';
const labelCls = 'block font-bold text-slate-500 uppercase mb-1';
const INT_MAX = 2147483647; // giới hạn int của C#

// specs (chuỗi JSON từ API) -> mảng [{ key, value }]
const parseSpecs = (raw) => {
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw || {};
    return Object.entries(obj).map(([key, value]) => ({ key, value: String(value) }));
  } catch {
    return [];
  }
};

// mảng [{ key, value }] -> chuỗi JSON cho API
const stringifySpecs = (rows) =>
  JSON.stringify(
    rows.reduce((acc, r) => {
      if (r.key.trim()) acc[r.key.trim()] = r.value;
      return acc;
    }, {})
  );

const toInt = (v) => Math.min(INT_MAX, parseInt(v, 10) || 0);

// onSave(payload) phải trả về { success, error? } (updateProduct / createProduct trong products.js)
export default function ProductModal({ isEdit, formData, setFormData, onSave, onClose }) {
  const [specRows, setSpecRows] = useState(() => parseSpecs(formData.specs));
  const [saving, setSaving] = useState(false);

  const set = (field) => (e) => setFormData({ ...formData, [field]: e.target.value });

  // Ô tiền / ô số nguyên: chỉ giữ chữ số, lưu dạng số (rỗng thì để '')
  const setInt = (field) => (e) => {
    const digits = e.target.value.replace(/\D/g, '');
    setFormData({ ...formData, [field]: digits === '' ? '' : Math.min(INT_MAX, Number(digits)) });
  };

  // Cập nhật specs: đồng bộ cả state cục bộ lẫn formData.specs (chuỗi JSON)
  const updateSpecs = (rows) => {
    setSpecRows(rows);
    setFormData((prev) => ({ ...prev, specs: stringifySpecs(rows) }));
  };
  const changeSpec = (i, field, value) =>
    updateSpecs(specRows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  const addSpec = () => setSpecRows([...specRows, { key: '', value: '' }]);
  const removeSpec = (i) => updateSpecs(specRows.filter((_, idx) => idx !== i));

  // Đọc file ảnh từ máy tính, thu nhỏ tối đa 800px rồi chuyển thành base64 (data URL)
  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Vui lòng chọn file ảnh!'); return; }

    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const MAX = 800;
        const scale = Math.min(1, MAX / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        setFormData((prev) => ({ ...prev, img: canvas.toDataURL('image/jpeg', 0.8) }));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = ''; // cho phép chọn lại cùng một file
  };

  // Tạo payload đúng kiểu dữ liệu của model Product (C#)
  const buildPayload = () => ({
    name: formData.name.trim(),
    category: formData.category,
    price: toInt(formData.price),
    oldPrice: formData.oldPrice === '' || formData.oldPrice == null ? null : toInt(formData.oldPrice),
    sold: toInt(formData.sold),
    totalSold: toInt(formData.totalSold),
    views: toInt(formData.views),
    isBestSeller: !!formData.isBestSeller,
    stock: toInt(formData.stock),
    // Phiên bản (xmin) lúc mở form: backend từ chối lưu (409) nếu sản phẩm đã đổi kể từ lúc này
    ...(isEdit ? { version: formData.version ?? 0 } : {}),
    img: formData.img,
    specs: stringifySpecs(specRows), // string JSON, mặc định "{}"
    desc: formData.desc.trim(),
  });

  const handleSubmit = async (e) => {
    e.preventDefault(); // chặn reload trang
    if (saving) return;

    // Kiểm tra ảnh (input file không có required nên tự kiểm tra)
    if (!formData.img) {
      alert('Vui lòng chọn ảnh sản phẩm!');
      return;
    }

    setSaving(true);
    try {
      const result = await onSave(buildPayload()); // gọi hook: updateProduct / createProduct
      if (!result?.success) {
        alert(result?.error || `${isEdit ? 'Cập nhật' : 'Thêm mới'} thất bại`);
        return;
      }
      onClose(); // lưu xong thì đóng modal
    } catch (err) {
      console.error(err);
      alert(`Lỗi: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 className="text-lg font-bold text-slate-900">{isEdit ? 'Sửa Sản Phẩm' : 'Thêm Sản Phẩm Mới'}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          <div>
            <label className={labelCls}>Tên sản phẩm*</label>
            <input type="text" required value={formData.name} onChange={set('name')} className={inputCls} />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Danh mục*</label>
              <select required value={formData.category} onChange={set('category')} className={inputCls}>
                <option value="" disabled>-- Chọn danh mục --</option>
                {formData.category && !PRODUCT_CATEGORIES.some((c) => c.value === formData.category) && (
                  <option value={formData.category}>{formData.category}</option>
                )}
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Giá bán (VND)*</label>
              <input type="text" inputMode="numeric" required placeholder="259,000" value={formatNumber(formData.price)} onChange={setInt('price')} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Giá cũ (VND)</label>
              <input type="text" inputMode="numeric" placeholder="359,000" value={formatNumber(formData.oldPrice)} onChange={setInt('oldPrice')} className={inputCls} />
            </div>
          </div>

          {/* Tồn kho: đặt hàng tự trừ, hủy / xóa đơn chưa giao tự cộng lại */}
          <div className="grid grid-cols-3 gap-4 items-end">
            <div>
              <label className={labelCls}>Tồn kho*</label>
              <input type="text" inputMode="numeric" required placeholder="VD: 20" value={formData.stock ?? ''} onChange={setInt('stock')} className={inputCls} />
            </div>
            <p className="col-span-2 text-xs text-slate-400 pb-2">
              Khách đặt hàng sẽ tự trừ kho; đơn bị hủy được cộng lại. Về 0 thì sản phẩm hiện "Hết hàng" và không bán được.
            </p>
          </div>

          {/* Sold / TotalSold / Views: chỉ hiện khi sửa (PUT ghi đè các trường này) */}
          {isEdit && (
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>Đã bán (hiện trên shop)</label>
                <input type="text" inputMode="numeric" value={formData.sold ?? 0} onChange={setInt('sold')} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Tổng đã bán</label>
                <input type="text" inputMode="numeric" value={formData.totalSold ?? 0} onChange={setInt('totalSold')} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Lượt xem</label>
                <input type="text" inputMode="numeric" value={formData.views ?? 0} onChange={setInt('views')} className={inputCls} />
              </div>
            </div>
          )}

          {/* Ảnh: vẫn chọn từ máy tính */}
          <div>
            <label className={labelCls}>Ảnh sản phẩm*</label>
            <div className="flex items-center gap-4">
              {formData.img ? (
                <img src={formData.img} alt="Xem trước" className="w-20 h-20 object-cover rounded-xl border border-slate-200" />
              ) : (
                <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400">Chưa có</div>
              )}
              <div className="flex flex-col gap-1">
                <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl cursor-pointer w-fit">
                  Chọn ảnh từ máy tính
                  <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
                </label>
                <span className="text-slate-400">JPG, PNG, WEBP. Ảnh sẽ được tự động thu nhỏ (tối đa 800px).</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 py-1">
            <input type="checkbox" id="isBestSeller" checked={!!formData.isBestSeller} onChange={(e) => setFormData({ ...formData, isBestSeller: e.target.checked })} className="w-4 h-4 text-indigo-600" />
            <label htmlFor="isBestSeller" className="font-bold text-slate-700 cursor-pointer">Gắn nhãn "Bán chạy" (HOT)</label>
          </div>

          <div>
            <label className={labelCls}>Mô tả ngắn*</label>
            <textarea rows="2" required value={formData.desc} onChange={set('desc')} className={`${inputCls} resize-none`}></textarea>
          </div>

          {/* Specs: cặp key/value -> chuỗi JSON */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className={`${labelCls} mb-0`}>Thông số (chất liệu, size, xuất xứ...)</label>
              <button type="button" onClick={addSpec} className="inline-flex items-center gap-1 px-2 py-1 font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg">
                <Plus className="w-3.5 h-3.5" /> Thêm dòng
              </button>
            </div>
            {specRows.length === 0 ? (
              <p className="text-slate-400">Chưa có thông số nào.</p>
            ) : (
              <div className="space-y-2">
                {specRows.map((row, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="text" placeholder="Tên (vd: Chất liệu)" value={row.key} onChange={(e) => changeSpec(i, 'key', e.target.value)} className={`${inputCls} flex-1`} />
                    <input type="text" placeholder="Giá trị (vd: Cotton)" value={row.value} onChange={(e) => changeSpec(i, 'value', e.target.value)} className={`${inputCls} flex-[2]`} />
                    <button type="button" onClick={() => removeSpec(i)} className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-3 shrink-0">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 rounded-xl">Hủy bỏ</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-md">
              {saving ? 'Đang lưu...' : 'Xác nhận Lưu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
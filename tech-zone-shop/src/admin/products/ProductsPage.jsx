import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Pencil, Trash2, Flame } from 'lucide-react';
import dataProvider from '../../data/dataProvider';
import ProductModal from './ProductModal';
import { initialProductFormState, formatVND, PRODUCT_CATEGORIES } from '../constants';
import { SearchBox, FilterChips, Pager, RowButton, TableMessage, cardCls, thCls, tdCls } from '../components/ui';

const PAGE_SIZE = 15;

const SORTS = [
  { id: 'new', label: 'Mới thêm' },
  { id: 'sold', label: 'Bán chạy nhất' },
  { id: 'priceAsc', label: 'Giá tăng dần' },
  { id: 'priceDesc', label: 'Giá giảm dần' },
  { id: 'stockAsc', label: 'Tồn kho ít nhất' },
  { id: 'name', label: 'Tên A → Z' },
];

const categoryLabel = (value) => PRODUCT_CATEGORIES.find((c) => c.value === value)?.label || value || '—';

// specs là chuỗi JSON, ví dụ {"size":"M,L,XL"} -> "M · L · XL"
const sizesOf = (specs) => {
  try {
    const obj = typeof specs === 'string' ? JSON.parse(specs || '{}') : specs || {};
    const raw = obj.size ?? obj.Size ?? '';
    return String(raw).split(/[,;/]/).map((s) => s.trim()).filter(Boolean).join(' · ');
  } catch {
    return '';
  }
};

const LOW_STOCK = 5;

// Nhãn tồn kho: hết hàng (đỏ) / sắp hết (vàng) / số lượng
function StockBadge({ stock }) {
  const n = stock ?? 0;
  if (n <= 0) return <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200 whitespace-nowrap">Hết hàng</span>;
  if (n <= LOW_STOCK) return <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">Còn {n}</span>;
  return <span className="text-slate-700">{n.toLocaleString('vi-VN')}</span>;
}

const discountOf = (p) => (p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);

export default function ProductsPage({ onLogout }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentProduct, setCurrentProduct] = useState(null);
  const [formData, setFormData] = useState(initialProductFormState);

  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState('ALL');
  const [sort, setSort] = useState('new');
  const [page, setPage] = useState(1);

  const isEdit = !!currentProduct;

  const handleApiError = (err, defaultMsg) => {
    console.error(err);
    if (err.status === 401 || err.status === 403) {
      if (typeof onLogout === 'function') onLogout(); // AdminApp xoá phiên admin và chuyển về trang đăng nhập
    } else {
      setError(defaultMsg);
    }
    setLoading(false);
  };

  const fetchProducts = () => {
    setLoading(true);
    setError(null);
    dataProvider.getList('products', {
      pagination: { page: 1, perPage: 100 },
      sort: { field: 'id', order: 'DESC' },
    })
      .then((res) => { setProducts(res.data); setLoading(false); })
      .catch((err) => handleApiError(err, 'Không thể tải danh sách sản phẩm.'));
  };

  useEffect(() => { fetchProducts(); }, []);

  const openCreate = () => {
    setCurrentProduct(null);
    setFormData(initialProductFormState);
    setIsModalOpen(true);
  };

  const openEdit = (product) => {
    setCurrentProduct(product);
    setFormData({ ...product });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentProduct(null);
  };

  const handleDelete = (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa sản phẩm này?')) return;
    dataProvider.delete('products', { id })
      .then(() => setProducts((prev) => prev.filter((item) => item.id !== id)))
      .catch((err) => alert('Xóa thất bại: ' + err.message));
  };

  // Modal gọi hàm này với payload đã dựng sẵn (gồm cả specs).
  // Phải trả về { success, error? } để modal biết đóng hay báo lỗi.
  const handleSave = async (payload) => {
    try {
      if (isEdit) {
        const res = await dataProvider.update('products', {
          id: currentProduct.id,
          data: payload,
        });
        const saved = res?.data ?? payload;
        setProducts((prev) =>
          prev.map((item) =>
            item.id === currentProduct.id ? { ...item, ...saved } : item
          )
        );
      } else {
        const res = await dataProvider.create('products', { data: payload });
        const created = res?.data ?? payload;
        setProducts((prev) => [created, ...prev]);
        setFormData(initialProductFormState);
      }
      return { success: true };
    } catch (err) {
      console.error(err);
      if (err.status === 401 || err.status === 403) {
        if (typeof onLogout === 'function') onLogout(); // AdminApp xoá phiên admin và chuyển về trang đăng nhập
      }
      // 409: trong lúc đang sửa có khách đặt hàng (tồn kho / đã bán đổi). Giữ phần admin đang sửa,
      // chỉ nạp lại các số do hệ thống cập nhật + version mới để admin kiểm tra rồi bấm lưu lại
      const latest = err.status === 409 ? err.body?.current : null;
      if (latest) {
        setProducts((prev) => prev.map((item) => (item.id === latest.id ? { ...item, ...latest } : item)));
        setFormData((prev) => ({
          ...prev,
          stock: latest.stock,
          sold: latest.sold,
          totalSold: latest.totalSold,
          version: latest.version,
        }));
        return { success: false, error: `${err.message}

Tồn kho hiện tại: ${latest.stock}.` };
      }
      return {
        success: false,
        error: `${isEdit ? 'Cập nhật' : 'Thêm mới'} thất bại: ${err.message || err.status || 'Lỗi không xác định'}`,
      };
    }
  };

  const counts = useMemo(() => {
    const c = { ALL: products.length };
    products.forEach((p) => { c[p.category] = (c[p.category] || 0) + 1; });
    return c;
  }, [products]);

  // Chỉ hiện chip của danh mục đang có sản phẩm (cộng danh mục lạ nếu dữ liệu cũ còn sót)
  const categoryChips = useMemo(() => {
    const known = PRODUCT_CATEGORIES.filter((c) => counts[c.value]).map((c) => ({ id: c.value, label: c.label, count: counts[c.value] }));
    const unknown = Object.keys(counts)
      .filter((k) => k !== 'ALL' && !PRODUCT_CATEGORIES.some((c) => c.value === k))
      .map((k) => ({ id: k, label: k || 'Chưa phân loại', count: counts[k] }));
    return [{ id: 'ALL', label: 'Tất cả', count: counts.ALL }, ...known, ...unknown];
  }, [counts]);

  const visible = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list = products.filter((p) =>
      (category === 'ALL' || p.category === category) &&
      (!q || [p.name, categoryLabel(p.category)].some((v) => (v || '').toLowerCase().includes(q))));
    const by = {
      sold: (a, b) => (b.totalSold || 0) - (a.totalSold || 0),
      priceAsc: (a, b) => a.price - b.price,
      priceDesc: (a, b) => b.price - a.price,
      stockAsc: (a, b) => (a.stock ?? 0) - (b.stock ?? 0),
      name: (a, b) => (a.name || '').localeCompare(b.name || '', 'vi'),
    }[sort];
    return by ? [...list].sort(by) : list;
  }, [products, keyword, category, sort]);

  // Đổi bộ lọc thì về trang 1; xoá hết ở trang cuối thì tự lùi trang
  useEffect(() => { setPage(1); }, [keyword, category, sort]);
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <>
      <div className={cardCls}>
        {/* Thanh công cụ */}
        <div className="p-3 md:px-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox value={keyword} onChange={setKeyword} placeholder="Tìm tên sản phẩm..." className="flex-1 min-w-[180px]" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sắp xếp"
              className="h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-lg outline-none focus:border-indigo-400"
            >
              {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <button onClick={openCreate} className="h-9 inline-flex items-center gap-1.5 px-3.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm">
              <Plus className="w-4 h-4" /> <span>Thêm sản phẩm</span>
            </button>
          </div>
          <FilterChips items={categoryChips} value={category} onChange={setCategory} />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className={thCls}>Sản phẩm</th>
                <th className={`${thCls} hidden md:table-cell`}>Danh mục</th>
                <th className={`${thCls} text-right hidden sm:table-cell`}>Giá bán</th>
                <th className={`${thCls} text-right hidden sm:table-cell`}>Tồn kho</th>
                <th className={`${thCls} text-right hidden lg:table-cell`}>Đã bán</th>
                <th className={`${thCls} text-right w-px`}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableMessage colSpan={6}>Đang tải dữ liệu...</TableMessage>
              ) : error ? (
                <TableMessage colSpan={6} tone="error">{error}</TableMessage>
              ) : pageItems.length === 0 ? (
                <TableMessage colSpan={6}>{products.length === 0 ? 'Chưa có sản phẩm nào.' : 'Không có sản phẩm phù hợp với bộ lọc.'}</TableMessage>
              ) : (
                pageItems.map((product) => {
                  const sizes = sizesOf(product.specs);
                  const discount = discountOf(product);
                  return (
                    <tr key={product.id} className="hover:bg-slate-50/70">
                      <td className={tdCls}>
                        <div className="flex items-center gap-3 sm:min-w-[220px]">
                          <img src={product.img} alt="" className="w-11 h-11 shrink-0 object-cover rounded-lg border border-slate-200 bg-slate-100" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <button onClick={() => openEdit(product)} className="font-semibold text-slate-900 hover:text-indigo-600 truncate max-w-[150px] sm:max-w-[340px] text-left" title={product.name}>
                                {product.name}
                              </button>
                              {product.isBestSeller && (
                                <span title="Sản phẩm bán chạy" className="shrink-0 inline-flex items-center max-sm:px-1 max-sm:[&>b]:hidden gap-0.5 px-1.5 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold rounded border border-amber-200">
                                  <Flame className="w-3 h-3" /> <b>HOT</b>
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 truncate">
                              <span className="md:hidden">{categoryLabel(product.category)}{sizes && ' · '}</span>
                              {sizes ? `Size ${sizes}` : <span className="hidden md:inline">Chưa nhập size</span>}
                            </div>
                            <div className="sm:hidden flex items-center gap-2 text-xs font-semibold text-slate-700">
                              {formatVND(product.price)} <StockBadge stock={product.stock} />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className={`${tdCls} hidden md:table-cell`}>
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-medium rounded-md whitespace-nowrap">{categoryLabel(product.category)}</span>
                      </td>
                      <td className={`${tdCls} text-right whitespace-nowrap hidden sm:table-cell`}>
                        <div className="font-semibold text-slate-900">{formatVND(product.price)}</div>
                        {discount > 0 && (
                          <div className="text-xs">
                            <span className="text-slate-400 line-through">{formatVND(product.oldPrice)}</span>
                            <span className="ml-1 font-semibold text-rose-500">-{discount}%</span>
                          </div>
                        )}
                      </td>
                      <td className={`${tdCls} text-right hidden sm:table-cell`}><StockBadge stock={product.stock} /></td>
                      <td className={`${tdCls} text-right text-slate-600 hidden lg:table-cell`}>{(product.totalSold || 0).toLocaleString('vi-VN')}</td>
                      <td className={`${tdCls} text-right`}>
                        <div className="flex justify-end gap-0.5">
                          <RowButton icon={Pencil} label="Sửa" onClick={() => openEdit(product)} />
                          <RowButton icon={Trash2} label="Xóa" danger onClick={() => handleDelete(product.id)} />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && !error && visible.length > 0 && (
          <Pager page={currentPage} pageSize={PAGE_SIZE} total={visible.length} unit="sản phẩm" onChange={setPage} />
        )}
      </div>

      {isModalOpen && (
        <ProductModal
          isEdit={isEdit}
          formData={formData}
          setFormData={setFormData}
          onSave={handleSave}
          onClose={closeModal}
        />
      )}
    </>
  );
}

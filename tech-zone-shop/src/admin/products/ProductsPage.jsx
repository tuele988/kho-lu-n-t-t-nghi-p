import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import dataProvider from '../../data/dataProvider';
import ProductModal from './ProductModal';
import { initialProductFormState, formatVND } from '../constants';

export default function ProductsPage({ onLogout }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentProduct, setCurrentProduct] = useState(null);
  const [formData, setFormData] = useState(initialProductFormState);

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
      return {
        success: false,
        error: `${isEdit ? 'Cập nhật' : 'Thêm mới'} thất bại: ${err.message || err.status || 'Lỗi không xác định'}`,
      };
    }
  };

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Danh Sách Sản Phẩm</h2>
          <button onClick={openCreate} className="inline-flex items-center gap-2 text-sm font-semibold text-white px-4 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm">
            <Plus className="w-4 h-4" /> Thêm mới
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-500">Đang tải dữ liệu...</div>
        ) : error ? (
          <div className="text-center py-12 text-rose-500">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm font-medium">
              <thead>
                <tr className="bg-slate-50/70 text-slate-400 uppercase text-xs font-bold border-b border-slate-100">
                  <th className="px-4 py-4 text-center">Ảnh</th>
                  <th className="px-6 py-4">Tên sản phẩm</th>
                  <th className="px-4 py-4">Danh mục</th>
                  <th className="px-6 py-4">Giá bán</th>
                  <th className="px-4 py-4 text-center">BestSeller</th>
                  <th className="px-6 py-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 text-center"><img src={product.img} alt="" className="w-10 h-10 object-cover rounded-lg border inline-block" /></td>
                    <td className="px-6 py-4 text-slate-900 max-w-xs truncate">{product.name}</td>
                    <td className="px-4 py-4"><span className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded-md">{product.category}</span></td>
                    <td className="px-6 py-4 text-emerald-600 font-bold">{formatVND(product.price)}</td>
                    <td className="px-4 py-4 text-center">
                      {product.isBestSeller ? <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[11px] font-bold rounded-full">Bán chạy</span> : '-'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => openEdit(product)} className="p-1.5 text-slate-600 hover:text-indigo-600 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(product.id)} className="p-1.5 text-slate-600 hover:text-rose-600 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
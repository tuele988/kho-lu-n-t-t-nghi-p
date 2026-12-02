import React, { useState, useEffect } from 'react';
import { useStoreData, normalizeText, CATEGORIES } from './data/products';
import { IVORY, INK, SAND } from './theme';
import GlobalStyle from './components/GlobalStyle';
import Header from './components/Header';
import Hero from './components/Hero';
import BestSellers from './components/BestSellers';
import CategoryTabs from './components/CategoryTabs';
import ProductGrid from './components/ProductGrid';
import CartPage from './components/CartDrawer';
import CheckoutPage from './components/CheckoutPage';
import Footer from './components/Footer';
import ProductDetail from './pages/ProductDetail';
import Login from './pages/Login';
import MyOrders from './pages/MyOrders';
import UserChat from './chatui/UserChat';

// Khoá của một dòng giỏ hàng: cùng sản phẩm nhưng khác size/màu là dòng khác nhau
const getCartKey = (i) => i.cartKey ?? `${i.id}-${i.size ?? ''}-${i.color ?? ''}`;

// Khớp theo cartKey, hoặc theo id nếu CartPage vẫn gửi id (bản cũ)
const isSameLine = (item, key) => getCartKey(item) === key || item.id === key;

const productIdOf = (item) => item.productId ?? item.id;

export default function App() {
  const {
    products,
    bestsellers,
    loading,
    selectedCategory,
    setSelectedCategory,
    filteredProducts,
    currentCategoryLabel,
    reloadProducts,
  } = useStoreData();

  const [view, setView] = useState('home'); // 'home', 'detail', 'login', 'cart', 'checkout', 'orders'
  const [search, setSearch] = useState('');

  // Tìm kiếm: theo tên + tên danh mục, không phân biệt dấu ("ao khoac" khớp "Áo Khoác").
  // Đang tìm thì tìm trên toàn bộ sản phẩm, bỏ qua tab danh mục
  const query = normalizeText(search);
  const gridProducts = query
    ? products.filter((p) => {
        const category = CATEGORIES.find((c) => c.id === p.category)?.name;
        return normalizeText(`${p.name} ${category ?? ''}`).includes(query);
      })
    : filteredProducts;
  const gridLabel = query ? `Kết quả cho "${search.trim()}"` : currentCategoryLabel;

  const handleSearch = (value) => {
    setSearch(value);
    if (view !== 'home') setView('home');
  };
  const [selectedId, setSelectedId] = useState(null);

  // --- Đọc giỏ hàng từ localStorage khi khởi chạy ---
  const [cart, setCart] = useState(() => {
    try {
      const savedCart = JSON.parse(localStorage.getItem('stylezone_cart')) || [];
      // Chuẩn hoá giỏ hàng cũ (thêm trước khi có size/màu)
      return savedCart.map((i) => ({
        ...i,
        cartKey: getCartKey(i),
        productId: i.productId ?? i.id,
        image: i.image ?? i.img,
        size: i.size ?? null,
        color: i.color ?? null,
      }));
    } catch {
      return [];
    }
  });

  // Tự động đồng bộ giỏ hàng vào localStorage khi có thay đổi
  useEffect(() => {
    localStorage.setItem('stylezone_cart', JSON.stringify(cart));
  }, [cart]);

  // Tự động cuộn lên đầu trang mỗi khi đổi View hoặc đổi sản phẩm
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view, selectedId]);

  // ===== Tồn kho phía giỏ hàng =====
  // Kho tính theo sản phẩm, nên các dòng khác size/màu của cùng sản phẩm dùng chung số lượng còn lại.
  // Đây chỉ là chặn sớm cho dễ dùng; server mới là nơi quyết định khi đặt hàng (trả 409 nếu hết)
  const stockOf = (productId) => products.find((p) => p.id === productId)?.stock;

  const qtyInCart = (productId, exceptKey = null) =>
    cart
      .filter((i) => productIdOf(i) === productId && getCartKey(i) !== exceptKey)
      .reduce((sum, i) => sum + i.qty, 0);

  // Số lượng tối đa của một dòng giỏ hàng = tồn kho - các dòng khác cùng sản phẩm
  const maxQtyFor = (item) => {
    const stock = stockOf(productIdOf(item));
    return stock == null ? 99 : Math.max(0, stock - qtyInCart(productIdOf(item), getCartKey(item)));
  };

  // Thêm sản phẩm vào giỏ (size/màu có thể không có, ví dụ thêm nhanh từ danh sách).
  // Trả về { added, message } để nơi gọi báo cho khách khi hết hàng / chỉ thêm được một phần
  const addToCart = (product, qty = 1, { size = null, color = null } = {}) => {
    const stock = stockOf(product.id) ?? product.stock;
    const room = stock == null ? qty : stock - qtyInCart(product.id);
    if (room <= 0) {
      return {
        added: 0,
        message: stock > 0
          ? `Giỏ hàng đã có đủ ${stock} sản phẩm (toàn bộ số còn lại trong kho)`
          : 'Sản phẩm đã hết hàng',
      };
    }
    const addQty = Math.min(qty, room);
    const cartKey = `${product.id}-${size ?? ''}-${color ?? ''}`;

    setCart((prev) => {
      const exists = prev.find((item) => getCartKey(item) === cartKey);
      if (exists) {
        return prev.map((item) =>
          getCartKey(item) === cartKey ? { ...item, qty: item.qty + addQty } : item
        );
      }
      return [
        ...prev,
        {
          cartKey,
          id: product.id,
          productId: product.id,
          name: product.name,
          price: product.price,
          image: product.img,
          size,
          color,
          qty: addQty,
        },
      ];
    });
    return {
      added: addQty,
      message: addQty < qty ? `Chỉ còn ${stock} sản phẩm trong kho, đã thêm ${addQty} vào giỏ` : '',
    };
  };

  // Xóa một dòng khỏi giỏ
  const removeItem = (key) => {
    setCart((prev) => prev.filter((item) => !isSameLine(item, key)));
  };

  // Cập nhật số lượng
  const updateQty = (key, newQty) => {
    if (newQty <= 0) {
      removeItem(key);
      return;
    }
    setCart((prev) =>
      prev.map((item) => (isSameLine(item, key) ? { ...item, qty: Math.min(newQty, Math.max(1, maxQtyFor(item))) } : item))
    );
  };

  const goToDetail = (id) => {
    setSelectedId(id);
    setView('detail');
  };

  const goHome = () => {
    setView('home');
  };

  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: IVORY }}
      >
        <div className="text-lg font-medium animate-pulse" style={{ color: INK }}>
          Đang tải sản phẩm...
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen antialiased flex flex-col justify-between"
      style={{ backgroundColor: IVORY, color: INK }}
    >
      <GlobalStyle />

      <div>
        {/* Header cố định */}
        <Header
          cartCount={cartCount}
          onLogoClick={goHome}
          onCartClick={() => setView('cart')}
          onLoginClick={() => setView('login')}
          onOrdersClick={() => setView('orders')}
          search={search}
          onSearch={handleSearch}
        />

        {/* VIEW 1: TRANG CHỦ */}
        {view === 'home' && (
          <div>
            <Hero />

            <div
              className="py-6"
              style={{ background: `linear-gradient(to bottom, ${SAND}, ${IVORY})` }}
            >
              <BestSellers bestsellers={bestsellers} onSelect={goToDetail} />
            </div>

            <main id="products" className="max-w-7xl mx-auto px-6 py-12">
              <CategoryTabs selected={selectedCategory} onSelect={setSelectedCategory} />
              <ProductGrid
                products={gridProducts}
                categoryLabel={gridLabel}
                onSelect={goToDetail}
                onAddToCart={addToCart}
              />
            </main>
          </div>
        )}

        {/* CÁC VIEW KHÁC */}
        {view !== 'home' && (
          <main
            className="min-h-[calc(100vh-250px)] py-8 border-t"
            style={{ backgroundColor: IVORY, borderColor: SAND }}
          >
            <div className="max-w-7xl mx-auto px-4">
              {/* VIEW 2: TRANG CHI TIẾT SẢN PHẨM */}
              {view === 'detail' && (
                <ProductDetail
                  product={products.find((p) => p.id === selectedId)}
                  onBack={goHome}
                  onAddToCart={addToCart}
                  cartQtyOf={qtyInCart}
                  onSelect={goToDetail}
                  onNavigate={setView}
                />
              )}

              {/* VIEW 3: TRANG ĐĂNG NHẬP */}
              {view === 'login' && (
                <Login
                  onLoginSuccess={() => setView(selectedId ? 'detail' : 'home')}
                  onBackToStore={() => setView(selectedId ? 'detail' : 'home')}
                />
              )}

              {/* VIEW 4: TRANG GIỎ HÀNG */}
              {view === 'cart' && (
                <CartPage
                  cart={cart}
                  total={total}
                  onClear={() => setCart([])}
                  onUpdateQty={updateQty}
                  onRemove={removeItem}
                  maxQtyFor={maxQtyFor}
                  onCheckout={() => setView('checkout')}
                  onBack={goHome}
                />
              )}

              {/* VIEW 6: ĐƠN HÀNG CỦA TÔI */}
              {view === 'orders' && (
                <MyOrders onBack={goHome} onLogin={() => setView('login')} onStockChanged={reloadProducts} />
              )}

              {/* VIEW 5: TRANG THANH TOÁN */}
              {view === 'checkout' && (
                <CheckoutPage
                  cart={cart}
                  total={total}
                  onBack={() => setView('cart')}
                  onStockChanged={reloadProducts}
                  onDone={() => {
                    setCart([]);
                    reloadProducts();
                    goHome();
                  }}
                />
              )}
            </div>
          </main>
        )}
      </div>
      <UserChat onViewProduct={goToDetail} />
      <Footer />
    </div>
  );
}
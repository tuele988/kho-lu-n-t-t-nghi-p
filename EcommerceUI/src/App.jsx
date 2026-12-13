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
import { userSession } from './data/session';

// Khoá của một dòng giỏ hàng: cùng sản phẩm nhưng khác size/màu là dòng khác nhau
const getCartKey = (i) => i.cartKey ?? `${i.id}-${i.size ?? ''}-${i.color ?? ''}`;

// Khớp theo cartKey, hoặc theo id nếu CartPage vẫn gửi id (bản cũ)
const isSameLine = (item, key) => getCartKey(item) === key || item.id === key;

const productIdOf = (item) => item.productId ?? item.id;

// Giỏ hàng lưu riêng theo tài khoản (trước đây một khoá chung -> người sau đăng nhập thấy giỏ của người trước)
const GUEST_CART = 'stylezone_cart_guest';
const LEGACY_CART = 'stylezone_cart';
const cartKeyOf = (user) => (user?.id ? `stylezone_cart_${user.id}` : GUEST_CART);

// Đọc giỏ đã lưu; chuẩn hoá giỏ cũ (thêm trước khi có size/màu)
const readCart = (key) => {
  try {
    const saved = JSON.parse(localStorage.getItem(key)) || [];
    return saved.map((i) => ({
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
};

// Gộp giỏ (vd giỏ lúc chưa đăng nhập vào giỏ của tài khoản): cùng dòng thì cộng số lượng
const mergeCarts = (base, extra) => {
  const out = base.map((i) => ({ ...i }));
  extra.forEach((item) => {
    const same = out.find((x) => getCartKey(x) === getCartKey(item));
    if (same) same.qty += item.qty;
    else out.push(item);
  });
  return out;
};

const removeKey = (key) => {
  try { localStorage.removeItem(key); } catch { /* bỏ qua */ }
};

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
  const [returnView, setReturnView] = useState('home'); // đăng nhập xong quay lại đúng trang đang xem
  const [pendingSection, setPendingSection] = useState(null); // menu "Trang phục" / "Bán chạy" ở trang khác

  // Người đang đăng nhập (token hết hạn thì userSession trả null). Header, chat, giỏ hàng đều theo state này
  const [user, setUser] = useState(() => userSession.user());
  const cartStorageKey = cartKeyOf(user);

  // --- Đọc giỏ hàng của người dùng hiện tại khi khởi chạy (kèm giỏ của bản cũ dùng khoá chung, nếu còn) ---
  const [cart, setCart] = useState(() => {
    const items = mergeCarts(readCart(cartKeyOf(userSession.user())), readCart(LEGACY_CART));
    removeKey(LEGACY_CART);
    return items;
  });

  // Tự động đồng bộ giỏ hàng vào localStorage (đúng khoá của người đang đăng nhập)
  useEffect(() => {
    try { localStorage.setItem(cartStorageKey, JSON.stringify(cart)); } catch { /* bỏ qua */ }
  }, [cart, cartStorageKey]);

  // Tự động cuộn lên đầu trang mỗi khi đổi View hoặc đổi sản phẩm
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view, selectedId]);

  // Bấm menu "Trang phục" / "Bán chạy" khi đang ở trang khác: về trang chủ rồi cuộn tới đúng phần
  useEffect(() => {
    if (view !== 'home' || !pendingSection) return;
    document.getElementById(pendingSection)?.scrollIntoView({ behavior: 'smooth' });
    setPendingSection(null);
  }, [view, pendingSection]);

  const goSection = (id) => {
    if (view === 'home') document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    else {
      setPendingSection(id);
      setView('home');
    }
  };

  const goLogin = () => {
    if (view !== 'login') setReturnView(view);
    setView('login');
  };

  // Đăng nhập: gộp giỏ lúc chưa đăng nhập vào giỏ của tài khoản, quay lại trang đang xem (không tải lại trang)
  const handleLoginSuccess = (loggedIn) => {
    const guestCart = readCart(GUEST_CART);
    removeKey(GUEST_CART);
    setCart(mergeCarts(readCart(cartKeyOf(loggedIn)), guestCart));
    setUser(loggedIn);
    setView(returnView && returnView !== 'login' ? returnView : 'home');
  };

  // Đăng xuất: giỏ của tài khoản vẫn lưu riêng, màn hình chuyển sang giỏ của khách vãng lai
  const handleLogout = () => {
    userSession.clear();
    setUser(null);
    setCart(readCart(GUEST_CART));
    if (['orders', 'checkout'].includes(view)) setView('home');
  };

  // ===== Tồn kho phía giỏ hàng =====
  // Kho tính theo sản phẩm, nên các dòng khác size/màu của cùng sản phẩm dùng chung số lượng còn lại.
  // Đây chỉ là chặn sớm cho dễ dùng; server mới là nơi quyết định khi đặt hàng (trả 409 nếu hết)
  const productOf = (productId) => products.find((p) => p.id === productId);
  const stockOf = (productId) => productOf(productId)?.stock;

  const qtyInCart = (productId, exceptKey = null) =>
    cart
      .filter((i) => productIdOf(i) === productId && getCartKey(i) !== exceptKey)
      .reduce((sum, i) => sum + i.qty, 0);

  // Số lượng tối đa của một dòng giỏ hàng = tồn kho - các dòng khác cùng sản phẩm
  // Sản phẩm đã bị xoá khỏi shop -> 0 (giỏ hiện "ngừng bán" và chặn thanh toán)
  const maxQtyFor = (item) => {
    if (!productOf(productIdOf(item))) return 0;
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

  // Mở trang chi tiết: tải lại danh sách để có tồn kho mới nhất (và sản phẩm admin vừa thêm, vd bot gợi ý)
  const goToDetail = (id) => {
    setSelectedId(id);
    setView('detail');
    reloadProducts();
  };

  const goCart = () => {
    reloadProducts(); // tồn kho / giá mới nhất trước khi khách xem giỏ
    setView('cart');
  };

  const goHome = () => {
    setView('home');
  };

  // Giá / tên / ảnh lấy theo sản phẩm hiện tại (admin đổi giá thì giỏ hiện đúng số tiền server sẽ tính);
  // sản phẩm đã bị xoá đánh dấu missing: không tính tiền, không đặt được
  const pricedCart = cart.map((item) => {
    const p = productOf(productIdOf(item));
    return p
      ? { ...item, name: p.name, price: p.price, image: p.img ?? item.image, missing: false }
      : { ...item, missing: true };
  });
  const total = pricedCart.filter((i) => !i.missing).reduce((sum, item) => sum + item.price * item.qty, 0);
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
          user={user}
          onLogout={handleLogout}
          onLogoClick={goHome}
          onCartClick={goCart}
          onLoginClick={goLogin}
          onOrdersClick={() => setView('orders')}
          onSection={goSection}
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
                  product={productOf(selectedId)}
                  allProducts={products}
                  onBack={goHome}
                  onAddToCart={addToCart}
                  cartQtyOf={qtyInCart}
                  onSelect={goToDetail}
                  onNavigate={(v) => (v === 'login' ? goLogin() : setView(v))}
                />
              )}

              {/* VIEW 3: TRANG ĐĂNG NHẬP */}
              {view === 'login' && (
                <Login
                  onLoginSuccess={handleLoginSuccess}
                  onBackToStore={() => setView(returnView && returnView !== 'login' ? returnView : 'home')}
                />
              )}

              {/* VIEW 4: TRANG GIỎ HÀNG */}
              {view === 'cart' && (
                <CartPage
                  cart={pricedCart}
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
                <MyOrders onBack={goHome} onLogin={goLogin} onStockChanged={reloadProducts} />
              )}

              {/* VIEW 5: TRANG THANH TOÁN */}
              {view === 'checkout' && (
                <CheckoutPage
                  cart={pricedCart}
                  total={total}
                  onBack={() => setView('cart')}
                  onStockChanged={reloadProducts}
                  // Đặt hàng thành công: xoá giỏ NGAY (trước đây chỉ xoá khi bấm "Về trang chủ" -> dễ đặt trùng đơn)
                  onOrderPlaced={() => {
                    setCart([]);
                    reloadProducts();
                  }}
                  onDone={goHome}
                />
              )}
            </div>
          </main>
        )}
      </div>
      {/* key theo tài khoản: đăng nhập / đăng xuất thì khung chat kết nối lại đúng danh tính */}
      <UserChat key={user?.id ?? 'guest'} onViewProduct={goToDetail} />
      <Footer />
    </div>
  );
}
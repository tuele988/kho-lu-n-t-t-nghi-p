import React, { useEffect, useState } from 'react';
import { ArrowUpRight, ArrowDownRight, RefreshCw, Wallet, ShoppingCart, PackageCheck, Boxes, Star, ChevronRight } from 'lucide-react';
import { useOverview } from '../../data/stats';
import RevenueChart from './RevenueChart';
import { ORDER_STATUS, PRODUCT_CATEGORIES, formatVND } from '../constants';
import { StockBadge, cardCls, thCls, tdCls } from '../components/ui';

const PERIODS = [
  { days: 7, label: '7 ngày' },
  { days: 30, label: '30 ngày' },
  { days: 90, label: '90 ngày' },
];

// Màu thanh theo trạng thái đơn (luôn đi kèm icon + chữ, không dùng màu một mình)
const STATUS_BAR = { PENDING: 'bg-amber-400', SHIPPING: 'bg-blue-500', DELIVERED: 'bg-emerald-500', CANCELLED: 'bg-rose-400' };

const categoryLabel = (value) => PRODUCT_CATEGORIES.find((c) => c.value === value)?.label || value || 'Chưa phân loại';
const fmtNumber = (n) => Number(n || 0).toLocaleString('vi-VN');
const fmtDate = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : '');

// % thay đổi so với kỳ trước; kỳ trước = 0 thì không so được
function Delta({ current, previous, days }) {
  if (!previous) {
    return <span className="text-xs text-slate-400">Kỳ trước chưa có số liệu</span>;
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${up ? 'text-emerald-600' : 'text-rose-600'}`}>
      <Icon className="w-3.5 h-3.5" aria-hidden />
      {up ? '+' : ''}{pct}%
      <span className="hidden sm:inline font-normal text-slate-400 ml-1">so với {days} ngày trước</span>
    </span>
  );
}

function StatTile({ icon: Icon, label, value, children, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`${cardCls} p-3 sm:p-4 text-left flex flex-col gap-1.5 ${onClick ? 'hover:border-indigo-300 transition-colors' : ''}`}>
      <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
        <span className="w-7 h-7 shrink-0 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center"><Icon className="w-4 h-4" /></span>
        {label}
      </div>
      <div className="text-lg sm:text-2xl font-semibold text-slate-900 leading-tight break-words">{value}</div>
      <div className="min-h-[18px]">{children}</div>
    </Tag>
  );
}

function Card({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`${cardCls} ${className}`}>
      <header className="px-4 pt-4 pb-2 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function LinkButton({ children, onClick }) {
  return (
    <button onClick={onClick} className="shrink-0 inline-flex items-center gap-0.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700">
      {children} <ChevronRight className="w-3.5 h-3.5" />
    </button>
  );
}

export default function OverviewPage({ onNavigate, onLogout, refreshSignal = 0 }) {
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useOverview(days, onLogout);

  // Có đơn mới (thông báo realtime) -> tải lại số liệu
  useEffect(() => {
    if (refreshSignal > 0) reload();
  }, [refreshSignal, reload]);

  if (!data) {
    return (
      <div className={`${cardCls} py-16 text-center text-sm ${error ? 'text-rose-500' : 'text-slate-400'}`}>
        {error || 'Đang tải số liệu...'}
      </div>
    );
  }

  const { revenue, orders, itemsSold, inventory, rating, dailyRevenue, topProducts } = data;
  const maxStatus = Math.max(...orders.byStatus.map((s) => s.count), 1);
  const maxSold = Math.max(...topProducts.map((p) => p.quantity), 1);
  const maxCategoryValue = Math.max(...inventory.byCategory.map((c) => c.value), 1);

  return (
    <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      {/* Bộ lọc kỳ báo cáo: áp dụng cho doanh thu, đơn hàng, đã bán, biểu đồ, top bán chạy */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Kỳ báo cáo">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              onClick={() => setDays(p.days)}
              aria-pressed={days === p.days}
              className={`h-8 px-3 rounded-md text-sm font-medium transition-colors ${
                days === p.days ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="text-sm text-slate-500">
          {fmtDate(data.from)} – {fmtDate(data.to)}
        </span>
        <button onClick={reload} title="Tải lại số liệu" aria-label="Tải lại số liệu" className="ml-auto h-8 w-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 flex items-center justify-center">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {error && <p className="text-sm text-rose-500">{error}</p>}

      {/* Thẻ số liệu chính */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatTile icon={Wallet} label="Doanh thu" value={formatVND(revenue.total)}>
          <Delta current={revenue.total} previous={revenue.previous} days={days} />
          <div className="text-xs text-slate-500 mt-0.5">Đã giao xong: {formatVND(revenue.delivered)}</div>
        </StatTile>
        <StatTile icon={ShoppingCart} label="Đơn hàng" value={fmtNumber(orders.total)} onClick={() => onNavigate?.('orders')}>
          <Delta current={orders.total} previous={orders.previous} days={days} />
          <div className={`text-xs mt-0.5 ${orders.pendingNow > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}>
            {orders.pendingNow > 0 ? `${orders.pendingNow} đơn đang chờ xử lý →` : 'Không có đơn chờ xử lý'}
          </div>
        </StatTile>
        <StatTile icon={PackageCheck} label="Sản phẩm đã bán" value={fmtNumber(itemsSold.total)}>
          <Delta current={itemsSold.total} previous={itemsSold.previous} days={days} />
          <div className="text-xs text-slate-500 mt-0.5">Không tính đơn đã hủy</div>
        </StatTile>
        <StatTile icon={Boxes} label="Tồn kho hiện tại" value={`${fmtNumber(inventory.units)} sp`} onClick={() => onNavigate?.('products')}>
          <div className="text-xs text-slate-500">Giá trị tồn: {formatVND(inventory.value)}</div>
          <div className="text-xs mt-0.5">
            <span className={inventory.outOfStock > 0 ? 'text-rose-600 font-semibold' : 'text-slate-500'}>{inventory.outOfStock} hết hàng</span>
            <span className="text-slate-300"> · </span>
            <span className={inventory.lowStock > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>{inventory.lowStock} sắp hết</span>
          </div>
        </StatTile>
      </div>

      {/* Doanh thu theo ngày + đơn theo trạng thái */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <Card title="Doanh thu theo ngày" subtitle="Tính các đơn không bị hủy, theo ngày đặt" className="xl:col-span-2 min-w-0">
          <div className="px-2 pb-3">
            <RevenueChart points={dailyRevenue} />
          </div>
        </Card>

        <Card title="Đơn hàng theo trạng thái" subtitle={`${fmtNumber(orders.total)} đơn trong ${days} ngày`} action={<LinkButton onClick={() => onNavigate?.('orders')}>Xem đơn</LinkButton>}>
          <ul className="px-4 pb-4 space-y-3">
            {orders.byStatus.map((s) => {
              const meta = ORDER_STATUS.find((x) => x.id === s.status);
              const Icon = meta?.icon;
              return (
                <li key={s.status}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      {Icon && <Icon className="w-4 h-4 text-slate-400" aria-hidden />}
                      {meta?.name || s.status}
                    </span>
                    <span className="font-semibold text-slate-900" style={{ fontVariantNumeric: 'tabular-nums' }}>{s.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${STATUS_BAR[s.status] || 'bg-slate-400'}`} style={{ width: `${(s.count / maxStatus) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mx-4 mb-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-sm text-slate-600">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden />
            Đánh giá trung bình
            <span className="ml-auto font-semibold text-slate-900">{rating.count ? `${rating.average.toFixed(1)} / 5` : '—'}</span>
            <span className="text-xs text-slate-400">({fmtNumber(rating.count)} lượt)</span>
          </div>
        </Card>
      </div>

      {/* Top bán chạy + cảnh báo tồn kho */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <Card title="Bán chạy nhất" subtitle={`Theo số lượng bán trong ${days} ngày`} className="xl:col-span-2 min-w-0">
          {topProducts.length === 0 ? (
            <p className="px-4 pb-6 text-sm text-slate-400">Chưa có đơn hàng nào trong kỳ này.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-y border-slate-100">
                  <tr>
                    <th className={`${thCls} w-8`}>#</th>
                    <th className={thCls}>Sản phẩm</th>
                    <th className={`${thCls} w-1/3 hidden sm:table-cell`}>Đã bán</th>
                    <th className={`${thCls} text-right`}>Doanh thu</th>
                    <th className={`${thCls} text-right hidden md:table-cell`}>Tồn kho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topProducts.map((p, i) => (
                    <tr key={p.productId || p.name}>
                      <td className={`${tdCls} text-slate-400`}>{i + 1}</td>
                      <td className={tdCls}>
                        <div className="flex items-center gap-2.5 min-w-0">
                          {p.img ? (
                            <img src={p.img} alt="" className="w-9 h-9 shrink-0 rounded-lg object-cover border border-slate-200 bg-slate-100" />
                          ) : (
                            <div className="w-9 h-9 shrink-0 rounded-lg bg-slate-100 border border-slate-200" />
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate max-w-[160px] sm:max-w-[260px]" title={p.name}>{p.name}</div>
                            <div className="text-xs text-slate-500 sm:hidden">Đã bán {fmtNumber(p.quantity)}</div>
                            {!p.productId && <div className="text-xs text-slate-400">Sản phẩm đã xóa</div>}
                          </div>
                        </div>
                      </td>
                      <td className={`${tdCls} hidden sm:table-cell`}>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(p.quantity / maxSold) * 100}%` }} />
                          </div>
                          <span className="w-8 text-right font-semibold text-slate-900" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtNumber(p.quantity)}</span>
                        </div>
                      </td>
                      <td className={`${tdCls} text-right whitespace-nowrap text-slate-700`}>{formatVND(p.revenue)}</td>
                      <td className={`${tdCls} text-right hidden md:table-cell`}>{p.stock == null ? '—' : <StockBadge stock={p.stock} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          title="Cần nhập thêm hàng"
          subtitle={`Hết hàng hoặc còn ≤ ${inventory.lowStockThreshold} sản phẩm`}
          action={<LinkButton onClick={() => onNavigate?.('products')}>Kho hàng</LinkButton>}
        >
          {inventory.lowStockProducts.length === 0 ? (
            <p className="px-4 pb-6 text-sm text-slate-400">Tất cả sản phẩm đều đủ hàng.</p>
          ) : (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {inventory.lowStockProducts.map((p) => (
                <li key={p.id} className="px-4 py-2.5 flex items-center gap-2.5">
                  <img src={p.img} alt="" className="w-9 h-9 shrink-0 rounded-lg object-cover border border-slate-200 bg-slate-100" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 truncate" title={p.name}>{p.name}</div>
                    <div className="text-xs text-slate-500">{categoryLabel(p.category)}</div>
                  </div>
                  <StockBadge stock={p.stock} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Tồn kho theo danh mục */}
      <Card title="Tồn kho theo danh mục" subtitle="Số liệu hiện tại · giá trị tồn = số lượng × giá bán">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-y border-slate-100">
              <tr>
                <th className={thCls}>Danh mục</th>
                <th className={`${thCls} text-right`}>Sản phẩm</th>
                <th className={`${thCls} text-right`}>Tồn kho</th>
                <th className={`${thCls} text-right`}>Giá trị tồn</th>
                <th className={`${thCls} w-1/4 hidden md:table-cell`}><span className="sr-only">Tỷ trọng</span></th>
                <th className={`${thCls} text-right hidden sm:table-cell`}>Hết hàng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {inventory.byCategory.map((c) => (
                <tr key={c.category}>
                  <td className={`${tdCls} font-medium text-slate-900 whitespace-nowrap`}>{categoryLabel(c.category)}</td>
                  <td className={`${tdCls} text-right text-slate-600`}>{fmtNumber(c.products)}</td>
                  <td className={`${tdCls} text-right text-slate-900`}>{fmtNumber(c.units)}</td>
                  <td className={`${tdCls} text-right text-slate-900 whitespace-nowrap`}>{formatVND(c.value)}</td>
                  <td className={`${tdCls} hidden md:table-cell`}>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden" title={`${Math.round((c.value / (inventory.value || 1)) * 100)}% giá trị tồn kho`}>
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(c.value / maxCategoryValue) * 100}%` }} />
                    </div>
                  </td>
                  <td className={`${tdCls} text-right hidden sm:table-cell ${c.outOfStock > 0 ? 'text-rose-600 font-semibold' : 'text-slate-400'}`}>{c.outOfStock}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-slate-200 font-semibold text-slate-900" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <tr>
                <td className={tdCls}>Tổng</td>
                <td className={`${tdCls} text-right`}>{fmtNumber(inventory.products)}</td>
                <td className={`${tdCls} text-right`}>{fmtNumber(inventory.units)}</td>
                <td className={`${tdCls} text-right whitespace-nowrap`}>{formatVND(inventory.value)}</td>
                <td className={`${tdCls} hidden md:table-cell`} />
                <td className={`${tdCls} text-right hidden sm:table-cell`}>{inventory.outOfStock}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}

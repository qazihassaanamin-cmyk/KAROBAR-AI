import { useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Boxes,
  CircleHelp,
  FileCheck,
  FlaskConical,
  Gauge,
  GitCompareArrows,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  buildShopOverview,
  type DateRangePreset,
  type ProductPerformanceRow,
  type ShopOverviewFilter,
} from '../domain/shopOverview'
import type { SharedBusinessData } from '../types/data'

const money = (minor: number | null | undefined) =>
  minor === null || minor === undefined
    ? 'Unavailable'
    : new Intl.NumberFormat('en-PK', {
      style: 'currency',
      currency: 'PKR',
      maximumFractionDigits: 0,
    }).format(minor / 100)

const shortDate = (iso: string) => {
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return iso
  return new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(parsed)
}

const formatDelta = (percent: number | null, invertPolarity = false) => {
  if (percent === null || !Number.isFinite(percent)) return null
  const rounded = Math.round(percent * 10) / 10
  const sign = rounded > 0 ? '+' : ''
  const isPositive = invertPolarity ? rounded <= 0 : rounded >= 0
  return {
    text: `${sign}${rounded.toFixed(1)}% vs prior`,
    tone: rounded === 0 ? 'neutral' : isPositive ? 'positive' : 'negative',
  }
}

const datePresets: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'today', label: 'Today (snapshot)' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'mtd', label: 'Month to date' },
  { id: 'prev_month', label: 'Previous month' },
  { id: 'all', label: 'All recorded' },
  { id: 'custom', label: 'Custom range' },
]

type RankingMode = 'units' | 'revenue' | 'contribution'

function SalesProfitTrendChart({
  points,
}: {
  points: ReturnType<typeof buildShopOverview>['trend']
}) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)

  const hasActivity = points.some((point) => point.netSalesMinor > 0 || point.grossProfitMinor !== 0)
  if (!points.length || !hasActivity) {
    return (
      <p className="command-empty-copy">
        No non-cancelled orders fall inside this date and filter selection. Adjust the date range or record an order in Sales &amp; Inventory.
      </p>
    )
  }

  const width = 680
  const height = 220
  const pad = { top: 18, right: 16, bottom: 30, left: 16 }
  const maxVal = Math.max(
    1,
    ...points.map((point) => Math.max(point.netSalesMinor, point.grossProfitMinor)),
  )
  const minVal = Math.min(0, ...points.map((point) => point.grossProfitMinor))
  const range = Math.max(maxVal - minVal, 1)
  const innerWidth = width - pad.left - pad.right
  const innerHeight = height - pad.top - pad.bottom

  const xPos = (index: number) =>
    points.length === 1
      ? pad.left + innerWidth / 2
      : pad.left + (index / (points.length - 1)) * innerWidth
  const yPos = (value: number) => pad.top + ((maxVal - value) / range) * innerHeight
  const zeroY = yPos(0)

  const salesPath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${xPos(index)} ${yPos(point.netSalesMinor)}`)
    .join(' ')
  const profitPath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${xPos(index)} ${yPos(point.grossProfitMinor)}`)
    .join(' ')

  const activeIndex = selectedIndex !== null && selectedIndex < points.length
    ? selectedIndex
    : points.reduce((bestIdx, point, idx) => (point.netSalesMinor >= points[bestIdx].netSalesMinor ? idx : bestIdx), 0)
  const activePoint = points[activeIndex]

  const labelIndices = points.length <= 4
    ? points.map((_, idx) => idx)
    : [0, Math.floor((points.length - 1) / 2), points.length - 1]

  return (
    <>
      <div className="trend-chart-wrap">
        <svg
          className="trend-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Daily net sales and gross profit trend"
        >
          <line x1={pad.left} x2={width - pad.right} y1={zeroY} y2={zeroY} className="cash-chart-zero" />
          <path d={salesPath} fill="none" stroke="#14533c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d={profitPath} fill="none" stroke="#5b8a72" strokeWidth="2.2" strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" />
          {points.map((point, index) => (
            <g key={point.date}>
              <circle
                cx={xPos(index)}
                cy={yPos(point.netSalesMinor)}
                r={index === activeIndex ? 5 : 3}
                fill={index === activeIndex ? '#14533c' : '#ffffff'}
                stroke="#14533c"
                strokeWidth="2"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setSelectedIndex(index)}
                onClick={() => setSelectedIndex(index)}
              />
            </g>
          ))}
          {labelIndices.map((idx) => (
            <text
              key={points[idx].date}
              x={xPos(idx)}
              y={height - 8}
              textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
              className="cash-chart-label"
            >
              {shortDate(points[idx].date)}
            </text>
          ))}
        </svg>
      </div>

      <div className="chart-legend">
        <span><i />Net sales</span>
        <span><i className="legend-base" />Gross profit</span>
        <button
          type="button"
          className="text-button"
          style={{ marginLeft: 'auto' }}
          onClick={() => setShowTable((current) => !current)}
        >
          {showTable ? 'Hide daily table' : 'View daily table'}
        </button>
      </div>

      {activePoint && (
        <div className="trend-tooltip" aria-live="polite">
          <span>Day: <strong>{shortDate(activePoint.date)}</strong></span>
          <span>Net sales: <strong>{money(activePoint.netSalesMinor)}</strong></span>
          <span>Gross profit: <strong>{money(activePoint.grossProfitMinor)}</strong></span>
          <span>Orders / units: <strong>{activePoint.orderCount} / {activePoint.unitsSold}</strong></span>
        </div>
      )}

      {showTable && (
        <div className="responsive-table">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="num-col">Orders</th>
                <th className="num-col">Units</th>
                <th className="num-col">Net sales</th>
                <th className="num-col">Gross profit</th>
              </tr>
            </thead>
            <tbody>
              {points.filter((point) => point.orderCount > 0 || point.netSalesMinor !== 0).map((point) => (
                <tr key={point.date}>
                  <td>{point.date}</td>
                  <td className="num-col">{point.orderCount}</td>
                  <td className="num-col">{point.unitsSold}</td>
                  <td className="num-col">{money(point.netSalesMinor)}</td>
                  <td className="num-col">{money(point.grossProfitMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

export default function CommandCentre({ data }: { data: SharedBusinessData | null }) {
  const [filter, setFilter] = useState<ShopOverviewFilter>({
    preset: '30d',
    channel: 'all',
    productId: 'all',
    comparePrevious: true,
  })
  const [dashboardView, setDashboardView] = useState<'overview' | 'stock' | 'activity'>('overview')
  const [rankingMode, setRankingMode] = useState<RankingMode>('units')
  const [mixMode, setMixMode] = useState<'channel' | 'category'>('channel')
  const overview = useMemo(() => (data ? buildShopOverview(data, filter) : null), [data, filter])

  if (!overview || !overview.hasBusiness) {
    return (
      <section className="command-centre-empty" aria-label="Shop Overview">
        <CircleHelp size={20} />
        <div>
          <strong>Shop Overview is waiting for a business workspace.</strong>
          <p>Create your business above, restore a JSON backup, or load the labelled sample workspace to inspect sales, gross profit, stock alerts, cash flow and reconciliation.</p>
        </div>
      </section>
    )
  }

  const { kpis, deltas, commandSummary, stockHealth } = overview
  const readiness = commandSummary.readiness
  const lowBalanceDate = commandSummary.cashFlow?.firstLowBalanceDate
  const upcoming = commandSummary.upcomingEvents
  const lowestComponent = readiness?.components
    .filter((component) => component.score !== null)
    .sort((left, right) => (left.score ?? 0) - (right.score ?? 0))[0]

  const rankedProducts: ProductPerformanceRow[] =
    rankingMode === 'units'
      ? overview.topByUnits
      : rankingMode === 'revenue'
        ? overview.topByRevenue
        : overview.topByContribution

  const netSalesDelta = deltas ? formatDelta(deltas.netSales.changePercent) : null
  const grossDelta = kpis.costCoveragePercent === 100 && deltas ? formatDelta(deltas.grossProfit.changePercent) : null
  const contribDelta = kpis.costCoveragePercent === 100 && deltas ? formatDelta(deltas.contribution.changePercent) : null
  const ordersDelta = deltas ? formatDelta(deltas.orderCount.changePercent) : null
  const aovDelta = deltas ? formatDelta(deltas.averageOrderValue.changePercent) : null
  const returnsDelta = deltas ? formatDelta(deltas.returns.changePercent, true) : null

  return (
    <section className="shop-overview" aria-labelledby="shop-overview-title">
      {/* Toolbar: Context, Date Range, Channel & Product Filters, Quick Actions */}
      <div className="overview-toolbar">
        <div className="overview-toolbar-title">
          <span className="section-kicker">SHOP OVERVIEW</span>
          <h2 id="shop-overview-title">{overview.businessName} · {overview.window.label}</h2>
          <p>
            Window: {overview.window.startDate} to {overview.window.endDate} ({overview.window.dayCount} day{overview.window.dayCount === 1 ? '' : 's'}) · Snapshot {overview.snapshotDate}
          </p>
        </div>

        <div className="overview-filters">
          <label className="overview-filter-field">
            Date range
            <select
              value={filter.preset}
              onChange={(event) => setFilter((current) => ({ ...current, preset: event.target.value as DateRangePreset }))}
            >
              {datePresets.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>

          {filter.preset === 'custom' && (
            <>
              <label className="overview-filter-field">
                From
                <input
                  type="date"
                  value={filter.customStart ?? overview.window.startDate}
                  onChange={(event) => setFilter((current) => ({ ...current, customStart: event.target.value }))}
                />
              </label>
              <label className="overview-filter-field">
                To
                <input
                  type="date"
                  value={filter.customEnd ?? overview.window.endDate}
                  onChange={(event) => setFilter((current) => ({ ...current, customEnd: event.target.value }))}
                />
              </label>
            </>
          )}

          <label className="overview-filter-field">
            Channel
            <select
              value={filter.channel ?? 'all'}
              onChange={(event) => setFilter((current) => ({ ...current, channel: event.target.value }))}
            >
              {overview.availableChannels.map((entry) => (
                <option key={entry.value} value={entry.value}>{entry.label}</option>
              ))}
            </select>
          </label>

          <label className="overview-filter-field">
            Product / SKU
            <select
              value={filter.productId ?? 'all'}
              onChange={(event) => setFilter((current) => ({ ...current, productId: event.target.value }))}
            >
              <option value="all">All products</option>
              {data?.products.map((product) => (
                <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>
              ))}
            </select>
          </label>

          <label className="overview-filter-field">
            Category
            <select
              value={filter.category ?? 'all'}
              onChange={(event) => setFilter((current) => ({ ...current, category: event.target.value }))}
            >
              {overview.availableCategories.map((entry) => (
                <option key={entry.value} value={entry.value}>{entry.label}</option>
              ))}
            </select>
          </label>

          <label className="compare-toggle">
            <input
              type="checkbox"
              checked={Boolean(filter.comparePrevious)}
              onChange={(event) => setFilter((current) => ({ ...current, comparePrevious: event.target.checked }))}
            />
            Compare prior
          </label>
        </div>
      </div>

      {/* Row 1: Business Performance KPIs */}
      <nav className="workflow-nav dashboard-views" aria-label="Dashboard views">{([{ key: 'overview', label: 'Overview' }, { key: 'stock', label: 'Products & stock' }, { key: 'activity', label: 'Attention & activity' }] as const).map((view) => <button type="button" key={view.key} aria-pressed={dashboardView === view.key} onClick={() => setDashboardView(view.key)}>{view.label}</button>)}</nav>
      <div className="kpi-grid" aria-label="Business performance metrics" hidden={dashboardView !== 'overview'}>
        <NavLink className="kpi-card" to="/sales-inventory">
          <div className="kpi-card-head">
            <span>Net sales</span>
            <ShoppingBag size={16} />
          </div>
          <strong className="kpi-value">{money(kpis.netSalesMinor)}</strong>
          <div className="kpi-meta">
            {netSalesDelta && <span className={`kpi-delta ${netSalesDelta.tone}`}>{netSalesDelta.text}</span>}
            <span>Gross {money(kpis.grossMerchandiseSalesMinor)} · Disc {money(kpis.discountsMinor)}</span>
          </div>
        </NavLink>

        <NavLink className="kpi-card" to="/profitability">
          <div className="kpi-card-head">
            <span>Gross profit</span>
            <TrendingUp size={16} />
          </div>
          <strong className="kpi-value">
            {kpis.orderCount > 0 && kpis.costCoveragePercent === 100 ? money(kpis.grossProfitMinor) : 'Unavailable'}
          </strong>
          <div className="kpi-meta">
            {grossDelta && <span className={`kpi-delta ${grossDelta.tone}`}>{grossDelta.text}</span>}
            <span>
              {kpis.costCoveragePercent !== 100 ? 'Missing cost evidence' : kpis.grossMarginPercent !== null ? `${kpis.grossMarginPercent.toFixed(1)}% margin` : 'No sales in range'}
              {kpis.costCoveragePercent !== null ? ` · ${kpis.costCoveragePercent.toFixed(0)}% costed` : ''}
            </span>
          </div>
        </NavLink>

        <NavLink className="kpi-card" to="/profitability">
          <div className="kpi-card-head">
            <span>{kpis.operatingProfitMinor !== null ? 'Operating profit' : 'Contribution'}</span>
            <FlaskConical size={16} />
          </div>
          <strong className="kpi-value">
            {kpis.orderCount > 0 && kpis.costCoveragePercent === 100
              ? money(kpis.operatingProfitMinor !== null ? kpis.operatingProfitMinor : kpis.contributionMinor)
              : 'Unavailable'}
          </strong>
          <div className="kpi-meta">
            {contribDelta && <span className={`kpi-delta ${contribDelta.tone}`}>{contribDelta.text}</span>}
            <span>
              {kpis.operatingProfitMinor !== null
                ? `After ${money(kpis.fixedExpensesMinor)} fixed${kpis.damagedWriteOffMinor > 0 ? ` & ${money(kpis.damagedWriteOffMinor)} write-off` : ''}`
                : kpis.contributionMarginPercent !== null
                  ? `${kpis.contributionMarginPercent.toFixed(1)}% contribution margin`
                  : 'Contribution after variable costs'}
            </span>
          </div>
        </NavLink>

        <NavLink className="kpi-card" to="/sales-inventory">
          <div className="kpi-card-head">
            <span>Orders &amp; units</span>
            <PackageCheck size={16} />
          </div>
          <strong className="kpi-value">{kpis.orderCount} · {kpis.netUnitsSold}u</strong>
          <div className="kpi-meta">
            {ordersDelta && <span className={`kpi-delta ${ordersDelta.tone}`}>{ordersDelta.text}</span>}
            <span>{kpis.grossUnitsSold} sold{kpis.returnedUnits > 0 ? ` · ${kpis.returnedUnits} returned` : ''}</span>
          </div>
        </NavLink>

        <NavLink className="kpi-card" to="/sales-inventory">
          <div className="kpi-card-head">
            <span>Average order value</span>
            <BarChart3 size={16} />
          </div>
          <strong className="kpi-value">{money(kpis.averageOrderValueMinor)}</strong>
          <div className="kpi-meta">
            {aovDelta && <span className={`kpi-delta ${aovDelta.tone}`}>{aovDelta.text}</span>}
            <span>Net sales ÷ non-cancelled orders</span>
          </div>
        </NavLink>

        <NavLink className="kpi-card" to="/sales-inventory">
          <div className="kpi-card-head">
            <span>Returns &amp; write-offs</span>
            <RotateCcw size={16} />
          </div>
          <strong className="kpi-value">{money(kpis.returnsMinor)}</strong>
          <div className="kpi-meta">
            {returnsDelta && <span className={`kpi-delta ${returnsDelta.tone}`}>{returnsDelta.text}</span>}
            <span>{kpis.returnedUnits} sellable · {money(kpis.damagedWriteOffMinor)} damaged loss</span>
          </div>
        </NavLink>
      </div>

      {/* Main Charts: Sales & Profit Trend + Channel Mix */}
      <div className="overview-charts-grid" hidden={dashboardView !== "overview"}>
        <section className="overview-panel" aria-labelledby="trend-chart-title">
          <div className="overview-panel-header">
            <div>
              <span className="section-kicker">DAILY PERFORMANCE</span>
              <h3 id="trend-chart-title">Sales &amp; gross profit trend</h3>
            </div>
            <span className="overview-panel-sub">{kpis.profitBasisLabel}</span>
          </div>
          <SalesProfitTrendChart points={overview.trend} />
        </section>

        <section className="overview-panel" aria-labelledby="channel-mix-title">
          <div className="overview-panel-header">
            <div>
              <span className="section-kicker">SALES MIX</span>
              <h3 id="channel-mix-title">Sales by {mixMode}</h3>
            </div>
            <div className="pill-tabs mix-tabs" aria-label="Sales mix dimension">
              <button type="button" className={mixMode === 'channel' ? 'pill-tab active' : 'pill-tab'} aria-pressed={mixMode === 'channel'} onClick={() => setMixMode('channel')}>Channel</button>
              <button type="button" className={mixMode === 'category' ? 'pill-tab active' : 'pill-tab'} aria-pressed={mixMode === 'category'} onClick={() => setMixMode('category')}>Category</button>
            </div>
          </div>
          {(mixMode === 'channel' ? overview.channels : overview.categories).length ? (
            <div className="channel-bar-list">
              {(mixMode === 'channel' ? overview.channels : overview.categories).map((entry) => (
                <div className="channel-bar-row" key={`${mixMode}-${entry.label}`}>
                  <div className="channel-bar-top">
                    <span>{entry.label}</span>
                    <strong>{money(entry.netSalesMinor)} ({entry.sharePercent.toFixed(1)}%)</strong>
                  </div>
                  <div className="channel-bar-track">
                    <div className="channel-bar-fill" style={{ width: `${Math.min(100, Math.max(0, entry.sharePercent))}%` }} />
                  </div>
                  <span className="channel-bar-meta">{entry.orderCount} order(s) · {entry.unitsSold} unit(s)</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="command-empty-copy">No {mixMode === 'channel' ? 'channel' : 'category'} sales in the selected period.</p>
          )}
        </section>
      </div>

      {/* Analytics Row: Top Products (Separate Rankings) + Stock Health */}
      <div className="overview-analytics-grid" hidden={dashboardView !== "stock"}>
        <section className="overview-panel" aria-labelledby="top-products-title">
          <div className="overview-panel-header">
            <div>
              <span className="section-kicker">PRODUCT RANKINGS</span>
              <h3 id="top-products-title">Top products &amp; SKUs</h3>
            </div>
            <div className="pill-tabs" role="tablist" aria-label="Product ranking metric">
              <button
                type="button"
                role="tab"
                aria-selected={rankingMode === 'units'}
                className={rankingMode === 'units' ? 'pill-tab active' : 'pill-tab'}
                onClick={() => setRankingMode('units')}
              >
                By units
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rankingMode === 'revenue'}
                className={rankingMode === 'revenue' ? 'pill-tab active' : 'pill-tab'}
                onClick={() => setRankingMode('revenue')}
              >
                By revenue
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rankingMode === 'contribution'}
                className={rankingMode === 'contribution' ? 'pill-tab active' : 'pill-tab'}
                onClick={() => setRankingMode('contribution')}
              >
                By total contribution
              </button>
            </div>
          </div>

          {overview.highestUnitContribution && (
            <div className="unit-margin-callout">
              <span>
                Highest contribution per unit: <strong>{overview.highestUnitContribution.name}</strong> ({overview.highestUnitContribution.sku})
              </span>
              <strong>{money(overview.highestUnitContribution.unitContributionMinor)} / unit</strong>
            </div>
          )}

          {rankedProducts.length ? (
            <div className="responsive-table">
              <table>
                <thead>
                  <tr>
                    <th>Product / SKU</th>
                    <th className="num-col">Units</th>
                    <th className="num-col">Net sales</th>
                    <th className="num-col">Total contrib.</th>
                    <th className="num-col">Contrib. / unit</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedProducts.slice(0, 8).map((row) => (
                    <tr key={row.productId}>
                      <td>
                        <NavLink to="/sales-inventory" style={{ textDecoration: 'none' }}>
                          <strong>{row.name}</strong> <span>({row.sku})</span>
                        </NavLink>
                      </td>
                      <td className="num-col">{row.unitsSold}</td>
                      <td className="num-col">{money(row.netRevenueMinor)}</td>
                      <td className="num-col">{money(row.totalContributionMinor)}</td>
                      <td className="num-col">{money(row.unitContributionMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="command-empty-copy">No product sales recorded in this date window yet.</p>
          )}
        </section>

        <section className="overview-panel" aria-labelledby="stock-health-title">
          <div className="overview-panel-header">
            <div>
              <span className="section-kicker">INVENTORY HEALTH</span>
              <h3 id="stock-health-title">Stock &amp; reorder alerts</h3>
            </div>
            <NavLink className="command-text-link" to="/sales-inventory" style={{ marginTop: 0 }}>
              Manage stock <ArrowUpRight size={14} />
            </NavLink>
          </div>

          <div className="stock-summary-strip">
            <div className="stock-stat-box">
              <span>Sellable stock units</span>
              <strong>{stockHealth.totalSellableUnits}</strong>
            </div>
            <div className="stock-stat-box">
              <span>Stock value (purchase cost)</span>
              <strong>{money(stockHealth.totalStockValueMinor)}</strong>
            </div>
            <div className="stock-stat-box">
              <span>At/below reorder level</span>
              <strong>{stockHealth.lowStockItems.length}</strong>
            </div>
            <div className="stock-stat-box">
              <span>Out of stock / 14d risk</span>
              <strong>{stockHealth.outOfStockCount} / {stockHealth.stockoutRiskCount}</strong>
            </div>
          </div>

          {stockHealth.lowStockItems.length ? (
            <div className="responsive-table">
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th className="num-col">On hand</th>
                    <th className="num-col">Reorder</th>
                    <th className="num-col">Est. cover</th>
                  </tr>
                </thead>
                <tbody>
                  {stockHealth.lowStockItems.map((item) => (
                    <tr key={item.variantId ?? item.productId}>
                      <td><strong>{item.name}</strong> ({item.sku})</td>
                      <td className="num-col">{item.physicalStock}</td>
                      <td className="num-col">{item.reorderLevel}</td>
                      <td className="num-col">{item.daysOfCover !== null ? `${item.daysOfCover}d` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="command-empty-copy">
              {stockHealth.totalActiveProducts > 0
                ? 'All active SKUs are above their configured reorder thresholds.'
                : 'Add products in Sales & Inventory to monitor stock levels and reorder alerts.'}
            </p>
          )}
        </section>
      </div>

      {/* Connected Financial Strip */}
      <div className="command-metric-grid">
        <NavLink className="command-metric" to="/cash-flow">
          <span><Wallet size={16} />30-day forecast close</span>
          <strong>{commandSummary.cashFlow ? money(commandSummary.cashFlow.closingMinor) : 'Unavailable'}</strong>
          <small>
            {commandSummary.cashFlow
              ? `Starts with ${money(commandSummary.cashFlow.openingMinor)} actual opening cash`
              : 'Record opening cash in Cash Flow Radar'}
          </small>
          <ArrowUpRight size={15} />
        </NavLink>

        <NavLink className="command-metric" to="/settlements">
          <span><GitCompareArrows size={16} />Settlement difference</span>
          <strong>{commandSummary.settlement ? money(commandSummary.settlement.totalDifferenceMinor) : 'Unavailable'}</strong>
          <small>
            {commandSummary.settlement
              ? `${commandSummary.settlement.openIssueCount} open issue(s) · expected minus bank`
              : 'No courier or bank settlements yet'}
          </small>
          <ArrowUpRight size={15} />
        </NavLink>

        <NavLink className="command-metric" to="/khata">
          <span><BookOpen size={16} />Receivables &amp; payables</span>
          <strong>{money(overview.receivablesAging.totalOutstandingMinor)}</strong>
          <small>
            Receivable ({money(overview.receivablesOverdueMinor)} overdue) · Payables {money(overview.payablesAging.totalOutstandingMinor)}
          </small>
          <ArrowUpRight size={15} />
        </NavLink>

        <NavLink className="command-metric" to="/karobar-score">
          <span><Gauge size={16} />Karobar Score</span>
          <strong>{readiness?.score === null || readiness?.score === undefined ? 'Unavailable' : `${readiness.score} / 100`}</strong>
          <small>
            {readiness
              ? `${readiness.validCategoryCount} of 5 categories · internal readiness index`
              : 'Unavailable until workspace records exist'}
          </small>
          <ArrowUpRight size={15} />
        </NavLink>
      </div>

      {/* Operational Panels */}
      <div className="command-detail-grid" hidden={dashboardView !== "activity"}>
        <section className="command-panel" aria-labelledby="attention-title">
          <div className="command-panel-heading">
            <span className="section-kicker">ATTENTION &amp; CONTROLS</span>
            <h3 id="attention-title">What needs attention</h3>
          </div>
          <ul className="command-attention-list">
            {commandSummary.settlement && commandSummary.settlement.openIssueCount > 0 && (
              <li>
                <AlertTriangle size={16} />
                <span>
                  <strong>{commandSummary.settlement.openIssueCount} unresolved settlement issue(s)</strong>
                  <small>
                    Courier deduction {money(commandSummary.settlement.unexpectedCourierDeductionMinor)} · Bank pending {money(commandSummary.settlement.bankOutstandingMinor)}
                  </small>
                </span>
                <NavLink to="/settlements" aria-label="Review settlements"><ArrowUpRight size={15} /></NavLink>
              </li>
            )}
            {stockHealth.lowStockItems.map((product) => (
              <li key={product.variantId ?? product.productId}>
                <Boxes size={16} />
                <span>
                  <strong>{product.name} ({product.sku}): low stock</strong>
                  <small>
                    {product.physicalStock} on hand vs reorder {product.reorderLevel}
                    {product.daysOfCover !== null ? ` · est. ${product.daysOfCover} days cover` : ''}
                  </small>
                </span>
                <NavLink to="/sales-inventory" aria-label={`Review stock for ${product.name}`}><ArrowUpRight size={15} /></NavLink>
              </li>
            ))}
            {lowBalanceDate && (
              <li>
                <Wallet size={16} />
                <span>
                  <strong>Cash forecast hits buffer threshold</strong>
                  <small>First recorded forecast date: {lowBalanceDate}</small>
                </span>
                <NavLink to="/cash-flow" aria-label="Review cash-flow forecast"><ArrowUpRight size={15} /></NavLink>
              </li>
            )}
            {overview.receivablesOverdueMinor > 0 && (
              <li>
                <BookOpen size={16} />
                <span>
                  <strong>Overdue customer receivables: {money(overview.receivablesOverdueMinor)}</strong>
                  <small>Inspect overdue invoices and customer Khata aging.</small>
                </span>
                <NavLink to="/khata" aria-label="Review Khata aging"><ArrowUpRight size={15} /></NavLink>
              </li>
            )}
            {(overview.documentQueue.needsReview > 0 || overview.documentQueue.flagged > 0) && (
              <li>
                <FileCheck size={16} />
                <span>
                  <strong>{overview.documentQueue.needsReview + overview.documentQueue.flagged} document(s) pending verification</strong>
                  <small>{overview.documentQueue.needsReview} needs review · {overview.documentQueue.flagged} flagged</small>
                </span>
                <NavLink to="/documents" aria-label="Review documents"><ArrowUpRight size={15} /></NavLink>
              </li>
            )}
            {commandSummary.fxTrace.pendingBankCreditCount > 0 && (
              <li>
                <ArrowLeftRight size={16} />
                <span>
                  <strong>{commandSummary.fxTrace.pendingBankCreditCount} FX invoice(s) awaiting bank credit</strong>
                  <small>Realized rate remains unavailable until bank credit is recorded.</small>
                </span>
                <NavLink to="/fxtrace" aria-label="Inspect FXTRACE"><ArrowUpRight size={15} /></NavLink>
              </li>
            )}
            {lowestComponent && (
              <li>
                <Gauge size={16} />
                <span>
                  <strong>Lowest readiness area: {lowestComponent.label}</strong>
                  <small>{Math.round(lowestComponent.score ?? 0)}/100 · {lowestComponent.improvement}</small>
                </span>
                <NavLink to="/karobar-score" aria-label="Review readiness score"><ArrowUpRight size={15} /></NavLink>
              </li>
            )}
            {(!commandSummary.settlement || commandSummary.settlement.openIssueCount === 0) &&
              stockHealth.lowStockItems.length === 0 &&
              !lowBalanceDate &&
              overview.receivablesOverdueMinor === 0 &&
              overview.documentQueue.needsReview === 0 &&
              overview.documentQueue.flagged === 0 &&
              commandSummary.fxTrace.pendingBankCreditCount === 0 &&
              !lowestComponent && (
              <li className="command-no-items">
                <CircleHelp size={16} />
                <span>
                  <strong>No urgent review items right now.</strong>
                  <small>Operational alerts appear here when stock, settlements, cash buffer, or receipts need action.</small>
                </span>
              </li>
            )}
          </ul>
        </section>

        <section className="command-panel" aria-labelledby="upcoming-title">
          <div className="command-panel-heading">
            <span className="section-kicker">SCHEDULED CASH MOVEMENTS</span>
            <h3 id="upcoming-title">Upcoming receipts &amp; obligations</h3>
          </div>
          {upcoming.length ? (
            <ul className="command-event-list">
              {upcoming.map((event) => (
                <li key={event.id}>
                  <span className={event.kind === 'incoming' ? 'command-event-kind incoming' : 'command-event-kind outgoing'}>
                    {event.kind === 'incoming' ? <ArrowDownToLine size={15} /> : <ArrowUpRight size={15} />}
                  </span>
                  <span className="command-event-copy">
                    <strong>{event.label}</strong>
                    <small>{event.date} · {event.certainty}</small>
                  </span>
                  <strong className="command-event-amount">{money(event.amountMinor)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="command-empty-copy">
              {commandSummary.cashFlow
                ? 'No future cash events are recorded in the 30-day forecast.'
                : 'Upcoming movements are unavailable until an actual opening balance is recorded.'}
            </p>
          )}
          <NavLink className="command-text-link" to="/cash-flow">
            Inspect cash-flow forecast <ArrowUpRight size={14} />
          </NavLink>
        </section>

        <section className="command-panel" aria-labelledby="fx-docs-title">
          <div className="command-panel-heading">
            <span className="section-kicker">FOREIGN TRADE &amp; VERIFICATION</span>
            <h3 id="fx-docs-title">FXTRACE &amp; receipt queue</h3>
          </div>
          <div className="command-fx-summary">
            <div>
              <strong>{commandSummary.fxTrace.invoiceCount}</strong>
              <span>tracked FX invoice(s) ({commandSummary.fxTrace.pendingBankCreditCount} pending credit)</span>
            </div>
            <div>
              <strong>{overview.documentQueue.total}</strong>
              <span>document(s) ({overview.documentQueue.verified} verified · {overview.documentQueue.needsReview} review)</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <NavLink className="command-text-link" to="/fxtrace">Inspect FXTRACE <ArrowUpRight size={14} /></NavLink>
            <NavLink className="command-text-link" to="/documents">Inspect Documents <ArrowUpRight size={14} /></NavLink>
          </div>
        </section>

        <section className="command-panel" aria-labelledby="activity-title">
          <div className="command-panel-heading">
            <span className="section-kicker">AUDIT &amp; MOVEMENTS</span>
            <h3 id="activity-title">Recent operational activity</h3>
          </div>
          {overview.recentActivity.length ? (
            <ul className="command-event-list">
              {overview.recentActivity.map((item) => (
                <li key={item.id}>
                  <span className="command-event-copy">
                    <strong>{item.title}</strong>
                    <small>{item.at.slice(0, 10)} · {item.detail}</small>
                  </span>
                  <NavLink to={item.path} aria-label={item.title} style={{ marginLeft: 'auto', color: 'var(--accent)' }}>
                    <ArrowUpRight size={15} />
                  </NavLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="command-empty-copy">Recent stock movements, imports, match audits, and verified documents appear here.</p>
          )}
        </section>
      </div>

      <section className="command-copilot" aria-labelledby="copilot-title" hidden={dashboardView !== "activity"}>
        <div className="command-copilot-icon"><CircleHelp size={20} /></div>
        <div className="command-copilot-content">
          <div className="command-panel-heading"><span className="section-kicker">OPTIONAL GENERAL + WORKSPACE ASSISTANT</span><h3 id="copilot-title">Ask KAROBAR</h3></div>
          <p>Ask general questions or explore this shop’s verified calculations. Follow-ups share context; any generated business draft is validated and previewed before you approve saving it.</p>
          <button type="button" className="button-primary" onClick={() => window.dispatchEvent(new Event('karobar:open-assistant'))}>Open Ask KAROBAR</button>
          <p className="copilot-privacy-note">No raw financial files or contact details are sent. The assistant has no live web search and cannot perform postings or operational actions.</p>
        </div>
      </section>

      <p className="command-disclaimer">
        Summaries use only records saved in this browser. Forecasts are projections; order amounts are not confirmed bank receipts; Karobar Score is not an official credit score or lending decision.
      </p>
    </section>
  )
}


import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { AlertCircle, BarChart3, ChevronDown, ChevronUp, Info, Package, Users, X } from 'lucide-react'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData } from '../services/database'
import {
  DEFAULT_PRODUCT_SEGMENT_CONFIG,
  DEFAULT_RFM_CONFIG,
  RFM_SEGMENT_LABELS,
  calculateShopAnalytics,
  type AnalyticsDatePreset,
  type CustomerRfmRow,
  type ProductAnalyticsRow,
  type ProductSegmentConfig,
  type RfmConfig,
  type RfmSegmentId,
  type ShopAnalyticsFilter,
} from '../domain/shopAnalytics'
import { rupeesToMinor } from '../domain/sales'
import type { SharedBusinessData } from '../types/data'

type MainTab = 'sales' | 'rfm' | 'products' | 'inventory_suppliers'
type BreakdownTab = 'byChannel' | 'byLocation' | 'byStaff' | 'byCategory' | 'byProduct' | 'bySku'
type ProductViewTab =
  | 'abc_revenue'
  | 'abc_contribution'
  | 'xyz'
  | 'fast_moving'
  | 'slow_moving'
  | 'high_return'
  | 'low_margin'
  | 'aged_stock'
  | 'dead_stock'
  | 'stockout_risk'

const formatMoney = (minor: number | null | undefined) =>
  minor === null || minor === undefined
    ? 'Unavailable'
    : `PKR ${(minor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`

const formatPercent = (value: number | null | undefined) =>
  value === null || value === undefined ? 'Unavailable' : `${value.toFixed(1)}%`

const formatDays = (value: number | null | undefined) =>
  value === null || value === undefined ? 'Unavailable' : `${value}d`

function rfmBadgeClass(segment: RfmSegmentId): string {
  if (segment === 'champions_vip') return 'analytics-badge analytics-badge-positive'
  if (segment === 'loyal' || segment === 'potential_loyalist') return 'analytics-badge analytics-badge-accent'
  if (segment === 'new') return 'analytics-badge analytics-badge-neutral'
  if (segment === 'at_risk') return 'analytics-badge analytics-badge-warning'
  if (segment === 'dormant') return 'analytics-badge analytics-badge-danger'
  return 'analytics-badge analytics-badge-muted'
}

function abcBadgeClass(cls: string): string {
  if (cls === 'A') return 'analytics-badge analytics-badge-positive'
  if (cls === 'B') return 'analytics-badge analytics-badge-accent'
  if (cls === 'C') return 'analytics-badge analytics-badge-neutral'
  return 'analytics-badge analytics-badge-muted'
}

function xyzBadgeClass(cls: string): string {
  if (cls === 'X') return 'analytics-badge analytics-badge-positive'
  if (cls === 'Y') return 'analytics-badge analytics-badge-warning'
  if (cls === 'Z') return 'analytics-badge analytics-badge-danger'
  return 'analytics-badge analytics-badge-muted'
}

export default function AnalyticsPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [mainTab, setMainTab] = useState<MainTab>('sales')
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('byChannel')
  const [productView, setProductView] = useState<ProductViewTab>('abc_revenue')
  const [rfmFilterSegment, setRfmFilterSegment] = useState<RfmSegmentId | 'all'>('all')
  const [showRfmSettings, setShowRfmSettings] = useState(false)
  const [showProductSettings, setShowProductSettings] = useState(false)

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRfmRow | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<ProductAnalyticsRow | null>(null)

  const [filter, setFilter] = useState<ShopAnalyticsFilter>({
    preset: '90d',
    channel: 'all',
    locationId: 'all',
    staffId: 'all',
    category: 'all',
    productId: 'all',
  })

  const [rfmConfig, setRfmConfig] = useState<RfmConfig>(DEFAULT_RFM_CONFIG)
  const [productConfig, setProductConfig] = useState<ProductSegmentConfig>(DEFAULT_PRODUCT_SEGMENT_CONFIG)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const snapshot = await getAllBusinessData()
        if (active) {
          setData(snapshot)
          setLoadError('')
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load workspace data.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    const refresh = () => { void load() }
    void load()
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  const analytics = useMemo(() => {
    if (!data) return null
    return calculateShopAnalytics(data, filter, rfmConfig, productConfig)
  }, [data, filter, rfmConfig, productConfig])

  const filteredRfmRows = useMemo(() => {
    if (!analytics) return []
    if (rfmFilterSegment === 'all') return analytics.rfm.rows
    return analytics.rfm.rows.filter((row) => row.segment === rfmFilterSegment)
  }, [analytics, rfmFilterSegment])

  const activeProductRows = useMemo(() => {
    if (!analytics) return []
    const p = analytics.products
    switch (productView) {
      case 'abc_revenue': return p.abcByRevenue
      case 'abc_contribution': return p.abcByContribution
      case 'xyz': return p.xyzRows
      case 'fast_moving': return p.fastMoving
      case 'slow_moving': return p.slowMoving
      case 'high_return': return p.highReturn
      case 'low_margin': return p.lowMargin
      case 'aged_stock': return p.agedStock
      case 'dead_stock': return p.deadStock
      case 'stockout_risk': return p.stockoutRisk
    }
  }, [analytics, productView])

  const activeDefinition = useMemo(() => {
    if (!analytics) return null
    return analytics.products.definitions.find((def) => def.id === productView) ?? null
  }, [analytics, productView])

  const updateRfmNumber = (key: keyof RfmConfig, raw: string, isMoney = false) => {
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || parsed < 0) return
    setRfmConfig((prev) => ({
      ...prev,
      [key]: isMoney ? rupeesToMinor(parsed) : Math.round(parsed),
    }))
  }

  const updateProductNumber = (key: keyof ProductSegmentConfig, raw: string) => {
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || parsed < 0) return
    setProductConfig((prev) => ({ ...prev, [key]: parsed }))
  }

  if (loading) {
    return (
      <div className="page-content">
        <section className="workspace-state-card" role="status" aria-live="polite">
          <span className="workspace-state-indicator" />
          <div><strong>Calculating shop analytics</strong><p>Reading saved orders, customers, variants, returns, and purchase receipts…</p></div>
        </section>
      </div>
    )
  }

  if (loadError || !data || !analytics) {
    return (
      <div className="page-content">
        <section className="workspace-state-card workspace-state-error" role="alert">
          <AlertCircle size={18} />
          <div><strong>Analytics unavailable</strong><p>{loadError || 'Workspace data could not be loaded.'}</p></div>
        </section>
      </div>
    )
  }

  const isEmpty = !analytics.hasBusiness || (data.orders.length === 0 && data.products.length === 0 && data.customers.length === 0)

  const breakdownTabs: Array<{ id: BreakdownTab; label: string }> = [
    { id: 'byChannel', label: 'Channel' },
    { id: 'byLocation', label: 'Location' },
    { id: 'byStaff', label: 'Staff' },
    { id: 'byCategory', label: 'Category' },
    { id: 'byProduct', label: 'Product' },
    { id: 'bySku', label: 'SKU / Variant' },
  ]

  const breakdownRows = analytics.salesBreakdowns[breakdownTab]

  return (
    <div className="page-content analytics-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />BUSINESS ANALYTICS</div>
          <h1>Analytics &amp; Segmentation</h1>
          <p className="page-description">
            Customer RFM, product ABC/XYZ, velocity, stock cover, dead stock, and supplier performance calculated deterministically from saved business records.
          </p>
        </div>
        <span className="preview-badge"><BarChart3 size={14} /> {analytics.window.startDate} → {analytics.window.endDate}</span>
      </div>

      {isEmpty ? (
        <section className="analytics-card analytics-empty">
          <BarChart3 size={28} strokeWidth={1.6} />
          <h2>No records to analyse yet</h2>
          <p>Create your workspace and record products, customers, completed sales, or purchase receipts to see real segments and analytics. No fake segments or placeholder counts are shown.</p>
          <div className="analytics-empty-actions">
            <NavLink className="button-primary" to="/">Go to Shop Overview</NavLink>
            <NavLink className="secondary-button" to="/catalogue">Add Products</NavLink>
            <NavLink className="secondary-button" to="/pos">Open POS</NavLink>
          </div>
        </section>
      ) : (
        <>
          <section className="overview-toolbar" aria-label="Analytics filters">
            <div className="overview-filters">
              <label className="overview-filter-field">Period
                <select
                  value={filter.preset}
                  onChange={(event) => {
                    const nextPreset = event.target.value as AnalyticsDatePreset
                    setFilter((prev) => ({
                      ...prev,
                      preset: nextPreset,
                      ...(nextPreset === 'custom'
                        ? {
                          customStart: prev.customStart ?? analytics.window.startDate,
                          customEnd: prev.customEnd ?? analytics.window.endDate,
                        }
                        : {}),
                    }))
                  }}
                >
                  <option value="90d">Last 90 days (RFM default)</option>
                  <option value="30d">Last 30 days</option>
                  <option value="7d">Last 7 days</option>
                  <option value="mtd">Month to date</option>
                  <option value="prev_month">Previous month</option>
                  <option value="all">All recorded history</option>
                  <option value="custom">Custom range</option>
                </select>
              </label>

              {filter.preset === 'custom' && (
                <>
                  <label className="overview-filter-field">Start date
                    <input
                      type="date"
                      value={filter.customStart ?? analytics.window.startDate}
                      onChange={(event) => setFilter((prev) => ({ ...prev, customStart: event.target.value }))}
                    />
                  </label>
                  <label className="overview-filter-field">End date
                    <input
                      type="date"
                      value={filter.customEnd ?? analytics.window.endDate}
                      onChange={(event) => setFilter((prev) => ({ ...prev, customEnd: event.target.value }))}
                    />
                  </label>
                </>
              )}

              <label className="overview-filter-field">Channel
                <select value={filter.channel ?? 'all'} onChange={(event) => setFilter((prev) => ({ ...prev, channel: event.target.value }))}>
                  {analytics.availableFilters.channels.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="overview-filter-field">Location
                <select value={filter.locationId ?? 'all'} onChange={(event) => setFilter((prev) => ({ ...prev, locationId: event.target.value }))}>
                  {analytics.availableFilters.locations.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="overview-filter-field">Staff
                <select value={filter.staffId ?? 'all'} onChange={(event) => setFilter((prev) => ({ ...prev, staffId: event.target.value }))}>
                  {analytics.availableFilters.staff.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="overview-filter-field">Category
                <select value={filter.category ?? 'all'} onChange={(event) => setFilter((prev) => ({ ...prev, category: event.target.value }))}>
                  {analytics.availableFilters.categories.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="overview-filter-field">Product
                <select value={filter.productId ?? 'all'} onChange={(event) => setFilter((prev) => ({ ...prev, productId: event.target.value }))}>
                  {analytics.availableFilters.products.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="analytics-filter-meta">
              <span>Window: <strong>{analytics.window.label}</strong> ({analytics.window.dayCount} days ending {analytics.window.endDate})</span>
              <span>Completed orders: <strong>{analytics.totals.completedOrderCount}</strong> · Excluded draft/cancelled/failed: <strong>{analytics.totals.excludedOrderCount}</strong></span>
              <span>Cost coverage: <strong>{formatPercent(analytics.totals.costCoveragePercent)}</strong></span>
            </div>
          </section>

          <div className="analytics-main-tabs" role="tablist" aria-label="Analytics sections">
            <button role="tab" aria-selected={mainTab === 'sales'} className={`pill-tab${mainTab === 'sales' ? ' pill-tab-active' : ''}`} type="button" onClick={() => setMainTab('sales')}>
              <BarChart3 size={15} /> Sales Breakdowns
            </button>
            <button role="tab" aria-selected={mainTab === 'rfm'} className={`pill-tab${mainTab === 'rfm' ? ' pill-tab-active' : ''}`} type="button" onClick={() => setMainTab('rfm')}>
              <Users size={15} /> Customer RFM
            </button>
            <button role="tab" aria-selected={mainTab === 'products'} className={`pill-tab${mainTab === 'products' ? ' pill-tab-active' : ''}`} type="button" onClick={() => setMainTab('products')}>
              <Package size={15} /> Product Segments
            </button>
            <button role="tab" aria-selected={mainTab === 'inventory_suppliers'} className={`pill-tab${mainTab === 'inventory_suppliers' ? ' pill-tab-active' : ''}`} type="button" onClick={() => setMainTab('inventory_suppliers')}>
              <Package size={15} /> Inventory &amp; Suppliers
            </button>
          </div>

          {mainTab === 'sales' && (
            <section className="analytics-section">
              <div className="analytics-kpi-grid">
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Net Sales</span>
                  <strong className="analytics-kpi-value">{formatMoney(analytics.totals.netSalesMinor)}</strong>
                  <small>Gross {formatMoney(analytics.totals.grossRevenueMinor)} − disc {formatMoney(analytics.totals.discountsMinor)} − returns {formatMoney(analytics.totals.returnsMinor)}</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Average Order Value (AOV)</span>
                  <strong className="analytics-kpi-value">{formatMoney(analytics.totals.averageOrderValueMinor)}</strong>
                  <small>{analytics.totals.completedOrderCount} completed order(s) · {analytics.totals.netUnitsSold} net units</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">New vs. Returning Buyers</span>
                  <strong className="analytics-kpi-value">{analytics.totals.newBuyersCount} / {analytics.totals.returningBuyersCount}</strong>
                  <small>{analytics.totals.activeBuyersCount} active named buyer(s) in window</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Repeat Purchase Rate</span>
                  <strong className="analytics-kpi-value">{formatPercent(analytics.totals.repeatPurchaseRatePercent)}</strong>
                  <small>Buyers with ≥2 completed orders ÷ active buyers</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Sell-Through Rate</span>
                  <strong className="analytics-kpi-value">{formatPercent(analytics.totals.sellThroughPercent)}</strong>
                  <small>Net units sold ÷ (net units sold + ending available)</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Contribution</span>
                  <strong className="analytics-kpi-value">{formatMoney(analytics.totals.contributionMinor)}</strong>
                  <small>Net sales − COGS − recorded variable/courier costs</small>
                </article>
              </div>

              <div className="analytics-card">
                <div className="analytics-card-header">
                  <div>
                    <h2>Sales Breakdown</h2>
                    <p className="analytics-muted">Completed orders net of line discounts, allocated order discounts, and linked returns.</p>
                  </div>
                  <div className="mix-tabs" role="tablist" aria-label="Breakdown dimension">
                    {breakdownTabs.map((tab) => (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={breakdownTab === tab.id}
                        type="button"
                        className={`pill-tab${breakdownTab === tab.id ? ' pill-tab-active' : ''}`}
                        onClick={() => setBreakdownTab(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {breakdownRows.length === 0 ? (
                  <p className="analytics-empty-inline">No completed sales match the current filters.</p>
                ) : (
                  <div className="analytics-breakdown-layout">
                    <div className="responsive-table">
                    <table className="analytics-table">
                      <thead>
                        <tr>
                          <th>Dimension</th>
                          <th className="num">Orders</th>
                          <th className="num">Net Units</th>
                          <th className="num">Discounts</th>
                          <th className="num">Returns</th>
                          <th className="num">Net Sales</th>
                          <th className="num">Share</th>
                          <th className="num">AOV</th>
                          <th className="num">Contribution</th>
                        </tr>
                      </thead>
                      <tbody>
                        {breakdownRows.map((row) => (
                          <tr key={row.key}>
                            <td>
                              <strong>{row.label}</strong>
                              {row.sublabel && <div className="analytics-sublabel">{row.sublabel}</div>}
                            </td>
                            <td className="num">{row.orderCount}</td>
                            <td className="num">{row.netUnitsSold}</td>
                            <td className="num">{formatMoney(row.discountsMinor)}</td>
                            <td className="num">{formatMoney(row.returnsMinor)}</td>
                            <td className="num"><strong>{formatMoney(row.netSalesMinor)}</strong></td>
                            <td className="num">{formatPercent(row.sharePercent)}</td>
                            <td className="num">{formatMoney(row.averageOrderValueMinor)}</td>
                            <td className="num">{formatMoney(row.contributionMinor)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <aside className="analytics-breakdown-chart" aria-label="Net sales visual breakdown">
                    <h3>Net sales by {breakdownTabs.find((tab) => tab.id === breakdownTab)?.label.toLowerCase()}</h3>
                    {[...breakdownRows].sort((a, b) => Math.abs(b.netSalesMinor) - Math.abs(a.netSalesMinor)).slice(0, 8).map((row) => <div key={row.key} className="analytics-chart-row"><div><span>{row.label}</span><strong>{formatMoney(row.netSalesMinor)}</strong></div><div className="analytics-chart-track"><span className={row.netSalesMinor < 0 ? "negative" : ""} style={{ width: `${Math.abs(row.netSalesMinor) / Math.max(1, ...breakdownRows.map((entry) => Math.abs(entry.netSalesMinor))) * 100}%` }} /></div></div>)}
                    {breakdownRows.length > 8 && <small>Top 8 by absolute net sales; full breakdown in the table.</small>}
                  </aside>
                  </div>
                )}
              </div>
            </section>
          )}

          {mainTab === 'rfm' && (
            <section className="analytics-section">
              <div className="analytics-info-banner">
                <Info size={16} />
                <div>
                  <strong>Formula &amp; Rules:</strong> {analytics.rfm.formula}
                  <div className="analytics-sublabel">{analytics.rfm.dataNote}</div>
                </div>
              </div>

              <div className="analytics-card">
                <button
                  type="button"
                  className="analytics-toggle-header"
                  onClick={() => setShowRfmSettings((prev) => !prev)}
                  aria-expanded={showRfmSettings}
                >
                  <span><strong>Configure RFM Thresholds</strong> (transparent cutoffs used for scoring)</span>
                  {showRfmSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {showRfmSettings && (
                  <div className="analytics-config-grid">
                    <label>VIP max recency (days)<input type="number" min={1} value={rfmConfig.recencyVipMaxDays} onChange={(e) => updateRfmNumber('recencyVipMaxDays', e.target.value)} /></label>
                    <label>Active max recency (days)<input type="number" min={1} value={rfmConfig.recencyActiveMaxDays} onChange={(e) => updateRfmNumber('recencyActiveMaxDays', e.target.value)} /></label>
                    <label>At-Risk min recency (days)<input type="number" min={1} value={rfmConfig.recencyAtRiskMinDays} onChange={(e) => updateRfmNumber('recencyAtRiskMinDays', e.target.value)} /></label>
                    <label>VIP min orders<input type="number" min={1} value={rfmConfig.vipMinOrders} onChange={(e) => updateRfmNumber('vipMinOrders', e.target.value)} /></label>
                    <label>Repeat min orders<input type="number" min={1} value={rfmConfig.minRepeatOrders} onChange={(e) => updateRfmNumber('minRepeatOrders', e.target.value)} /></label>
                    <label>VIP min spend (PKR)<input type="number" min={0} value={rfmConfig.vipMinSpendMinor / 100} onChange={(e) => updateRfmNumber('vipMinSpendMinor', e.target.value, true)} /></label>
                    <label>Loyal min spend (PKR)<input type="number" min={0} value={rfmConfig.loyalMinSpendMinor / 100} onChange={(e) => updateRfmNumber('loyalMinSpendMinor', e.target.value, true)} /></label>
                    <label>Min historical orders for At Risk<input type="number" min={2} value={rfmConfig.atRiskMinHistoricalOrders} onChange={(e) => updateRfmNumber('atRiskMinHistoricalOrders', e.target.value)} /></label>
                    <label>New customer window (days)<input type="number" min={1} value={rfmConfig.newCustomerMaxDaysSinceFirstOrder} onChange={(e) => updateRfmNumber('newCustomerMaxDaysSinceFirstOrder', e.target.value)} /></label>
                    <button type="button" className="secondary-button" onClick={() => setRfmConfig(DEFAULT_RFM_CONFIG)}>Reset Defaults</button>
                  </div>
                )}
              </div>

              <div className="analytics-segment-pills">
                <button
                  type="button"
                  className={`analytics-segment-pill${rfmFilterSegment === 'all' ? ' is-active' : ''}`}
                  onClick={() => setRfmFilterSegment('all')}
                >
                  <span>All Customers</span>
                  <strong>{analytics.rfm.rows.length}</strong>
                </button>
                {analytics.rfm.segmentCounts.map((seg) => (
                  <button
                    key={seg.segment}
                    type="button"
                    className={`analytics-segment-pill${rfmFilterSegment === seg.segment ? ' is-active' : ''}`}
                    onClick={() => setRfmFilterSegment(seg.segment)}
                  >
                    <span>{seg.label}</span>
                    <strong>{seg.count}</strong>
                    <small>{formatMoney(seg.netSpendMinor)}</small>
                  </button>
                ))}
              </div>

              {analytics.rfm.unassignedOrderCount > 0 && (
                <div className="analytics-note-strip">
                  Walk-in / unassigned POS orders excluded from named RFM rows: <strong>{analytics.rfm.unassignedOrderCount}</strong> order(s) totaling <strong>{formatMoney(analytics.rfm.unassignedNetSalesMinor)}</strong> net.
                </div>
              )}

              <div className="analytics-card">
                <div className="analytics-card-header">
                  <div>
                    <h2>Customer Segmentation ({rfmFilterSegment === 'all' ? 'All' : RFM_SEGMENT_LABELS[rfmFilterSegment]})</h2>
                    <p className="analytics-muted">Click any customer row to inspect exact RFM scores, formula, orders, and returns.</p>
                  </div>
                </div>
                {filteredRfmRows.length === 0 ? (
                  <p className="analytics-empty-inline">No customers in this segment for the selected window and filters.</p>
                ) : (
                  <div className="responsive-table">
                    <table className="analytics-table">
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th>Marketing Segment</th>
                          <th>R-F-M</th>
                          <th className="num">Recency</th>
                          <th className="num">Orders (Win / Life)</th>
                          <th className="num">Net Spend</th>
                          <th className="num">Khata Balance (Separate)</th>
                          <th className="num">Overdue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRfmRows.map((row) => (
                          <tr key={row.customerId} className="analytics-clickable-row" onClick={() => setSelectedCustomer(row)}>
                            <td>
                              <strong>{row.displayName}</strong>
                              {row.phone && <div className="analytics-sublabel">{row.phone}</div>}
                            </td>
                            <td>
                              <span className={rfmBadgeClass(row.segment)}>{row.segmentLabel}</span>
                              <div className="analytics-sublabel">{row.reason}</div>
                            </td>
                            <td className="mono">{row.rfmCode}</td>
                            <td className="num">{row.recencyDays === null ? 'Never' : `${row.recencyDays}d`}</td>
                            <td className="num">{row.ordersInPeriod} / {row.lifetimeOrders}</td>
                            <td className="num"><strong>{formatMoney(row.netSpendInPeriodMinor)}</strong></td>
                            <td className="num">{formatMoney(row.balanceOutstandingMinor)}</td>
                            <td className="num">{row.overdueBalanceMinor > 0 ? <span className="analytics-text-danger">{formatMoney(row.overdueBalanceMinor)}</span> : formatMoney(0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {mainTab === 'products' && (
            <section className="analytics-section">
              <div className="analytics-card">
                <button
                  type="button"
                  className="analytics-toggle-header"
                  onClick={() => setShowProductSettings((prev) => !prev)}
                  aria-expanded={showProductSettings}
                >
                  <span><strong>Configure Product Segmentation Thresholds</strong></span>
                  {showProductSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {showProductSettings && (
                  <div className="analytics-config-grid">
                    <label>ABC A band (%)<input type="number" min={1} max={99} value={productConfig.abcABandPercent} onChange={(e) => updateProductNumber('abcABandPercent', e.target.value)} /></label>
                    <label>ABC B cumulative (%)<input type="number" min={2} max={100} value={productConfig.abcBBandPercent} onChange={(e) => updateProductNumber('abcBBandPercent', e.target.value)} /></label>
                    <label>XYZ min comparable weeks<input type="number" min={2} value={productConfig.xyzMinComparableWeeks} onChange={(e) => updateProductNumber('xyzMinComparableWeeks', e.target.value)} /></label>
                    <label>Fast-moving (units/wk ≥)<input type="number" min={0} step="0.5" value={productConfig.fastMovingMinUnitsPerWeek} onChange={(e) => updateProductNumber('fastMovingMinUnitsPerWeek', e.target.value)} /></label>
                    <label>Slow-moving (units/wk ≤)<input type="number" min={0} step="0.5" value={productConfig.slowMovingMaxUnitsPerWeek} onChange={(e) => updateProductNumber('slowMovingMaxUnitsPerWeek', e.target.value)} /></label>
                    <label>High-return rate (%)<input type="number" min={0} max={100} value={productConfig.highReturnRateMinPercent} onChange={(e) => updateProductNumber('highReturnRateMinPercent', e.target.value)} /></label>
                    <label>Low-margin threshold (%)<input type="number" min={0} max={100} value={productConfig.lowMarginMaxPercent} onChange={(e) => updateProductNumber('lowMarginMaxPercent', e.target.value)} /></label>
                    <label>Aged stock (days ≥)<input type="number" min={1} value={productConfig.agedStockMinDays} onChange={(e) => updateProductNumber('agedStockMinDays', e.target.value)} /></label>
                    <label>Lead time (days)<input type="number" min={0} value={productConfig.stockoutLeadTimeDays} onChange={(e) => updateProductNumber('stockoutLeadTimeDays', e.target.value)} /></label>
                    <label>Safety buffer (days)<input type="number" min={0} value={productConfig.stockoutSafetyBufferDays} onChange={(e) => updateProductNumber('stockoutSafetyBufferDays', e.target.value)} /></label>
                    <button type="button" className="secondary-button" onClick={() => setProductConfig(DEFAULT_PRODUCT_SEGMENT_CONFIG)}>Reset Defaults</button>
                  </div>
                )}
              </div>

              <div className="analytics-segment-pills">
                {analytics.products.definitions.map((def) => (
                  <button
                    key={def.id}
                    type="button"
                    className={`analytics-segment-pill${productView === def.id ? ' is-active' : ''}`}
                    onClick={() => setProductView(def.id as ProductViewTab)}
                  >
                    <span>{def.title}</span>
                    <strong>{def.count}</strong>
                  </button>
                ))}
              </div>

              {activeDefinition && (
                <div className="analytics-info-banner">
                  <Info size={16} />
                  <div>
                    <strong>{activeDefinition.title}</strong> · {activeDefinition.periodLabel}
                    <div>Formula: {activeDefinition.formula}</div>
                    <div className="analytics-sublabel">Basis: {activeDefinition.basisLabel}</div>
                  </div>
                </div>
              )}

              {productView === 'xyz' && analytics.products.xyzStatus === 'insufficient_history' && (
                <div className="analytics-warning-banner" role="status">
                  <AlertCircle size={16} />
                  <span>{analytics.products.xyzStatusMessage}</span>
                </div>
              )}

              <div className="analytics-card">
                {activeProductRows.length === 0 ? (
                  <p className="analytics-empty-inline">No variants match this segment for the selected window and filters.</p>
                ) : (
                  <div className="responsive-table">
                    <table className="analytics-table">
                      <thead>
                        <tr>
                          <th>SKU / Variant</th>
                          <th>ABC Rev</th>
                          <th>ABC Contrib</th>
                          <th>XYZ</th>
                          <th className="num">Net Units</th>
                          <th className="num">Net Revenue</th>
                          <th className="num">Contribution</th>
                          <th className="num">Margin</th>
                          <th className="num">Return %</th>
                          <th className="num">Avail / Cover</th>
                          <th className="num">Stock Age</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeProductRows.map((row) => (
                          <tr key={row.entityId} className="analytics-clickable-row" onClick={() => setSelectedProduct(row)}>
                            <td>
                              <strong>{row.sku}</strong>
                              <div className="analytics-sublabel">{row.productName} · {row.variantName}{row.isLegacyFallback ? ' (legacy)' : ''}</div>
                            </td>
                            <td>
                              <span className={abcBadgeClass(row.abcRevenueClass)}>{row.abcRevenueClass}</span>
                              {row.abcRevenueCumulativePercent !== null && <div className="analytics-sublabel">{row.abcRevenueCumulativePercent}% cum.</div>}
                            </td>
                            <td>
                              <span className={abcBadgeClass(row.abcContributionClass)}>{row.abcContributionClass}</span>
                              {row.abcContributionCumulativePercent !== null && <div className="analytics-sublabel">{row.abcContributionCumulativePercent}% cum.</div>}
                            </td>
                            <td>
                              <span className={xyzBadgeClass(row.xyzClass)}>
                                {row.xyzClass === 'insufficient_history' ? 'Insufficient' : row.xyzClass === 'no_demand' ? 'No Demand' : row.xyzClass}
                              </span>
                              {row.xyzCv !== null && <div className="analytics-sublabel">CV {row.xyzCv}</div>}
                            </td>
                            <td className="num">{row.netUnitsSold}</td>
                            <td className="num">{formatMoney(row.netRevenueMinor)}</td>
                            <td className="num">{formatMoney(row.contributionMinor)}</td>
                            <td className="num">{formatPercent(row.contributionMarginPercent)}</td>
                            <td className="num">{formatPercent(row.returnRatePercent)}</td>
                            <td className="num">
                              {row.available} / {formatDays(row.daysOfInventoryRemaining)}
                              {row.stockoutRiskReason && <div className="analytics-sublabel analytics-text-danger">Risk</div>}
                            </td>
                            <td className="num">{row.stockAgeDays === null ? 'Unknown' : `${row.stockAgeDays}d`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {mainTab === 'inventory_suppliers' && (
            <section className="analytics-section">
              <div className="analytics-kpi-grid">
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Sellable Stock Value</span>
                  <strong className="analytics-kpi-value">{formatMoney(analytics.products.totals.sellableStockValueMinor)}</strong>
                  <small>{analytics.products.totals.sellableUnits} available unit(s) (onHand − reserved)</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Total On-Hand Stock Value</span>
                  <strong className="analytics-kpi-value">{formatMoney(analytics.products.totals.totalOnHandValueMinor)}</strong>
                  <small>{analytics.products.totals.reservedUnits} reserved unit(s) included in on-hand</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Quarantined / Damaged Value</span>
                  <strong className="analytics-kpi-value">{formatMoney(analytics.products.totals.quarantinedStockValueMinor)}</strong>
                  <small>{analytics.products.totals.quarantinedUnits} quarantined unit(s) kept separate from sellable</small>
                </article>
                <article className="analytics-kpi-card">
                  <span className="analytics-kpi-label">Dead Stock Value</span>
                  <strong className="analytics-kpi-value">{formatMoney(analytics.products.totals.deadStockValueMinor)}</strong>
                  <small>{analytics.products.deadStock.length} active SKU(s) with on-hand &gt; 0 and 0 sales</small>
                </article>
              </div>

              <div className="analytics-card">
                <div className="analytics-card-header">
                  <div>
                    <h2>Inventory Velocity, Sell-Through &amp; Cover</h2>
                    <p className="analytics-muted">Sell-through = net units sold ÷ (net units sold + ending available). Days remaining = available ÷ daily velocity.</p>
                  </div>
                </div>
                {analytics.products.rows.length === 0 ? (
                  <p className="analytics-empty-inline">No products or variants found.</p>
                ) : (
                  <div className="responsive-table">
                    <table className="analytics-table">
                      <thead>
                        <tr>
                          <th>SKU / Variant</th>
                          <th className="num">On Hand</th>
                          <th className="num">Available</th>
                          <th className="num">Quarantined</th>
                          <th className="num">Sellable Value</th>
                          <th className="num">Sell-Through</th>
                          <th className="num">Days Remaining</th>
                          <th className="num">Age</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.products.rows.map((row) => (
                          <tr key={row.entityId} className="analytics-clickable-row" onClick={() => setSelectedProduct(row)}>
                            <td>
                              <strong>{row.sku}</strong>
                              <div className="analytics-sublabel">{row.productName} · {row.variantName}</div>
                            </td>
                            <td className="num">{row.onHand}</td>
                            <td className="num">{row.available}</td>
                            <td className="num">{row.damagedQuarantined}</td>
                            <td className="num">{formatMoney(row.sellableStockValueMinor)}</td>
                            <td className="num">{formatPercent(row.sellThroughPercent)}</td>
                            <td className="num">{formatDays(row.daysOfInventoryRemaining)}</td>
                            <td className="num">{row.stockAgeDays === null ? 'Unknown' : `${row.stockAgeDays}d`}</td>
                            <td>
                              {row.isDeadStock && <span className="analytics-badge analytics-badge-warning">Dead stock</span>}
                              {row.isStockoutRisk && <span className="analytics-badge analytics-badge-danger">Stockout risk</span>}
                              {!row.isDeadStock && !row.isStockoutRisk && <span className="analytics-badge analytics-badge-neutral">{row.velocityClass.replace(/_/g, ' ')}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="analytics-card">
                <div className="analytics-card-header">
                  <div>
                    <h2>Supplier Performance</h2>
                    <p className="analytics-muted">{analytics.suppliers.formulaNote}</p>
                  </div>
                </div>
                {analytics.suppliers.rows.length === 0 ? (
                  <p className="analytics-empty-inline">No suppliers recorded yet.</p>
                ) : (
                  <div className="responsive-table">
                    <table className="analytics-table">
                      <thead>
                        <tr>
                          <th>Supplier</th>
                          <th className="num">POs / GRNs</th>
                          <th className="num">Ordered / Good</th>
                          <th className="num">Fill Rate</th>
                          <th className="num">Damaged %</th>
                          <th className="num">On-Time %</th>
                          <th className="num">Avg Lead Time</th>
                          <th className="num">Returns</th>
                          <th className="num">Open Payable</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.suppliers.rows.map((sup) => (
                          <tr key={sup.supplierId}>
                            <td><strong>{sup.name}</strong></td>
                            <td className="num">{sup.purchaseOrderCount} / {sup.goodsReceiptCount}</td>
                            <td className="num">{sup.orderedUnits} / {sup.receivedGoodUnits}</td>
                            <td className="num">{formatPercent(sup.fillRatePercent)}</td>
                            <td className="num">{formatPercent(sup.damagedRatePercent)}</td>
                            <td className="num">
                              {formatPercent(sup.onTimeDeliveryRatePercent)}
                              {sup.onTimeSampleCount > 0 && <div className="analytics-sublabel">n={sup.onTimeSampleCount}</div>}
                            </td>
                            <td className="num">
                              {formatDays(sup.averageLeadTimeDays)}
                              {sup.leadTimeSampleCount > 0 && <div className="analytics-sublabel">n={sup.leadTimeSampleCount}</div>}
                            </td>
                            <td className="num">{sup.returnedUnits} u ({formatMoney(sup.returnCreditMinor)})</td>
                            <td className="num">{formatMoney(sup.openPayableMinor)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {selectedCustomer && (
        <div className="analytics-drawer-backdrop" role="dialog" aria-modal="true" aria-label={`Customer RFM detail for ${selectedCustomer.displayName}`} onClick={() => setSelectedCustomer(null)}>
          <aside className="analytics-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="analytics-drawer-header">
              <div>
                <span className="section-kicker">CUSTOMER DRILL-THROUGH</span>
                <h2>{selectedCustomer.displayName}</h2>
              </div>
              <button type="button" className="icon-button" aria-label="Close customer detail" onClick={() => setSelectedCustomer(null)}><X size={18} /></button>
            </div>
            <div className="analytics-drawer-body">
              <div className="analytics-drawer-row"><span>Marketing Segment</span><span className={rfmBadgeClass(selectedCustomer.segment)}>{selectedCustomer.segmentLabel}</span></div>
              <div className="analytics-drawer-row"><span>Reason</span><strong>{selectedCustomer.reason}</strong></div>
              <div className="analytics-drawer-row"><span>RFM Formula</span><span className="mono">{selectedCustomer.formula}</span></div>
              <div className="analytics-drawer-row"><span>RFM Score Code</span><strong className="mono">{selectedCustomer.rfmCode}</strong></div>
              <div className="analytics-drawer-row"><span>Gross / Discounts / Returns</span><span>{formatMoney(selectedCustomer.grossSpendInPeriodMinor)} / {formatMoney(selectedCustomer.discountsInPeriodMinor)} / {formatMoney(selectedCustomer.returnsInPeriodMinor)}</span></div>
              <div className="analytics-drawer-row"><span>Net Spend (Window)</span><strong>{formatMoney(selectedCustomer.netSpendInPeriodMinor)}</strong></div>
              <div className="analytics-drawer-row"><span>AOV</span><span>{formatMoney(selectedCustomer.averageOrderValueMinor)}</span></div>
              <hr />
              <div className="analytics-drawer-row"><span>Khata Balance (Separate)</span><strong>{formatMoney(selectedCustomer.balanceOutstandingMinor)}</strong></div>
              <div className="analytics-drawer-row"><span>Overdue Balance</span><strong className={selectedCustomer.overdueBalanceMinor > 0 ? 'analytics-text-danger' : ''}>{formatMoney(selectedCustomer.overdueBalanceMinor)}</strong></div>
              <hr />
              <div className="analytics-drawer-list">
                <strong>Linked Completed Orders ({selectedCustomer.orderIds.length})</strong>
                {selectedCustomer.orderIds.length === 0 ? <p className="analytics-muted">No completed orders in this window.</p> : <p className="mono">{selectedCustomer.orderIds.join(', ')}</p>}
              </div>
              <div className="analytics-drawer-list">
                <strong>Linked Returns ({selectedCustomer.returnIds.length})</strong>
                {selectedCustomer.returnIds.length === 0 ? <p className="analytics-muted">No linked SaleReturn records.</p> : <p className="mono">{selectedCustomer.returnIds.join(', ')}</p>}
              </div>
              <div className="analytics-drawer-actions">
                <NavLink className="secondary-button" to="/khata">Open Khata &amp; Aging</NavLink>
                <NavLink className="secondary-button" to="/sales-inventory">Open Orders</NavLink>
              </div>
            </div>
          </aside>
        </div>
      )}

      {selectedProduct && (
        <div className="analytics-drawer-backdrop" role="dialog" aria-modal="true" aria-label={`SKU analytics detail for ${selectedProduct.sku}`} onClick={() => setSelectedProduct(null)}>
          <aside className="analytics-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="analytics-drawer-header">
              <div>
                <span className="section-kicker">SKU DRILL-THROUGH</span>
                <h2>{selectedProduct.sku}</h2>
                <p className="analytics-muted">{selectedProduct.productName} · {selectedProduct.variantName}</p>
              </div>
              <button type="button" className="icon-button" aria-label="Close SKU detail" onClick={() => setSelectedProduct(null)}><X size={18} /></button>
            </div>
            <div className="analytics-drawer-body">
              <div className="analytics-drawer-row"><span>ABC (Net Revenue)</span><span className={abcBadgeClass(selectedProduct.abcRevenueClass)}>{selectedProduct.abcRevenueClass} ({selectedProduct.abcRevenueCumulativePercent ?? 'N/A'}%)</span></div>
              <div className="analytics-drawer-row"><span>ABC (Contribution)</span><span className={abcBadgeClass(selectedProduct.abcContributionClass)}>{selectedProduct.abcContributionClass} ({selectedProduct.abcContributionCumulativePercent ?? 'N/A'}%)</span></div>
              <div className="analytics-drawer-row"><span>XYZ Stability</span><span>{selectedProduct.xyzReason}</span></div>
              {selectedProduct.xyzWeeklyUnits.length > 0 && (
                <div className="analytics-drawer-list">
                  <strong>Comparable Weekly Net Units</strong>
                  <p className="mono">{selectedProduct.xyzWeeklyUnits.join(' · ')}</p>
                </div>
              )}
              <hr />
              <div className="analytics-drawer-row"><span>Gross / Returned / Net Units</span><span>{selectedProduct.grossUnitsSold} / {selectedProduct.returnedUnits} / <strong>{selectedProduct.netUnitsSold}</strong></span></div>
              <div className="analytics-drawer-row"><span>Net Revenue</span><strong>{formatMoney(selectedProduct.netRevenueMinor)}</strong></div>
              <div className="analytics-drawer-row"><span>Contribution</span><strong>{formatMoney(selectedProduct.contributionMinor)} ({formatPercent(selectedProduct.contributionMarginPercent)})</strong></div>
              <div className="analytics-drawer-row"><span>Complete Cost Data</span><span>{selectedProduct.hasCompleteCostData ? 'Yes' : 'Incomplete / Unavailable'}</span></div>
              <hr />
              <div className="analytics-drawer-row"><span>On Hand / Reserved / Available</span><span>{selectedProduct.onHand} / {selectedProduct.reserved} / <strong>{selectedProduct.available}</strong></span></div>
              <div className="analytics-drawer-row"><span>Quarantined / Awaiting Inspection</span><span>{selectedProduct.damagedQuarantined} / {selectedProduct.returnedAwaitingInspection}</span></div>
              <div className="analytics-drawer-row"><span>Sell-Through / Days Remaining</span><span>{formatPercent(selectedProduct.sellThroughPercent)} / {formatDays(selectedProduct.daysOfInventoryRemaining)}</span></div>
              <div className="analytics-drawer-row"><span>Last Received / Last Sold</span><span>{selectedProduct.lastReceivedDate ?? 'Unknown'} / {selectedProduct.lastSoldDate ?? 'None'}</span></div>
              {selectedProduct.stockoutRiskReason && <div className="analytics-drawer-row"><span>Stockout Risk Reason</span><strong className="analytics-text-danger">{selectedProduct.stockoutRiskReason}</strong></div>}
              <hr />
              <div className="analytics-drawer-list">
                <strong>Linked Orders ({selectedProduct.orderIds.length})</strong>
                <p className="mono">{selectedProduct.orderIds.length ? selectedProduct.orderIds.join(', ') : 'None'}</p>
              </div>
              <div className="analytics-drawer-list">
                <strong>Linked Returns ({selectedProduct.returnIds.length})</strong>
                <p className="mono">{selectedProduct.returnIds.length ? selectedProduct.returnIds.join(', ') : 'None'}</p>
              </div>
              <div className="analytics-drawer-list">
                <strong>Linked Receipts ({selectedProduct.receiptIds.length})</strong>
                <p className="mono">{selectedProduct.receiptIds.length ? selectedProduct.receiptIds.join(', ') : 'None'}</p>
              </div>
              <div className="analytics-drawer-actions">
                <NavLink className="secondary-button" to="/catalogue">Open Catalogue</NavLink>
                <NavLink className="secondary-button" to="/purchases">Open Purchases</NavLink>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}


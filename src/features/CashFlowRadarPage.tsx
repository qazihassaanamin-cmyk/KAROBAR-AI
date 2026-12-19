import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarClock, RotateCcw, Wallet } from 'lucide-react'
import { buildCashFlowForecast, createScenarioOverrides, getDefaultScenarioOverrides, getUpcomingEvents } from '../domain/cashFlow'
import type { CashFlowForecast, CashFlowScenarioOverrides, ForecastCertainty } from '../domain/cashFlow'
import { getAllBusinessData } from '../services/database'
import { setMinCashBuffer } from '../services/khataRepository'
import type { SharedBusinessData } from '../types/data'

const money = (minor: number) => new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(minor / 100)
const shortDate = (date: string) => new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const certaintyLabel: Record<ForecastCertainty, string> = { actual: 'Actual', expected: 'Expected', estimated: 'Estimated' }

function CashFlowChart({ forecast, comparison }: { forecast: CashFlowForecast; comparison?: CashFlowForecast }) {
  const width = 900
  const height = 220
  const padding = { top: 16, right: 18, bottom: 31, left: 18 }
  const values = [...forecast.days.map((day) => day.closingMinor), ...(comparison?.days.map((day) => day.closingMinor) ?? []), 0]
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = Math.max(max - min, 1)
  const last = Math.max(forecast.days.length - 1, 0)
  const ticks = [...new Set([0, Math.round(last / 3), Math.round(last * 2 / 3), last])]
  const x = (index: number) => padding.left + index / Math.max(last, 1) * (width - padding.left - padding.right)
  const y = (value: number) => padding.top + (max - value) / range * (height - padding.top - padding.bottom)
  const points = (series: CashFlowForecast) => series.days.map((day, index) => `${x(index)},${y(day.closingMinor)}`).join(' ')
  const zeroY = y(0)

  return (
    <div className="cash-chart-wrap">
      <svg className="cash-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Daily projected closing cash over ${forecast.days.length} days`}>
        <line x1={padding.left} x2={width - padding.right} y1={zeroY} y2={zeroY} className="cash-chart-zero" />
        {ticks.map((index) => <text key={index} x={x(index)} y={height - 8} textAnchor={index === 0 ? 'start' : index === last ? 'end' : 'middle'} className="cash-chart-label">{shortDate(forecast.days[index].date)}</text>)}
        {comparison && <polyline points={points(comparison)} className="cash-chart-base" />}
        <polyline points={points(forecast)} className="cash-chart-active" />
        <circle cx={x(0)} cy={y(forecast.openingMinor)} r="4" className="cash-chart-dot" />
        <circle cx={x(last)} cy={y(forecast.closingMinor)} r="4" className="cash-chart-dot" />
      </svg>
      <div className="chart-legend"><span><i className="legend-current" />Changed scenario</span>{comparison && <span><i className="legend-base" />Normal scenario</span>}<span className="chart-currency">PKR · closing balance</span></div>
    </div>
  )
}

function UpcomingList({ forecast, kind }: { forecast: CashFlowForecast; kind: 'incoming' | 'outgoing' }) {
  const events = getUpcomingEvents(forecast, kind)
  return events.length ? <div className="cash-upcoming-list">{events.map((event) => (
    <div className="cash-upcoming-row" key={event.id}>
      <span className={`cash-kind-icon ${kind}`}>{kind === 'incoming' ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />}</span>
      <span className="cash-event-copy"><strong>{event.label}</strong><small>{shortDate(event.date)} · <span className={`certainty ${event.certainty}`}>{certaintyLabel[event.certainty]}</span></small></span>
      <strong className={kind === 'incoming' ? 'cash-in' : 'cash-out'}>{kind === 'incoming' ? '+' : '−'}{money(event.amountMinor)}</strong>
    </div>
  ))}</div> : <p className="empty-copy">No {kind === 'incoming' ? 'receivables' : 'payments'} in this forecast window.</p>
}

function CashFlowRadarPage() {
  const [step, setStep] = useState(0)
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [overrides, setOverrides] = useState<CashFlowScenarioOverrides | null>(null)
  const [compare, setCompare] = useState(true)
  const [bufferInput, setBufferInput] = useState('')
  const [message, setMessage] = useState('')
  const [horizonDays, setHorizonDays] = useState<30 | 60 | 90>(30)

  useEffect(() => {
    let active = true
    void getAllBusinessData().then((businessData) => {
      if (!active) return
      setData(businessData)
      setOverrides(getDefaultScenarioOverrides(businessData))
      setBufferInput(String(Math.round((businessData.businessProfiles[0]?.minCashBufferMinor ?? 0) / 100)))
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Saved business data could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const startDate = data?.businessProfiles[0]?.snapshotDate
  const normal = useMemo(() => data ? buildCashFlowForecast(data, { startDate, horizonDays }) : null, [data, startDate, horizonDays])
  const changed = useMemo(() => data && overrides ? buildCashFlowForecast(data, { startDate, horizonDays, overrides }) : null, [data, overrides, startDate, horizonDays])

  if (loading) return <div className="page-content cash-flow-page"><p className="empty-copy">Loading the shared cash records…</p></div>
  if (error) return <div className="page-content cash-flow-page"><div className="data-status" role="alert"><AlertTriangle size={16} />{error}</div></div>
  if (!data || !normal || !changed || !overrides || !data.businessProfiles.length) return <div className="page-content cash-flow-page"><div className="cash-empty-state"><Wallet size={22} /><h2>Create a business workspace to start</h2><p>Cash Flow Radar uses your shared business records. Create a business from the Dashboard, then add opening cash and upcoming obligations.</p></div></div>

  const targetObligation = data.financialObligations.find((obligation) => obligation.id === overrides.obligationId)
  const firstWarning = changed.firstNegativeDate
    ? `Projected cash falls below zero on ${shortDate(changed.firstNegativeDate)}.`
    : changed.firstLowBalanceDate
      ? `Projected cash falls below the ${money(changed.lowBalanceThresholdMinor)} safety level on ${shortDate(changed.firstLowBalanceDate)}.`
      : 'Projected cash stays above the safety level through this forecast.'

  const update = (patch: Partial<CashFlowScenarioOverrides>) => setOverrides((current) => current ? createScenarioOverrides(current, patch) : current)
  const reset = () => setOverrides(getDefaultScenarioOverrides(data))
  const saveBuffer = async () => {
    try {
      await setMinCashBuffer(Math.max(0, Math.round(Number(bufferInput || 0) * 100)))
      const refreshed = await getAllBusinessData()
      setData(refreshed)
      setBufferInput(String(Math.round((refreshed.businessProfiles[0]?.minCashBufferMinor ?? 0) / 100)))
      setMessage('Minimum cash buffer saved.')
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : 'The buffer could not be saved.')
    }
  }

  return (
    <div className="page-content cash-flow-page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" />{horizonDays}-DAY CASH PLANNING</div><h1>Cash Flow Radar</h1><p className="page-description">See how upcoming payments, receivables and estimated costs could change available cash for {data.businessProfiles[0].name}.</p></div>
        <span className="preview-badge"><span />Forecast · PKR</span>
      </div>

      <nav className="workflow-nav" aria-label="Cash Flow views">{['Cash forecast', 'Scenario simulator', 'Upcoming transactions'].map((label, index) => <button type="button" key={label} aria-current={step === index ? "step" : undefined}  onClick={() => setStep(index)}><span className="workflow-number">{index + 1}</span>{label}</button>)}</nav>
      <section className="cash-warning" aria-live="polite">
        <span className={`cash-warning-icon ${changed.firstNegativeDate ? 'negative' : changed.firstLowBalanceDate ? 'low' : 'healthy'}`}><AlertTriangle size={17} /></span>
        <div><strong>{changed.firstNegativeDate ? 'Negative cash balance forecast' : changed.firstLowBalanceDate ? 'Low cash balance forecast' : 'Cash outlook'}</strong><p>{firstWarning} Figures include actual opening cash, scheduled expected amounts, and estimated expenses.</p></div>
      </section>

      <section className="cash-panel runway-panel" hidden={step !== 0} aria-label="Cash runway">
        <div className="cash-panel-heading"><div><span className="section-kicker">RUNWAY &amp; LOW-CASH ALERTS</span><h2>Cash runway</h2></div></div>
        <div className="reconciliation-summary">
          <div><span>Minimum cash buffer</span><strong>{money(normal.lowBalanceThresholdMinor)}</strong></div>
          <div><span>Lowest projected balance</span><strong>{money(changed.runway.lowestBalanceMinor)}</strong></div>
          <div><span>Date of lowest balance</span><strong>{shortDate(changed.runway.lowestBalanceDate)}</strong></div>
          <div><span>Estimated runway (days)</span><strong>{changed.runway.runwayDays === null ? 'No outgoing' : changed.runway.runwayDays}</strong></div>
          <div><span>Days until negative</span><strong>{changed.runway.daysUntilNegative === null ? 'Not in 30 days' : changed.runway.daysUntilNegative}</strong></div>
        </div>
        <div className="allocation-form">
          <label>Minimum cash buffer (Rs)<input type="number" min="0" step="100" value={bufferInput} onChange={(event) => setBufferInput(event.target.value)} /></label>
          <button type="button" className="secondary-button" onClick={() => void saveBuffer()}>Save buffer</button>
        </div>
        {message && <p className="empty-copy" role="status">{message}</p>}
      </section>

      <section className="cash-summary" hidden={step === 2} aria-label="Forecast totals">
        <article><span><Wallet size={14} /> Opening balance <i className="certainty actual">Actual</i></span><strong>{money(normal.openingMinor)}</strong><small>Available at {shortDate(startDate!)}</small></article>
        <article><span><ArrowDownRight size={14} /> Expected incoming <i className="certainty expected">Expected</i></span><strong className="cash-in">{money(normal.incomingMinor)}</strong><small>Scheduled and linked receipts in {horizonDays} days</small></article>
        <article><span><ArrowUpRight size={14} /> Expected outgoing <i className="certainty expected">Expected</i></span><strong className="cash-out">{money(normal.outgoingMinor)}</strong><small>Scheduled and linked obligations</small></article>
        <article className={normal.closingMinor < 0 ? 'summary-negative' : ''}><span><CalendarClock size={14} /> Day {horizonDays} closing <i className="certainty estimated">Projected</i></span><strong>{money(normal.closingMinor)}</strong><small>Normal scenario · {shortDate(normal.days[horizonDays - 1].date)}</small></article>
      </section>

      <section className="cash-panel cash-chart-panel" hidden={step === 2}>
        <div className="cash-panel-heading"><div><span className="section-kicker">DAILY PROJECTED CLOSING</span><h2>{horizonDays}-day cash outlook</h2></div><div className="cash-panel-heading"><label>Forecast horizon<select value={horizonDays} onChange={(event) => setHorizonDays(Number(event.target.value) as 30 | 60 | 90)}><option value={30}>30 days</option><option value={60}>60 days</option><option value={90}>90 days</option></select></label><label className="compare-toggle"><input type="checkbox" checked={compare} onChange={(event) => setCompare(event.target.checked)} /> Compare normal and changed</label></div></div>
        <CashFlowChart forecast={changed} comparison={compare ? normal : undefined} />
      </section>

      <section className="cash-panel scenario-panel" hidden={step !== 1}>
        <div className="cash-panel-heading"><div><span className="section-kicker">WHAT-IF PLANNING</span><h2>Test a changed scenario</h2><p>These controls affect the changed scenario only. Saved business records stay unchanged.</p></div><button className="secondary-button" type="button" onClick={reset}><RotateCcw size={13} /> Reset demo scenario</button></div>
        <div className="scenario-controls">
          <label>Expected payment<select value={overrides.obligationId ?? ''} onChange={(event) => {
            const selected = data.financialObligations.find((obligation) => obligation.id === event.target.value)
            update({ obligationId: selected?.id, expectedDate: selected?.dueDate, expectedAmountMinor: selected?.amountMinor, delayDays: 0 })
          }}>{data.financialObligations.filter((obligation) => obligation.kind === 'other_receivable' && obligation.status !== 'received').map((obligation) => <option value={obligation.id} key={obligation.id}>{obligation.name}</option>)}</select></label>
          <label>Expected payment date<input type="date" value={overrides.expectedDate ?? targetObligation?.dueDate ?? startDate} onChange={(event) => update({ expectedDate: event.target.value })} /></label>
          <label>Payment delay (days)<input type="number" min="0" max="90" value={overrides.delayDays} onChange={(event) => update({ delayDays: Math.max(0, Number(event.target.value) || 0) })} /></label>
          <label>Expected payment amount (Rs)<input type="number" min="0" step="100" value={Math.round((overrides.expectedAmountMinor ?? targetObligation?.amountMinor ?? 0) / 100)} onChange={(event) => update({ expectedAmountMinor: Math.max(0, Math.round(Number(event.target.value || 0) * 100)) })} /></label>
          <label>Scenario expense date<input type="date" value={overrides.expenseDate} onChange={(event) => update({ expenseDate: event.target.value })} /></label>
          <label>Scenario expense amount (Rs)<input type="number" min="0" step="100" value={Math.round(overrides.expenseAmountMinor / 100)} onChange={(event) => update({ expenseAmountMinor: Math.max(0, Math.round(Number(event.target.value || 0) * 100)) })} /></label>
          <label>Supplier payment to change<select value={overrides.supplierObligationId ?? ''} onChange={(event) => update({ supplierObligationId: event.target.value || undefined, supplierDate: undefined, supplierDelayDays: 0 })}><option value="">None</option>{data.financialObligations.filter((obligation) => obligation.kind === 'supplier' && obligation.status !== 'paid' && obligation.status !== 'received').map((obligation) => <option key={obligation.id} value={obligation.id}>{obligation.name}</option>)}</select></label>
          <label>Supplier payment new date<input type="date" value={overrides.supplierDate ?? ''} onChange={(event) => update({ supplierDate: event.target.value })} /></label>
          <label>Supplier payment delay (days)<input type="number" min="0" max="90" value={overrides.supplierDelayDays ?? 0} onChange={(event) => update({ supplierDelayDays: Math.max(0, Number(event.target.value) || 0) })} /></label>
        </div>
        <div className="scenario-delta"><span>Changed scenario closing</span><strong>{money(changed.closingMinor)}</strong><span>Difference vs normal</span><strong className={changed.closingMinor - normal.closingMinor < 0 ? 'cash-out' : 'cash-in'}>{money(changed.closingMinor - normal.closingMinor)}</strong></div>
      </section>

      <div className="cash-upcoming-grid" hidden={step !== 2}>
        <section className="cash-panel"><div className="cash-panel-heading"><div><span className="section-kicker">MONEY DUE IN</span><h2>Upcoming receivables</h2></div><span className="upcoming-total cash-in">{money(normal.incomingMinor)}</span></div><UpcomingList forecast={normal} kind="incoming" /></section>
        <section className="cash-panel"><div className="cash-panel-heading"><div><span className="section-kicker">MONEY DUE OUT</span><h2>Upcoming payments</h2></div><span className="upcoming-total cash-out">{money(normal.outgoingMinor)}</span></div><UpcomingList forecast={normal} kind="outgoing" /></section>
      </div>
      <p className="cash-method-note">Actual = opening cash recorded in the business snapshot. Expected = unpaid scheduled financial obligations. Estimated = scenario-only costs. Expense-analysis records are not added again when they may duplicate an obligation. This is a planning estimate, not a bank balance or guarantee.</p>
    </div>
  )
}

export default CashFlowRadarPage


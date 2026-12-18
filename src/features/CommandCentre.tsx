import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { AlertTriangle, ArrowDownToLine, ArrowUpRight, Bot, Boxes, CircleHelp, FlaskConical, Gauge, GitCompareArrows, Wallet } from 'lucide-react'
import { buildCopilotContext, buildWorkspaceFacts, calculateCommandCentreSummary } from '../domain/commandCentre'
import type { CopilotTopic } from '../domain/commandCentre'
import { getCopilotHealth, requestCopilotExplanation } from '../services/copilot'
import type { CopilotHealth } from '../services/copilot'
import type { SharedBusinessData } from '../types/data'

const money = (minor: number | null | undefined) => minor === null || minor === undefined
  ? 'Unavailable'
  : new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(minor / 100)

const copilotTopics: Array<{ id: CopilotTopic; label: string }> = [
  { id: 'settlement', label: 'Settlement findings' },
  { id: 'cashflow', label: 'Cash-flow forecast' },
  { id: 'profitability', label: 'Profitability and break-even' },
  { id: 'readiness', label: 'Karobar Score' },
]

export default function CommandCentre({ data }: { data: SharedBusinessData | null }) {
  const summary = useMemo(() => data ? calculateCommandCentreSummary(data) : null, [data])
  const [topic, setTopic] = useState<CopilotTopic>('settlement')
  const [copilotHealth, setCopilotHealth] = useState<CopilotHealth | null>(null)
  const [copilotAvailable, setCopilotAvailable] = useState<boolean | null>(null)
  const [copilotLoading, setCopilotLoading] = useState(false)
  const [copilotMessage, setCopilotMessage] = useState('')
  const [copilotError, setCopilotError] = useState('')
  const [question, setQuestion] = useState('')
  const [askLoading, setAskLoading] = useState(false)
  const [askMessage, setAskMessage] = useState('')
  const [askError, setAskError] = useState('')

  useEffect(() => {
    let active = true
    void getCopilotHealth()
      .then((health) => { if (active) { setCopilotHealth(health); setCopilotAvailable(health.available) } })
      .catch(() => { if (active) setCopilotAvailable(false) })
    return () => { active = false }
  }, [])

  const ask = async () => {
    if (!data) return
    const trimmed = question.trim()
    if (trimmed.length < 3) {
      setAskError('Type a question about your business records first.')
      setAskMessage('')
      return
    }
    setAskLoading(true)
    setAskError('')
    setAskMessage('')
    try {
      const context = buildWorkspaceFacts(data, trimmed)
      setAskMessage(await requestCopilotExplanation(context))
    } catch (error) {
      setAskError(error instanceof Error ? error.message : 'The Copilot answer could not be loaded.')
    } finally {
      setAskLoading(false)
    }
  }

  const context = summary ? buildCopilotContext(summary, topic) : null
  const explain = async () => {
    if (!context) {
      const label = copilotTopics.find((item) => item.id === topic)?.label ?? 'this topic'
      setCopilotError(`There is not enough recorded data to explain ${label.toLowerCase()}.`)
      setCopilotMessage('')
      return
    }

    setCopilotLoading(true)
    setCopilotError('')
    setCopilotMessage('')
    try {
      setCopilotMessage(await requestCopilotExplanation(context))
    } catch (error) {
      setCopilotError(error instanceof Error ? error.message : 'The Copilot explanation could not be loaded.')
    } finally {
      setCopilotLoading(false)
    }
  }

  if (!summary) {
    return <section className="command-centre-empty" aria-label="Command Centre">
      <CircleHelp size={18} />
      <div><strong>Command Centre is waiting for workspace records.</strong><p>Create a business, add records, or restore a backup to see connected summaries here.</p></div>
    </section>
  }

  const readiness = summary.readiness
  const lowestComponent = readiness?.components
    .filter((component) => component.score !== null)
    .sort((left, right) => (left.score ?? 0) - (right.score ?? 0))[0]
  const lowBalanceDate = summary.cashFlow?.firstLowBalanceDate
  const upcoming = summary.upcomingEvents

  return (
    <section className="command-centre" aria-labelledby="command-centre-title">
      <div className="command-centre-heading">
        <div><span className="section-kicker">CONNECTED OVERVIEW</span><h2 id="command-centre-title">Command Centre</h2></div>
        <span className="section-aside">Calculated from this business’s saved records</span>
      </div>

      <div className="command-metric-grid">
        <NavLink className="command-metric" to="/sales-inventory">
          <span><Boxes size={15} />Dispatched order value</span>
          <strong>{summary.dispatchedSales.orderCount ? money(summary.dispatchedSales.grossMinor) : 'No dispatched orders'}</strong>
          <small>{summary.dispatchedSales.orderCount} recorded dispatched order(s) · order totals, not verified receipts</small>
          <ArrowUpRight size={14} />
        </NavLink>
        <NavLink className="command-metric" to="/cash-flow">
          <span><Wallet size={15} />30-day forecast close</span>
          <strong>{summary.cashFlow ? money(summary.cashFlow.closingMinor) : 'Unavailable'}</strong>
          <small>{summary.cashFlow ? `Starts with recorded opening cash of ${money(summary.cashFlow.openingMinor)}` : 'Record an actual opening balance to show a forecast'}</small>
          <ArrowUpRight size={14} />
        </NavLink>
        <NavLink className="command-metric" to="/settlements">
          <span><GitCompareArrows size={15} />Settlement difference</span>
          <strong>{summary.settlement ? money(summary.settlement.totalDifferenceMinor) : 'Unavailable'}</strong>
          <small>{summary.settlement ? `${summary.settlement.openIssueCount} unresolved issue(s) · expected less recorded bank credits` : 'No settlement records yet'}</small>
          <ArrowUpRight size={14} />
        </NavLink>
        <NavLink className="command-metric" to="/karobar-score">
          <span><Gauge size={15} />Karobar Score</span>
          <strong>{readiness?.score === null || readiness?.score === undefined ? 'Unavailable' : `${readiness.score} / 100`}</strong>
          <small>{readiness ? `${readiness.validCategoryCount} of 5 components available · readiness index` : 'Add a business profile to assess records'}</small>
          <ArrowUpRight size={14} />
        </NavLink>
      </div>

      <div className="command-detail-grid">
        <section className="command-panel" aria-labelledby="attention-title">
          <div className="command-panel-heading"><span className="section-kicker">REVIEW ITEMS</span><h3 id="attention-title">Items to review</h3></div>
          <ul className="command-attention-list">
            {summary.settlement && summary.settlement.openIssueCount > 0 && (
              <li><AlertTriangle size={15} /><span><strong>{summary.settlement.openIssueCount} unresolved settlement issue(s)</strong><small>Review the order, courier and bank-credit stages.</small></span><NavLink to="/settlements" aria-label="Review settlements"><ArrowUpRight size={14} /></NavLink></li>
            )}
            {summary.stockWarnings.map((product) => (
              <li key={product.id}><Boxes size={15} /><span><strong>{product.name}: low recorded stock</strong><small>{product.physicalStock} physical · reorder level {product.reorderLevel}</small></span><NavLink to="/sales-inventory" aria-label={`Review stock for ${product.name}`}><ArrowUpRight size={14} /></NavLink></li>
            ))}
            {lowBalanceDate && (
              <li><Wallet size={15} /><span><strong>Forecast reaches the low-balance threshold</strong><small>First recorded forecast date: {lowBalanceDate}</small></span><NavLink to="/cash-flow" aria-label="Review cash-flow forecast"><ArrowUpRight size={14} /></NavLink></li>
            )}
            {lowestComponent && (
              <li><Gauge size={15} /><span><strong>Lowest available readiness area: {lowestComponent.label}</strong><small>{Math.round(lowestComponent.score ?? 0)}/100 · {lowestComponent.improvement}</small></span><NavLink to="/karobar-score" aria-label="Review readiness score"><ArrowUpRight size={14} /></NavLink></li>
            )}
            {summary.settlement?.openIssueCount === 0 && summary.stockWarnings.length === 0 && !lowBalanceDate && !lowestComponent && (
              <li className="command-no-items"><CircleHelp size={15} /><span><strong>No review items are available.</strong><small>Add or update shared records to surface useful items here.</small></span></li>
            )}
          </ul>
        </section>

        <section className="command-panel" aria-labelledby="upcoming-title">
          <div className="command-panel-heading"><span className="section-kicker">SCHEDULED CASH MOVEMENTS</span><h3 id="upcoming-title">Upcoming receipts and obligations</h3></div>
          {upcoming.length ? <ul className="command-event-list">
            {upcoming.map((event) => (
              <li key={event.id}>
                <span className={event.kind === 'incoming' ? 'command-event-kind incoming' : 'command-event-kind outgoing'}>{event.kind === 'incoming' ? <ArrowDownToLine size={14} /> : <ArrowUpRight size={14} />}</span>
                <span className="command-event-copy"><strong>{event.label}</strong><small>{event.date} · {event.certainty}</small></span>
                <strong className="command-event-amount">{money(event.amountMinor)}</strong>
              </li>
            ))}
          </ul> : <p className="command-empty-copy">{summary.cashFlow ? 'No future cash events are recorded in the 30-day forecast.' : 'Upcoming movements are unavailable until an actual opening balance is recorded.'}</p>}
          <NavLink className="command-text-link" to="/cash-flow">Inspect cash-flow forecast <ArrowUpRight size={13} /></NavLink>
        </section>

        <section className="command-panel" aria-labelledby="profitability-title">
          <div className="command-panel-heading"><span className="section-kicker">PRODUCT ECONOMICS</span><h3 id="profitability-title">Profitability summary</h3></div>
          {summary.profitability ? <div className="command-profit-summary">
            <div><span>Weighted contribution / unit</span><strong>{money(summary.profitability.weightedContributionMinor)}</strong></div>
            <div><span>Contribution margin</span><strong>{summary.profitability.contributionMarginPercent === null ? 'Unavailable' : `${summary.profitability.contributionMarginPercent.toFixed(1)}%`}</strong></div>
            <div><span>Break-even (equivalent units)</span><strong>{summary.profitability.breakEvenEquivalentUnits === null ? 'Unavailable' : summary.profitability.breakEvenEquivalentUnits.toFixed(1)}</strong></div>
            {summary.profitability.issues.length > 0 && <p className="command-empty-copy">{summary.profitability.issues.join(' ')}</p>}
          </div> : <p className="command-empty-copy">Unavailable until a shared profitability plan and product records are available.</p>}
          <NavLink className="command-text-link" to="/profitability">Inspect Profitability Lab <ArrowUpRight size={13} /></NavLink>
        </section>

        <section className="command-panel" aria-labelledby="fxtrace-title">
          <div className="command-panel-heading"><span className="section-kicker">FOREIGN PAYMENTS</span><h3 id="fxtrace-title">FXTRACE summary</h3></div>
          <div className="command-fx-summary">
            <div><strong>{summary.fxTrace.invoiceCount}</strong><span>tracked invoice(s)</span></div>
            <div><strong>{summary.fxTrace.pendingBankCreditCount}</strong><span>awaiting recorded bank credit</span></div>
          </div>
          <NavLink className="command-text-link" to="/fxtrace">Inspect FXTRACE records <ArrowUpRight size={13} /></NavLink>
        </section>
      </div>

      <section className="command-copilot" aria-labelledby="copilot-title">
        <div className="command-copilot-icon"><Bot size={18} /></div>
        <div className="command-copilot-content">
          <div className="command-panel-heading"><span className="section-kicker">READ-ONLY AI ASSISTANT</span><h3 id="copilot-title">Business Copilot</h3></div>
          <p>Ask a question about your saved business records. The app calculates the figures itself, sends only a minimal anonymised summary and your question to the configured AI provider, and displays the explanation. The Copilot is read-only — it cannot create, edit, delete or verify records, and it never receives raw files, bank statements or customer contact details.</p>

          <div className="copilot-ask">
            <label htmlFor="copilot-question">Ask about your business</label>
            <div className="copilot-ask-row">
              <input
                id="copilot-question"
                type="text"
                value={question}
                maxLength={500}
                placeholder="e.g. How many courier settlement amounts remain unpaid?"
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter' && !askLoading && copilotAvailable === true) void ask() }}
              />
              <button type="button" className="button-primary" disabled={askLoading || copilotAvailable !== true || !data} onClick={() => void ask()}>
                {askLoading ? 'Asking…' : 'Ask Copilot'}
              </button>
            </div>
            <p className="copilot-privacy-note">Your question and the necessary summarised workspace context are sent to the configured AI provider. No raw files or personal contact data are included.</p>
            {askMessage && <div className="copilot-response"><strong>AI-generated answer</strong><p>{askMessage}</p></div>}
            {askError && <p className="copilot-error" role="alert">{askError}</p>}
          </div>

          <div className="copilot-controls">
            <label htmlFor="copilot-topic">Explain a summary</label>
            <select id="copilot-topic" value={topic} onChange={(event) => {
              const selectedTopic = copilotTopics.find((item) => item.id === event.target.value)
              if (selectedTopic) setTopic(selectedTopic.id)
              setCopilotMessage('')
              setCopilotError('')
            }}>
              {copilotTopics.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
            </select>
            <button type="button" className="secondary-button" disabled={copilotLoading || copilotAvailable !== true} onClick={() => void explain()}>
              {copilotLoading ? 'Explaining…' : 'Explain with Copilot'}
            </button>
          </div>
          {copilotAvailable === false && <p className="copilot-config-note" role="status">Copilot is not connected. Configure the server-only GROQ_API_KEY and GROQ_MODEL; the rest of the Command Centre remains available.</p>}
          {copilotAvailable === true && copilotHealth?.modelAvailable === false && <p className="copilot-config-note" role="alert">The configured model “{copilotHealth.model}” is not available for this account. Set GROQ_MODEL to a model available to your Groq account.</p>}
          {copilotAvailable === true && copilotHealth?.model && copilotHealth.modelAvailable !== false && <p className="copilot-config-note" role="status">Connected to the configured AI provider{` (${copilotHealth.model})`}. Responses are AI-generated and read-only.</p>}
          {copilotAvailable === true && copilotHealth?.providerReachable === false && <p className="copilot-config-note" role="alert">The AI provider could not be reached. The rest of the Command Centre remains available.</p>}
          {copilotMessage && <div className="copilot-response"><strong>AI-generated explanation</strong><p>{copilotMessage}</p></div>}
          {copilotError && <p className="copilot-error" role="alert">{copilotError}</p>}
        </div>
        <FlaskConical className="command-copilot-decoration" size={18} aria-hidden="true" />
      </section>
      <p className="command-disclaimer">Summaries use only records saved in this browser. Forecasts are projections; order amounts are not confirmed receipts; Karobar Score is not a credit score or lending decision.</p>
    </section>
  )
}

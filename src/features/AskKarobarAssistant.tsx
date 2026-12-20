import VoiceEntry from './VoiceEntry'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bot, Check, ChevronDown, MessageCircle, Send, Sparkles, X } from 'lucide-react'
import { buildWorkspaceCopilotContext, describeCopilotContext, executeCopilotTools } from '../domain/copilotTools'
import { approveCopilotDraft, validateCopilotDraft, type ValidatedCopilotDraft } from '../services/copilotDrafts'
import { chatWithCopilot, getCopilotHealth, requestCopilotDraft, type CopilotChatMessage } from '../services/copilot'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData } from '../services/database'
import type { CopilotDraftType, SharedBusinessData } from '../types/data'
import './copilot.css'

const starters: Record<string, string[]> = {
  '/': ['How much did I sell this month?', 'Which items need attention?', 'Will I have enough cash?'],
  '/catalogue': ['Which items make the most profit?', 'What should I buy more of?', 'Help me add a product'],
  '/purchases': ['Which items are running low?', 'Help me order more stock', 'What do I owe suppliers?'],
  '/pos': ['How much did I sell today?', 'Which products sell best?', 'Help me make an invoice'],
  '/sales-inventory': ['How are sales going?', 'Show my best-selling items', 'Which items need reordering?'],
  '/marketing': ['How can I bring buyers back?', 'Write a friendly customer message', 'How can I get more repeat buyers?'],
  '/accounting': ['Explain debit and credit simply', 'How do I enter my starting balance?', 'How do I check my accounts?'],
  '/reconciliation': ['How do I check a bank payment?', 'How do I match payments to sales?', 'What records should I check?'],
  '/analytics': ['Who are my best buyers?', 'Which buyers have stopped shopping?', 'Which products sell best?'],
  '/settlements': ['Which courier payments are missing?', 'Did a courier charge too much?', 'Which payments need checking?'],
  '/cash-flow': ['Will I have enough cash?', 'Which bills could cause a shortfall?', 'What if a buyer pays late?'],
  '/profitability': ['Which items make the most profit?', 'Explain my profit after costs', 'What costs should I check?'],
  '/fxtrace': ['How much did I receive in rupees?', 'Which foreign invoices are unpaid?', 'Explain the exchange rate difference'],
  '/documents': ['Which receipts need checking?', 'How do I attach a bill?', 'Which records have receipts?'],
  '/khata': ['Who owes me money?', 'What do I owe suppliers?', 'Write a payment reminder'],
  '/exports': ['Which report shows stock changes?', 'Help me choose a report', 'Which payments do not match?'],
  '/karobar-score': ['How healthy is my shop?', 'What records are missing?', 'How can I improve my shop?'],
}

const draftOptions: Array<{ value: CopilotDraftType; label: string }> = [
  { value: 'product_setup', label: 'Product setup' },
  { value: 'customer_setup', label: 'Customer setup' },
  { value: 'purchase_order', label: 'Purchase order' },
  { value: 'supplier_bill', label: 'Supplier bill' },
  { value: 'reorder_list', label: 'Reorder list' },
  { value: 'customer_reminder', label: 'Customer reminder (not sent)' },
  { value: 'cash_flow_scenario', label: 'Cash-flow scenario' },
  { value: 'report_definition', label: 'Report definition' },
]

function contextualDraftFacts(data: SharedBusinessData, kind: CopilotDraftType) {
  const facts: Array<{ label: string; value: string }> = []
  const add = (label: string, value: string) => facts.push({ label, value })
  if (kind === 'product_setup') {
    add('Existing product SKUs', data.products.map((item) => item.sku).slice(0, 100).join(', ') || 'none')
  }
  if (kind === 'purchase_order' || kind === 'reorder_list' || kind === 'supplier_bill') {
    add('Existing supplier IDs', data.suppliers.map((item) => item.id).slice(0, 100).join(', ') || 'none')
    if (kind === 'supplier_bill') add('Existing supplier bill numbers', data.supplierBills.slice(0, 100).map((item) => `${item.supplierId}: ${item.billNumber}`).join('; ') || 'none')
  }
  if (kind === 'purchase_order' || kind === 'reorder_list') {
    add('Active location IDs', (data.locations ?? []).filter((item) => item.active).map((item) => item.id).slice(0, 30).join(', ') || 'none')
    add('Existing variants', (data.productVariants ?? []).slice(0, 150).map((item) => `${item.id} (${item.sku}, costMinor ${item.purchaseCostMinor}, reorder ${item.reorderLevel})`).join('; ') || 'none')
  }
  if (kind === 'customer_reminder') {
    add('Customer IDs', data.customers.map((item) => item.id).slice(0, 100).join(', ') || 'none')
    add('Outstanding invoice IDs', data.invoices.filter((item) => item.status !== 'paid' && item.status !== 'cancelled' && item.status !== 'draft').slice(0, 100).map((item) => `${item.id} (${item.currency} ${((item.totalMinor - item.paidMinor) / 100).toFixed(2)}, due ${item.dueDate ?? 'unknown'})`).join('; ') || 'none')
  }
  if (kind === 'cash_flow_scenario') {
    add('Snapshot date', data.businessProfiles[0]?.snapshotDate ?? 'unavailable')
    add('Opening cash balance IDs', data.financialObligations.filter((item) => item.id === 'opening-cash').map((item) => item.id).join(', ') || 'unavailable')
    add('Existing obligation IDs and due dates', data.financialObligations.filter((item) => item.status !== 'paid' && item.status !== 'received').slice(0, 100).map((item) => `${item.id} (${item.dueDate}, ${item.currency} ${((item.amountMinor ?? 0) / 100).toFixed(2)})`).join('; ') || 'none')
  }
  if (kind === 'report_definition') add('Supported report IDs', 'orders, sales_by_channel, pos_shifts, customer_segments, cashflow, profitability, invoices, customers, suppliers, receivables_aging, payables_aging, settlement_discrepancies, courier_fee_variance, expenses, product_profitability, inventory, stock_movements, purchase_orders, goods_receipts, source_documents, landed_costs, purchase_returns, fx, audit_history')
  return facts
}

function parseDraft(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  return JSON.parse(cleaned)
}

export default function AskKarobarAssistant() {
  const location = useLocation()
  const path = location.pathname
  const [open, setOpen] = useState(false)
  const [healthMessage, setHealthMessage] = useState('')
  const [contextMessage, setContextMessage] = useState('Business context is used only for relevant questions.')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState<CopilotChatMessage[]>([])
  const [sources, setSources] = useState<Array<{ label: string; path: string }>>([])
  const [draftMode, setDraftMode] = useState(false)
  const [chatScope, setChatScope] = useState<'auto' | 'general'>('auto')
  const [draftType, setDraftType] = useState<CopilotDraftType>('product_setup')
  const [draftPreview, setDraftPreview] = useState<ValidatedCopilotDraft | null>(null)
  const [savedNotice, setSavedNotice] = useState('')
  const prompts = useMemo(() => chatScope === 'general' ? ['How can I grow a retail business?', 'Write a product description', 'Explain a concept simply'] : starters[path] ?? starters['/'], [path, chatScope])

  useEffect(() => {
    const openAssistant = (event: Event) => {
      setOpen(true)
      const question = (event as CustomEvent<{ question?: string }>).detail?.question
      if (question) { setInput(question); setDraftMode(false) }
    }
    window.addEventListener('karobar:open-assistant', openAssistant)
    const refreshContext=()=>{ if(chatScope==='auto') setContextMessage('Workspace context refreshes after saved business changes.') }
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshContext)
    let active = true
    void getCopilotHealth().then((health) => {
      if (!active) return
      setHealthMessage(health.available ? `Optional AI connected${health.model ? ` · ${health.model}` : ''}.` : 'Optional AI is not configured. KAROBAR IQ continues to work normally.')
    }).catch(() => { if (active) setHealthMessage('Optional AI connection could not be checked. Business workflows remain available.') })
    return () => {
      active = false
      window.removeEventListener('karobar:open-assistant', openAssistant)
      window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshContext)
    }
  }, [chatScope])

  const ask = async (value: string) => {
    const question = value.trim()
    if (!question || busy) return
    setInput('')
    setError('')
    setDraftPreview(null)
    setSavedNotice('')
    const next: CopilotChatMessage[] = [...messages, { role: 'user' as const, content: question }].slice(-12)
    setMessages(next)
    setBusy(true)
    try {
      let data: SharedBusinessData | null = null
      try { if (chatScope !== 'general') data = await getAllBusinessData() } catch { /* General chat remains available if local workspace storage is unavailable. */ }
      let tools = data ? executeCopilotTools(data, question) : []
      // Preserve workspace intent for short follow-ups such as “and last month?”
      if (data && !tools.length && messages.length && /^(and\b|what about\b|how about\b|which ones\b|why\b|how so\b)/i.test(question)) {
        const previousBusinessTurn = [...messages].reverse().find((message) => message.role === 'user' && executeCopilotTools(data!, message.content).length)
        if (previousBusinessTurn) tools = executeCopilotTools(data, `${previousBusinessTurn.content} ${question}`)
      }
      setContextMessage(chatScope === 'general' ? 'General chat · no workspace facts sent' : describeCopilotContext(tools.map((tool) => tool.tool), data !== null))
      const workspaceFacts = data ? buildWorkspaceCopilotContext(data) : []
      const toolFacts = tools.flatMap((tool) => tool.facts)
      const facts = [...workspaceFacts, ...toolFacts].slice(0, 40).map((fact) => ({ label: fact.label.slice(0, 120), value: fact.value.slice(0, 600) }))
      const sourceLinks = [...new Map(tools.flatMap((tool) => tool.sources).map((source) => [source.path, source])).values()]
      const reply = await chatWithCopilot({ mode: 'chat', messages: next.map((message) => ({ ...message, content: message.content.slice(0, 1200) })), context: chatScope === 'general' ? 'general' : path, facts, sources: sourceLinks })
      setMessages((current) => [...current, { role: 'assistant' as const, content: reply }].slice(-12))
      setSources(sourceLinks)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The optional assistant could not answer. Your business data was not changed.')
    } finally { setBusy(false) }
  }

  const prepareDraft = async (value: string) => {
    const request = value.trim()
    if (!request || busy) return
    setInput('')
    setError('')
    setDraftPreview(null)
    setSavedNotice('')
    setBusy(true)
    try {
      const data = await getAllBusinessData()
      const generated = await requestCopilotDraft({ mode: 'draft', draftType, request, facts: contextualDraftFacts(data, draftType) })
      const validated = validateCopilotDraft(data, draftType, parseDraft(generated))
      setDraftPreview(validated)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Draft creation failed. Nothing was saved.') }
    finally { setBusy(false) }
  }

  const approveDraft = async () => {
    if (!draftPreview) return
    const accepted = window.confirm(`Approve and save “${draftPreview.title}” as a draft? This does not post money, change stock, send reminders, issue refunds, or allocate settlements.`)
    if (!accepted) return
    try {
      const saved = await approveCopilotDraft(draftPreview, true)
      setSavedNotice(`Saved draft ${saved.id}. No operational action was executed.`)
      setDraftPreview(null)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Draft could not be saved.') }
  }

  return <>
    <button className="ask-karobar-launcher" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}><Bot size={17} /> Ask KAROBAR <ChevronDown size={14} /></button>
    {open && <section className="ask-karobar-panel" role="dialog" aria-label="Ask KAROBAR assistant">
      <header className="ask-karobar-header"><div><span className="section-kicker"><Sparkles size={13} /> OPTIONAL ASSISTANT</span><h2>Ask KAROBAR</h2><p>{healthMessage || 'Checking optional AI connection…'}</p><p className="ask-karobar-context" role="status">{contextMessage}</p></div><button type="button" aria-label="Close assistant" onClick={() => setOpen(false)}><X size={18} /></button></header>
      <div className="ask-karobar-prompts">{prompts.map((prompt) => <button key={prompt} type="button" disabled={busy} onClick={() => { const draft = chatScope !== 'general' && /draft|prepare/i.test(prompt); setDraftMode(draft); if (draft) setDraftType(/purchase order/i.test(prompt) ? 'purchase_order' : /customer reminder/i.test(prompt) ? 'customer_reminder' : /cash.flow/i.test(prompt) ? 'cash_flow_scenario' : /report definition/i.test(prompt) ? 'report_definition' : 'product_setup'); setInput(prompt.replace(/^prepare a |^help draft /i, '')); }}>{prompt}</button>)}</div>
      <details className="voice-disclosure"><summary>Voice entry · product or invoice</summary><VoiceEntry/></details>
      <div className="ask-karobar-mode"><label>Chat mode <select aria-label="Chat mode" disabled={busy} value={chatScope} onChange={(event) => { setChatScope(event.target.value as 'auto' | 'general'); setMessages([]); setSources([]); setError(''); setDraftMode(false); setDraftPreview(null); setContextMessage(event.target.value === 'general' ? 'General chat · no workspace facts sent' : 'Workspace context is used for relevant questions.'); }}><option value="auto">Auto / workspace</option><option value="general">General chat</option></select></label><label><input type="checkbox" checked={draftMode} disabled={chatScope === 'general' || busy} onChange={(event) => { setDraftMode(event.target.checked); setDraftPreview(null) }} /> Prepare a structured draft</label>{draftMode && <select aria-label="Draft type" value={draftType} onChange={(event) => setDraftType(event.target.value as CopilotDraftType)}>{draftOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}</div>
      <div className="ask-karobar-thread" aria-live="polite">{messages.map((message, index) => <article className={`ask-karobar-message ${message.role}`} key={`${index}-${message.role}`}><strong>{message.role === 'user' ? 'You' : 'KAROBAR IQ · AI-generated'}</strong><p>{message.content}</p></article>)}{busy && <p className="section-aside">Working… your workspace data is not being changed.</p>}{error && <p className="ask-karobar-error" role="alert">{error}</p>}{savedNotice && <p className="ask-karobar-success" role="status"><Check size={14} />{savedNotice}</p>}{draftPreview && <article className="ask-karobar-draft"><h3>Draft preview · {draftPreview.kind.replaceAll('_', ' ')}</h3><strong>{draftPreview.title}</strong><pre>{JSON.stringify(draftPreview.payload, null, 2)}</pre><p>Review before approval. Saving stores an auditable proposal only; it does not execute this draft.</p><button className="button-primary" type="button" onClick={() => void approveDraft()}>Approve &amp; save draft</button></article>}{sources.length > 0 && <nav className="ask-karobar-sources" aria-label="Business sources">{sources.map((source) => <Link key={source.path} to={source.path}>{source.label} ↗</Link>)}</nav>}</div>
      <form className="ask-karobar-input" onSubmit={(event) => { event.preventDefault(); void (draftMode ? prepareDraft(input) : ask(input)) }}><textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder={draftMode ? 'Describe the draft to prepare…' : 'Ask a general question or about your workspace…'} maxLength={600} rows={2} /><button type="submit" disabled={busy || !input.trim()} aria-label={draftMode ? 'Prepare draft' : 'Send question'}>{draftMode ? <Sparkles size={16} /> : <Send size={16} />}</button></form>
      <p className="ask-karobar-privacy"><MessageCircle size={12} /> No raw financial files or contact details are sent. The assistant has no live web search and cannot perform business actions.</p>
    </section>}
  </>
}


import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  CircleHelp,
  Download,
  FlaskConical,
  Gauge,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Upload,
  WalletCards,
  X,
  CheckCircle2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import './App.css'
import { createDemoBusinessData } from './data/demoData'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData, isBusinessDataEmpty, replaceAllBusinessData } from './services/database'
import { downloadBackup, parseBackupFile } from './services/backup'
import type { SharedBusinessData } from './types/data'
import SalesInventoryPage from './features/SalesInventoryPage'
import SettlementDetectivePage from './features/SettlementDetectivePage'
import CashFlowRadarPage from './features/CashFlowRadarPage'
import ProfitabilityLabPage from './features/ProfitabilityLabPage'
import KarobarScorePage from './features/KarobarScorePage'
import FXTracePage from './features/FXTracePage'
import CommandCentre from './features/CommandCentre'

type ModulePage = {
  path: string
  label: string
  description: string
  icon: LucideIcon
  phase: string
  purpose: string
  plannedItems: string[]
}

const modules: ModulePage[] = [
  {
    path: '/settlements',
    label: 'Settlement Detective',
    description: 'Compare order expectations, courier reports and bank credits.',
    icon: GitCompareArrows,
    phase: 'Phase 4',
    purpose: 'Follow each settlement through the full journey: what an order should earn, what the courier reports, and what actually reaches the bank.',
    plannedItems: ['Order-to-courier comparison', 'Partial and combined bank allocations', 'Unmatched and duplicate record review'],
  },
  {
    path: '/cash-flow',
    label: 'Cash Flow Radar',
    description: 'See how expected money and planned costs may affect cash.',
    icon: ChartNoAxesCombined,
    phase: 'Phase 5',
    purpose: 'Build a day-by-day view of expected cash movement, keeping money already received separate from future estimates and plans.',
    plannedItems: ['30-day daily cash view', 'Expected receipts and upcoming costs', 'Delayed-payment and unexpected-cost scenarios'],
  },
  {
    path: '/karobar-score',
    label: 'Karobar Score',
    description: 'Understand the completeness and readiness of business records.',
    icon: Gauge,
    phase: 'Phase 7',
    purpose: 'Present an explainable Business Readiness Index from available records, with missing information shown rather than treated as a zero.',
    plannedItems: ['Settlement reconciliation (25%)', 'Cash reserves (25%) and profitability (20%)', 'Receivables (15%) and record completeness (15%)'],
  },
  {
    path: '/fxtrace',
    label: 'FXTRACE',
    description: 'Track foreign invoices, fees, payouts and PKR credits.',
    icon: ArrowLeftRight,
    phase: 'Phase 8',
    purpose: 'Keep manually entered foreign invoice and payout details together so exporters can review fees and compare their realized rate with a chosen benchmark.',
    plannedItems: ['Invoice, provider fee and net payout records', 'Realized and user-provided benchmark rates', 'Clearly labelled documentation references'],
  },
  {
    path: '/profitability',
    label: 'Profitability Lab',
    description: 'Explore product costs, contribution and break-even planning.',
    icon: FlaskConical,
    phase: 'Phase 6',
    purpose: 'Bring product-level variable costs and fixed monthly expenses into a sales-mix view of contribution and planning questions.',
    plannedItems: ['Product contribution and margin', 'Weighted sales mix and break-even', 'Target-profit and what-if exploration'],
  },
  {
    path: '/sales-inventory',
    label: 'Sales & Inventory',
    description: 'Manage products, customers, orders, stock and invoices.',
    icon: Boxes,
    phase: 'Phase 3',
    purpose: 'Connect product and customer records to orders, inventory movement and invoices while keeping payment status distinct from an issued invoice.',
    plannedItems: ['Products, SKUs and customer records', 'Orders, invoices and payment statuses', 'Careful stock reservation, dispatch and returns'],
  },
]

const navigation = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  ...modules.map(({ path, label, icon }) => ({ path, label, icon })),
]

function Dashboard() {
  const [businessData, setBusinessData] = useState<SharedBusinessData | null>(null)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const restoreInputRef = useRef<HTMLInputElement>(null)

  const refreshBusinessData = async () => {
    setLoading(true)
    try {
      setBusinessData(await getAllBusinessData())
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The browser database could not be opened.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadLatestData = async () => {
      try {
        const data = await getAllBusinessData()
        if (active) setBusinessData(data)
      } catch (error) {
        if (active) setStatus(error instanceof Error ? error.message : 'The browser database could not be opened.')
      } finally {
        if (active) setLoading(false)
      }
    }
    const refreshWhenVisible = () => { void loadLatestData() }
    void loadLatestData()
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshWhenVisible)
    window.addEventListener('focus', refreshWhenVisible)

    return () => {
      active = false
      window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshWhenVisible)
      window.removeEventListener('focus', refreshWhenVisible)
    }
  }, [])

  const loadDemo = async () => {
    const hasBusiness = !(await isBusinessDataEmpty())
    if (hasBusiness && !window.confirm('Replace the current saved business with the fixed Ahsan Clothing Store demo?')) return

    try {
      await replaceAllBusinessData(createDemoBusinessData())
      await refreshBusinessData()
      setStatus('Ahsan Clothing Store demo loaded and saved in this browser.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The demo could not be loaded.')
    }
  }

  const resetDemo = async () => {
    if (!window.confirm('Reset all saved business data and restore the original Ahsan Clothing Store demo?')) return

    try {
      await replaceAllBusinessData(createDemoBusinessData())
      await refreshBusinessData()
      setStatus('Demo reset completed. The original fictional records are restored.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The demo could not be reset.')
    }
  }

  const exportData = async () => {
    try {
      const data = await getAllBusinessData()
      if (!data.businessProfiles.length) {
        throw new Error('Load or restore a business before exporting data.')
      }
      downloadBackup(data)
      setStatus('A usable JSON backup file was created.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The backup could not be created.')
    }
  }

  const restoreData = async (file: File) => {
    if (!window.confirm('Replace the currently saved business with this backup file?')) {
      if (restoreInputRef.current) restoreInputRef.current.value = ''
      return
    }

    try {
      const data = parseBackupFile(await file.text())
      await replaceAllBusinessData(data)
      await refreshBusinessData()
      setStatus(`Backup restored: ${file.name}`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The backup could not be restored.')
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = ''
    }
  }

  const business = businessData?.businessProfiles[0]
  const hasBusiness = Boolean(business)

  return (
    <div className="page-content dashboard-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />BUSINESS OVERVIEW</div>
          <h1>Good business decisions start with a clear picture.</h1>
          <p className="page-description">Review current business activity, forecast movements and unresolved items from the same saved records used by each module.</p>
        </div>
        <span className="preview-badge"><span />Phase 9 Command Centre</span>
      </div>

      <section className="welcome-panel" aria-labelledby="welcome-title">
        <div className="welcome-icon">{hasBusiness ? <CheckCircle2 size={21} strokeWidth={1.7} /> : <WalletCards size={21} strokeWidth={1.7} />}</div>
        <div className="welcome-copy">
          <span className="section-kicker">SHARED LOCAL DATA</span>
          <h2 id="welcome-title">{loading ? 'Checking saved records…' : hasBusiness ? business?.name : 'No business records yet'}</h2>
          <p>{hasBusiness ? 'This business and its related records are saved in IndexedDB on this browser. Refreshing or reopening the app will preserve them.' : 'Load the fixed fictional demo to create Ahsan Clothing Store and its shared sample records.'}</p>
          {hasBusiness && businessData && (
            <div className="data-count-row" aria-label="Saved record counts">
              <span><strong>{businessData.products.length}</strong> products</span>
              <span><strong>{businessData.customers.length}</strong> customers</span>
              <span><strong>{businessData.orders.length}</strong> orders</span>
              <span><strong>{businessData.bankTransactions.length}</strong> bank records</span>
            </div>
          )}
          <div className="demo-disclaimer"><CircleHelp size={15} /><span>All loaded demonstration records are fictional. KAROBAR IQ does not connect to a real bank or courier.</span></div>
        </div>
      </section>

      <CommandCentre data={businessData} />

      <section className="data-actions" aria-labelledby="data-actions-title">
        <div className="section-title-row">
          <div><span className="section-kicker">DATA CONTROLS</span><h2 id="data-actions-title">Save or manage this business</h2></div>
          <span className="section-aside">Browser-local storage</span>
        </div>
        <div className="action-grid">
          <button className="data-action primary-data-action" type="button" onClick={() => void loadDemo()}><span className="data-action-icon"><WalletCards size={17} /></span><span><strong>Load Demo Business</strong><small>Create the fixed Ahsan Clothing Store records</small></span></button>
          <button className="data-action" type="button" onClick={() => void resetDemo()} disabled={!hasBusiness}><span className="data-action-icon"><RotateCcw size={17} /></span><span><strong>Reset Demo</strong><small>Restore the original demonstration data</small></span></button>
          <button className="data-action" type="button" onClick={() => void exportData()} disabled={!hasBusiness}><span className="data-action-icon"><Download size={17} /></span><span><strong>Export Data</strong><small>Download a usable JSON backup file</small></span></button>
          <button className="data-action" type="button" onClick={() => restoreInputRef.current?.click()}><span className="data-action-icon"><Upload size={17} /></span><span><strong>Restore Backup</strong><small>Validate and replace with a saved backup</small></span></button>
          <input ref={restoreInputRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void restoreData(file)
          }} />
        </div>
        {status && <div className="data-status" role="status"><CheckCircle2 size={15} /><span>{status}</span></div>}
      </section>

      <section className="module-section" aria-labelledby="modules-heading">
        <div className="section-title-row">
          <div><span className="section-kicker">THE KAROBAR IQ TOOLKIT</span><h2 id="modules-heading">A connected set of business tools</h2></div>
          <span className="section-aside">Later modules share this data</span>
        </div>
        <div className="module-grid">
          {modules.map((module) => {
            const Icon = module.icon
            return (
              <NavLink className="module-card" to={module.path} key={module.path}>
                <span className="module-card-icon"><Icon size={18} strokeWidth={1.8} /></span>
                <span className="module-card-copy"><strong>{module.label}</strong><span>{module.description}</span></span>
                <ArrowUpRight className="module-card-arrow" size={16} />
              </NavLink>
            )
          })}
        </div>
      </section>

      <section className="trust-note" aria-label="Product boundaries">
        <span className="trust-icon"><ArrowDownLeft size={16} /></span>
        <p><strong>Saved on this device only.</strong> IndexedDB does not synchronise across computers or browsers. Export a backup before changing devices or clearing browser data.</p>
      </section>
    </div>
  )
}

function PlannedModule({ module }: { module: ModulePage }) {
  const Icon = module.icon
  return (
    <div className="page-content module-content">
      <div className="page-heading module-page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />PLANNED WORKSPACE · {module.phase.toUpperCase()}</div>
          <h1>{module.label}</h1>
          <p className="page-description">{module.description}</p>
        </div>
        <span className="planned-badge">Planned</span>
      </div>

      <section className="module-empty-panel">
        <div className="empty-icon"><Icon size={23} strokeWidth={1.6} /></div>
        <span className="section-kicker">THIS MODULE IS NOT ACTIVE YET</span>
        <h2>We’ll build this in {module.phase}</h2>
        <p>{module.purpose}</p>
        <div className="empty-note"><CircleHelp size={15} /><span>No calculations, records or integrations are available on this page yet.</span></div>
      </section>

      <section className="planned-scope" aria-labelledby="scope-title">
        <div className="section-title-row">
          <div><span className="section-kicker">PLANNED SCOPE</span><h2 id="scope-title">What this workspace is intended to support</h2></div>
        </div>
        <ul className="scope-list">
          {module.plannedItems.map((item) => <li key={item}><span className="scope-bullet" />{item}</li>)}
        </ul>
      </section>
    </div>
  )
}

function PageNotFound() {
  return <div className="page-content not-found"><span className="section-kicker">PAGE NOT FOUND</span><h1>That workspace doesn’t exist.</h1><p className="page-description">Choose one of the workspaces from the navigation.</p><NavLink className="button-primary" to="/">Go to Dashboard <ArrowUpRight size={15} /></NavLink></div>
}

function ApplicationShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const location = useLocation()
  const currentPage = modules.find((module) => module.path === location.pathname)
  const pageTitle = currentPage?.label ?? (location.pathname === '/' ? 'Dashboard' : 'Workspace')

  const closeMobileNav = () => setMobileNavOpen(false)

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="nav-backdrop" aria-label="Close navigation" onClick={closeMobileNav} />}
      <aside className={`sidebar${mobileNavOpen ? ' sidebar-open' : ''}`} aria-label="Main navigation">
        {mobileNavOpen && <button className="sidebar-close" type="button" aria-label="Close navigation" onClick={closeMobileNav}><X size={18} /></button>}
        <NavLink className="brand" to="/" onClick={closeMobileNav}>
          <span className="brand-mark" aria-hidden="true">K</span>
          <span className="brand-copy"><strong>KAROBAR <span>IQ</span></strong><small>Business clarity</small></span>
        </NavLink>

        <div className="workspace-label">YOUR BUSINESS</div>
        <nav className="side-nav" aria-label="Workspaces">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`} to={path} onClick={closeMobileNav} key={path} end={path === '/'}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>{path !== '/' && path !== '/sales-inventory' && path !== '/settlements' && path !== '/cash-flow' && path !== '/profitability' && path !== '/karobar-score' && path !== '/fxtrace' && <span className="nav-planned-dot" aria-label="Planned" />}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="phase-chip"><span className="phase-chip-dot" />PHASE 10 <span>FINAL QA</span></div>
          <p>Build one step at a time.<br />Test and approve together.</p>
          <a className="repo-link" href="https://github.com/qazihassaanamin-cmyk/KAROBAR-AI" target="_blank" rel="noreferrer">Project repository <ArrowUpRight size={13} /></a>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <button className="menu-toggle" type="button" aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(!mobileNavOpen)}>
            {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{pageTitle}</strong></div>
          <div className="topbar-status"><span className="status-indicator" />Preview only <span className="status-divider" /><span className="status-context">No bank or courier connections</span></div>
        </header>

        <Routes>
          <Route path="/" element={<Dashboard />} />
          {modules.map((module) => <Route path={module.path} element={module.path === '/sales-inventory' ? <SalesInventoryPage /> : module.path === '/settlements' ? <SettlementDetectivePage /> : module.path === '/cash-flow' ? <CashFlowRadarPage /> : module.path === '/profitability' ? <ProfitabilityLabPage /> : module.path === '/karobar-score' ? <KarobarScorePage /> : module.path === '/fxtrace' ? <FXTracePage /> : <PlannedModule module={module} />} key={module.path} />)}
          <Route path="*" element={<PageNotFound />} />
        </Routes>

        <footer className="page-footer"><span>KAROBAR IQ <span className="footer-separator">·</span> Phase 9 Command Centre</span><span>Understand your business. Control your money. Predict your future.</span></footer>
      </main>
    </div>
  )
}

function App() {
  return <BrowserRouter><ApplicationShell /></BrowserRouter>
}

export default App

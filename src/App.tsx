import { useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  CircleHelp,
  FlaskConical,
  Gauge,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  WalletCards,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import './App.css'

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
    plannedItems: ['Documented component rules', 'Available-data scoring and explanations', 'Practical record-improvement guidance'],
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
  return (
    <div className="page-content dashboard-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />BUSINESS OVERVIEW</div>
          <h1>Good business decisions start with a clear picture.</h1>
          <p className="page-description">KAROBAR IQ is being built to bring everyday business records into one connected workspace.</p>
        </div>
        <span className="preview-badge"><span />Phase 1 preview</span>
      </div>

      <section className="welcome-panel" aria-labelledby="welcome-title">
        <div className="welcome-icon"><WalletCards size={21} strokeWidth={1.7} /></div>
        <div className="welcome-copy">
          <span className="section-kicker">YOUR WORKSPACE IS TAKING SHAPE</span>
          <h2 id="welcome-title">No business records yet</h2>
          <p>This foundation preview does not load or store financial records. In a later phase, this space will summarize information entered for your business.</p>
          <div className="demo-disclaimer"><CircleHelp size={15} /><span>Ahsan Clothing Store is the planned fictional demonstration business. No figures are shown here.</span></div>
        </div>
      </section>

      <section className="module-section" aria-labelledby="modules-heading">
        <div className="section-title-row">
          <div><span className="section-kicker">THE KAROBAR IQ TOOLKIT</span><h2 id="modules-heading">A connected set of business tools</h2></div>
          <span className="section-aside">Planned modules · not active yet</span>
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
        <p><strong>Designed to explain, not pretend.</strong> KAROBAR IQ is not a bank or a live banking/courier connection. Estimates and imported records will be labelled clearly when those features are built.</p>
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
        <NavLink className="brand" to="/" onClick={closeMobileNav}>
          <span className="brand-mark" aria-hidden="true">K</span>
          <span className="brand-copy"><strong>KAROBAR <span>IQ</span></strong><small>Business clarity</small></span>
        </NavLink>

        <div className="workspace-label">YOUR BUSINESS</div>
        <nav className="side-nav" aria-label="Workspaces">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`} to={path} onClick={closeMobileNav} key={path} end={path === '/'}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>{path !== '/' && <span className="nav-planned-dot" aria-label="Planned" />}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="phase-chip"><span className="phase-chip-dot" />PHASE 01 <span>IN PROGRESS</span></div>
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
          <div className="topbar-status"><span className="status-indicator" />Preview only <span className="status-divider" /><span className="status-context">No live connections</span></div>
        </header>

        <Routes>
          <Route path="/" element={<Dashboard />} />
          {modules.map((module) => <Route path={module.path} element={<PlannedModule module={module} />} key={module.path} />)}
          <Route path="*" element={<PageNotFound />} />
        </Routes>

        <footer className="page-footer"><span>KAROBAR IQ <span className="footer-separator">·</span> Phase 1 foundation</span><span>Understand your business. Control your money. Predict your future.</span></footer>
      </main>
    </div>
  )
}

function App() {
  return <BrowserRouter><ApplicationShell /></BrowserRouter>
}

export default App

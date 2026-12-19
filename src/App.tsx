import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  CircleHelp,
  Download,
  FlaskConical,
  Gauge,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  Search,
  RotateCcw,
  ShoppingCart,
  Upload,
  WalletCards,
  X,
  CheckCircle2,
  FileCheck,
  BookOpen,
  FileSpreadsheet,
  PackageCheck,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import './App.css'
import { createDemoBusinessData } from './data/demoData'
import { createJReferenceData } from './data/jReferenceData'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData, replaceAllBusinessData } from './services/database'
import { downloadBackup, parseBackupFile } from './services/backup'
import { createEmptyBusiness } from './services/salesRepository'
import type { SharedBusinessData } from './types/data'
import SalesInventoryPage from './features/SalesInventoryPage'
import SettlementDetectivePage from './features/SettlementDetectivePage'
import CashFlowRadarPage from './features/CashFlowRadarPage'
import ProfitabilityLabPage from './features/ProfitabilityLabPage'
import KarobarScorePage from './features/KarobarScorePage'
import FXTracePage from './features/FXTracePage'
import ReceiptVerificationPage from './features/ReceiptVerificationPage'
import KhataPage from './features/KhataPage'
import ExportsPage from './features/ExportsPage'
import CommandCentre from './features/CommandCentre'
import CataloguePage from './features/CataloguePage'
import PurchasesPage from './features/PurchasesPage'
import POSPage from './features/POSPage'
import AnalyticsPage from './features/AnalyticsPage'
import AskKarobarAssistant from './features/AskKarobarAssistant'

type ModulePage = {
  path: string
  label: string
  description: string
  icon: LucideIcon
}

const modules: ModulePage[] = [
  {
    path: '/catalogue',
    label: 'Product Catalogue',
    description: 'Manage parent products, sellable variants and stock by location.',
    icon: Boxes,
  },
  {
    path: '/purchases',
    label: 'Purchasing & Receiving',
    description: 'Create purchase orders, receive stock, allocate costs and track payables.',
    icon: PackageCheck,
  },
  {
    path: '/pos',
    label: 'Point of Sale',
    description: 'Fast checkout with barcode search, cart, split tender and cash drawer.',
    icon: ShoppingCart,
  },
  {
    path: '/sales-inventory',
    label: 'Sales & Inventory',
    description: 'Manage products, customers, orders, stock and invoices.',
    icon: Boxes,
  },
  {
    path: '/analytics',
    label: 'Analytics & Segments',
    description: 'Customer RFM, product ABC/XYZ, velocity, stock cover and supplier metrics.',
    icon: BarChart3,
  },
  {
    path: '/settlements',
    label: 'Settlement Detective',
    description: 'Compare order expectations, courier reports and bank credits.',
    icon: GitCompareArrows,
  },
  {
    path: '/cash-flow',
    label: 'Cash Flow Radar',
    description: 'See how expected money and planned costs may affect cash.',
    icon: ChartNoAxesCombined,
  },
  {
    path: '/profitability',
    label: 'Profitability Lab',
    description: 'Explore product costs, contribution and break-even planning.',
    icon: FlaskConical,
  },
  {
    path: '/karobar-score',
    label: 'Karobar Score',
    description: 'Understand the completeness and readiness of business records.',
    icon: Gauge,
  },
  {
    path: '/fxtrace',
    label: 'FXTRACE',
    description: 'Track foreign invoices, fees, payouts and PKR credits.',
    icon: ArrowLeftRight,
  },
  {
    path: '/documents',
    label: 'Document Verification',
    description: 'Attach and verify receipts, bills and payment documents.',
    icon: FileCheck,
  },
  {
    path: '/khata',
    label: 'Khata & Aging',
    description: 'Customer and supplier ledgers, aging and recurring obligations.',
    icon: BookOpen,
  },
  {
    path: '/exports',
    label: 'Exports',
    description: 'Download filtered CSV and XLSX business reports.',
    icon: FileSpreadsheet,
  },
]

const navigation = [
  { path: '/', label: 'Shop Overview', icon: LayoutDashboard },
  ...modules.map(({ path, label, icon }) => ({ path, label, icon })),
]

type OnboardingAction = { label: string; hint: string; to: string }

// Sensible first steps for a new, empty workspace. Each links to a real module.
const onboardingActions: OnboardingAction[] = [
  { label: 'Add products', hint: 'Create your product catalogue, stock levels and unit costs.', to: '/catalogue' },
  { label: 'Add customers', hint: 'Record the people and businesses you sell to.', to: '/sales-inventory' },
  { label: 'Import existing records', hint: 'Upload courier settlements and bank transactions from a spreadsheet.', to: '/settlements' },
  { label: 'Review cash forecast', hint: 'Record opening cash and upcoming obligations to start planning.', to: '/cash-flow' },
  { label: 'Set up courier partners and rates', hint: 'Prepare reconciliation and courier charge reviews.', to: '/settlements' },
  { label: 'Configure financial obligations', hint: 'Add rent, salaries, utilities and supplier payments.', to: '/cash-flow' },
]

function Dashboard() {
  const [businessData, setBusinessData] = useState<SharedBusinessData | null>(null)
  const [dataLoadError, setDataLoadError] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [creating, setCreating] = useState(false)
  const restoreInputRef = useRef<HTMLInputElement>(null)

  const refreshBusinessData = async () => {
    setLoading(true)
    try {
      setBusinessData(await getAllBusinessData())
      setDataLoadError('')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The browser database could not be opened.'
      setDataLoadError(message)
      setStatus(message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadLatestData = async () => {
      try {
        const data = await getAllBusinessData()
        if (active) {
          setBusinessData(data)
          setDataLoadError('')
        }
      } catch (error) {
        if (active) {
          const message = error instanceof Error ? error.message : 'The browser database could not be opened.'
          setDataLoadError(message)
          setStatus(message)
        }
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

  const createBusiness = async () => {
    setCreating(true)
    setStatus('')
    try {
      await createEmptyBusiness(businessName, businessType)
      await refreshBusinessData()
      setBusinessName('')
      setBusinessType('')
      setStatus('Business workspace created. Start by adding products, customers and records.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The business workspace could not be created.')
    } finally {
      setCreating(false)
    }
  }

  // Sample data is explicitly opt-in and always replaces the current workspace.
  const loadSampleData = async (reference = false) => {
    const hasBusiness = !(await getAllBusinessData().then((data) => data.businessProfiles.length === 0))
    if (hasBusiness && !window.confirm('Load sample data? This replaces the business currently saved in this browser. Export a backup first if needed.')) return

    try {
      await replaceAllBusinessData(reference ? createJReferenceData() : createDemoBusinessData())
      await refreshBusinessData()
      setStatus('Sample business loaded. All records are clearly marked as sample data.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The sample business could not be loaded.')
    }
  }

  const resetSampleData = async () => {
    if (!window.confirm('Reset the sample business to its original sample records? This replaces the business currently saved in this browser.')) return

    try {
      await replaceAllBusinessData(businessData?.businessProfiles[0]?.id === 'business-j-reference' ? createJReferenceData() : createDemoBusinessData())
      await refreshBusinessData()
      setStatus('Sample business reset to its original sample records.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The sample business could not be reset.')
    }
  }

  const exportData = async () => {
    try {
      const data = await getAllBusinessData()
      if (!data.businessProfiles.length) {
        throw new Error('Create or restore a business before exporting data.')
      }
      downloadBackup(data)
      setStatus('A JSON backup file was created.')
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
  const hasSampleData = business?.provenance === 'demo'

  return (
    <div className="page-content dashboard-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />SHOP OVERVIEW</div>
          <h1>Shop Overview</h1>
          <p className="page-description">Sales, stock and cash flow at a glance.</p>
        </div>
        <span className="preview-badge"><span />Local workspace</span>
      </div>

      <section className="welcome-panel" aria-labelledby="welcome-title">
        <div className="welcome-icon">{hasBusiness ? <CheckCircle2 size={21} strokeWidth={1.7} /> : <WalletCards size={21} strokeWidth={1.7} />}</div>
        <div className="welcome-copy">
          <span className="section-kicker">WORKSPACE</span>
          <h2 id="welcome-title">{loading ? 'Checking saved records…' : hasBusiness ? business?.name : 'No business workspace yet'}</h2>
          <p>{hasBusiness ? 'Saved on this device.' : 'Create your workspace to get started.'}</p>
          {hasBusiness && businessData && (
            <div className="data-count-row" aria-label="Saved record counts">
              <span><strong>{businessData.products.length}</strong> products</span>
              <span><strong>{businessData.customers.length}</strong> customers</span>
              <span><strong>{businessData.orders.length}</strong> orders</span>
              <span><strong>{businessData.bankTransactions.length}</strong> bank records</span>
            </div>
          )}
          {hasSampleData ? (
            <div className="demo-disclaimer"><CircleHelp size={15} /><span><strong>Sample workspace.</strong> Example records only.</span></div>
          ) : (
            <div className="demo-disclaimer"><CircleHelp size={15} /><span>Records are entered or imported by you.</span></div>
          )}
        </div>
      </section>

      {!loading && !dataLoadError && !hasBusiness && (
        <section className="onboarding-panel" aria-labelledby="onboarding-title">
          <div className="section-title-row">
            <div><span className="section-kicker">GET STARTED</span><h2 id="onboarding-title">Create your business workspace</h2></div>
          </div>
          <div className="onboarding-form">
            <label>Business name
              <input type="text" value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="e.g. Include your business name" />
            </label>
            <label>Business type (optional)
              <input type="text" value={businessType} onChange={(event) => setBusinessType(event.target.value)} placeholder="e.g. Online store, wholesaler, services" />
            </label>
            <button className="button-primary" type="button" disabled={creating || !businessName.trim()} onClick={() => void createBusiness()}>
              <Building2 size={15} />{creating ? 'Creating…' : 'Create business'}
            </button>
          </div>
          <p className="onboarding-note">Start empty, import records or restore a backup.</p>
          <ul className="onboarding-actions">
            {onboardingActions.map((action) => (
              <li key={action.label}><strong>{action.label}</strong><span>{action.hint}</span></li>
            ))}
          </ul>
        </section>
      )}

      {loading ? (
        <section className="workspace-state-card" role="status" aria-live="polite">
          <span className="workspace-state-indicator" />
          <div><strong>Opening your workspace</strong><p>Loading saved business records from this device…</p></div>
        </section>
      ) : dataLoadError && !businessData ? (
        <section className="workspace-state-card workspace-state-error" role="alert">
          <div><strong>Couldn’t open this workspace</strong><p>{dataLoadError}</p></div>
          <button className="secondary-button" type="button" onClick={() => void refreshBusinessData()}>Try again</button>
        </section>
      ) : <CommandCentre data={businessData} />}

      <details className="data-actions dashboard-disclosure" open={!hasBusiness}>
        <summary id="data-actions-title">Manage this workspace</summary>
        <div className="section-title-row">
          <div><span className="section-kicker">DATA CONTROLS</span></div>
          <span className="section-aside">Browser-local storage</span>
        </div>
        <div className="action-grid">
          <button className="data-action" type="button" onClick={() => restoreInputRef.current?.click()}><span className="data-action-icon"><Upload size={17} /></span><span><strong>Restore backup</strong><small>Validate and replace with a saved backup file</small></span></button>
          <button className="data-action" type="button" onClick={() => void exportData()} disabled={!hasBusiness}><span className="data-action-icon"><Download size={17} /></span><span><strong>Export backup</strong><small>Download a JSON backup of this workspace</small></span></button>
          <button className="data-action" type="button" onClick={() => void loadSampleData(true)}><span className="data-action-icon"><WalletCards size={17} /></span><span><strong>Explore J. reference workspace</strong><small>Fashion retail example · not affiliated with J.</small></span></button>
          <button className="data-action" type="button" onClick={() => void loadSampleData()}><span className="data-action-icon"><WalletCards size={17} /></span><span><strong>Load sample business</strong><small>Load fictional sample records for exploring the app</small></span></button>
          <button className="data-action" type="button" onClick={() => void resetSampleData()} disabled={!hasSampleData}><span className="data-action-icon"><RotateCcw size={17} /></span><span><strong>Reset sample business</strong><small>Restore the original sample records</small></span></button>
          <input ref={restoreInputRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void restoreData(file)
          }} />
        </div>
        {status && <div className="data-status" role="status"><CheckCircle2 size={15} /><span>{status}</span></div>}
      </details>

      <details className="module-section dashboard-disclosure"><summary id="modules-heading">Business tools</summary>
        <div className="section-title-row">
          <div><span className="section-kicker">MODULES</span></div>
          <span className="section-aside">All modules share this workspace data</span>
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
      </details>

      <section className="trust-note" aria-label="Product boundaries">
        <span className="trust-icon"><ArrowDownLeft size={16} /></span>
        <p><strong>Saved on this device only.</strong> Browser storage does not synchronise across computers or browsers. Export a backup before changing devices or clearing browser data.</p>
      </section>
    </div>
  )
}

function PageNotFound() {
  return <div className="page-content not-found"><span className="section-kicker">PAGE NOT FOUND</span><h1>That page doesn’t exist.</h1><p className="page-description">Choose one of the modules from the navigation.</p><NavLink className="button-primary" to="/">Go to Dashboard <ArrowUpRight size={15} /></NavLink></div>
}

function ApplicationShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [navSearch, setNavSearch] = useState('')
  const mobileNavRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const currentPage = modules.find((module) => module.path === location.pathname)
  const pageTitle = currentPage?.label ?? (location.pathname === '/' ? 'Shop Overview' : 'Workspace')

  const closeMobileNav = () => { setMobileNavOpen(false); setNavSearch('') }

  useEffect(() => {
    if (!mobileNavOpen) return
    const menuButton = menuButtonRef.current
    const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const firstFocusable = mobileNavRef.current?.querySelector<HTMLElement>(focusableSelector)
    firstFocusable?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false)
        return
      }
      if (event.key !== 'Tab' || !mobileNavRef.current) return
      const focusable = Array.from(mobileNavRef.current.querySelectorAll<HTMLElement>(focusableSelector))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      menuButton?.focus()
    }
  }, [mobileNavOpen])

  return (
    <div className={`app-shell${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
      {mobileNavOpen && <button className="nav-backdrop" aria-label="Close navigation" onClick={closeMobileNav} />}
      <aside ref={mobileNavRef} className={`sidebar${mobileNavOpen ? ' sidebar-open' : ''}`} aria-label="Main navigation">
        {mobileNavOpen && <button className="sidebar-close" type="button" aria-label="Close navigation" onClick={closeMobileNav}><X size={18} /></button>}
        <NavLink className="brand" to="/" onClick={closeMobileNav}>
          <span className="brand-mark" aria-hidden="true">K</span>
          <span className="brand-copy"><strong>KAROBAR <span>IQ</span></strong><small>Retail &amp; financial operations</small></span>
        </NavLink>

        <button type="button" className="sidebar-collapse" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!sidebarCollapsed} onClick={() => { setSidebarCollapsed((value) => !value); setNavSearch('') }}><Menu size={17}/><span>Collapse navigation</span></button>
        {!sidebarCollapsed && <label className="sidebar-search"><Search size={15}/><input aria-label="Find a module" placeholder="Find a module…" value={navSearch} onChange={(event) => setNavSearch(event.target.value)} /></label>}
        <nav className="side-nav" aria-label="Modules">
          {[
            { label: 'Overview', paths: ['/'] },
            { label: 'Shop operations', paths: ['/catalogue', '/purchases', '/pos', '/sales-inventory'] },
            { label: 'Financial management', paths: ['/settlements', '/cash-flow', '/khata', '/fxtrace'] },
            { label: 'Business intelligence', paths: ['/analytics', '/profitability', '/karobar-score'] },
            { label: 'Records & tools', paths: ['/documents', '/exports'] },
          ].map((group) => ({ ...group, paths: group.paths.filter((path) => {
            const item = navigation.find((entry) => entry.path === path)
            const description = modules.find((entry) => entry.path === path)?.description ?? ''
            return `${item?.label ?? ''} ${description}`.toLowerCase().includes(navSearch.trim().toLowerCase())
          }) })).filter((group) => group.paths.length > 0).map((group) => <div className="nav-group" key={group.label}><div className="workspace-label">{group.label}</div>{group.paths.map((path) => {
            const item = navigation.find((entry) => entry.path === path)
            if (!item) return null
            const Icon = item.icon
            return <NavLink className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`} to={path} onClick={closeMobileNav} key={path} end={path === '/'} title={item.label} aria-label={item.label}><Icon size={17} strokeWidth={1.8} /><span>{item.label}</span></NavLink>
          })}</div>)}
        </nav>

        <div className="sidebar-bottom">
          <p>Local workspace</p>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button ref={menuButtonRef} className="menu-toggle" type="button" aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(!mobileNavOpen)}>
              {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{pageTitle}</strong></div>
          </div>
          <div className="topbar-actions">
            <div className="topbar-quick-links" aria-label="Quick actions">
              <NavLink className="topbar-action-link" to="/sales-inventory">New Sale / Product</NavLink>
              <NavLink className="topbar-action-link" to="/settlements">Import Data</NavLink>
              <NavLink className="topbar-action-link" to="/exports">Exports</NavLink>
            </div>
            <AskKarobarAssistant />
            <div className="topbar-status"><span className="status-indicator" />Local workspace <span className="status-divider" /><span className="status-context">Saved on this device</span></div>
          </div>
        </header>

        <Routes>
          <Route path="/" element={<Dashboard />} />
          {modules.map((module) => <Route path={module.path} element={module.path === '/sales-inventory' ? <SalesInventoryPage /> : module.path === '/analytics' ? <AnalyticsPage /> : module.path === '/catalogue' ? <CataloguePage /> : module.path === '/purchases' ? <PurchasesPage /> : module.path === '/pos' ? <POSPage /> : module.path === '/settlements' ? <SettlementDetectivePage /> : module.path === '/cash-flow' ? <CashFlowRadarPage /> : module.path === '/profitability' ? <ProfitabilityLabPage /> : module.path === '/karobar-score' ? <KarobarScorePage /> : module.path === '/documents' ? <ReceiptVerificationPage /> : module.path === '/khata' ? <KhataPage /> : module.path === '/exports' ? <ExportsPage /> : <FXTracePage />} key={module.path} />)}
          <Route path="*" element={<PageNotFound />} />
        </Routes>


        <footer className="page-footer"><span>KAROBAR IQ <span className="footer-separator">·</span> Business finance and operations</span><span>Saved on this device</span></footer>
      </main>
    </div>
  )
}

function App() {
  return <BrowserRouter><ApplicationShell /></BrowserRouter>
}

export default App


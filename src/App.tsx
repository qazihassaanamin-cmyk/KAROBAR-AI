import BusinessTutorial from './features/BusinessTutorial'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Building2,
  ChartNoAxesCombined,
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
  Coffee,
  X,
  CheckCircle2,
  FileCheck,
  BookOpen,
  Shirt,
  ShoppingBasket,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  PackageCheck,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import './App.css'
import { createDemoBusinessData } from './data/demoData'
import { createJReferenceData } from './data/jReferenceData'
import { createTutorialData } from './data/tutorialData'
import { createKiryanaDemo } from './data/kiryanaDemo'
import BusinessSearch from './features/BusinessSearch'
import { BUSINESS_DATA_UPDATED_EVENT, clearLocalBusinessData, getAllBusinessData, replaceAllBusinessData } from './services/database'
import { downloadBackup, parseBackupFile } from './services/backup'
import { createEmptyBusiness } from './services/salesRepository'
import type { SharedBusinessData } from './types/data'
import CommandCentre from './features/CommandCentre'
import AskKarobarAssistant from './features/AskKarobarAssistant'

const CustomerMarketingPage = lazy(() => import('./features/CustomerMarketingPage'))
const AccountingPage = lazy(() => import('./features/AccountingPage'))
const RecordChecksPage = lazy(() => import('./features/RecordChecksPage'))
const SalesInventoryPage = lazy(() => import('./features/SalesInventoryPage'))
const SettlementDetectivePage = lazy(() => import('./features/SettlementDetectivePage'))
const CashFlowRadarPage = lazy(() => import('./features/CashFlowRadarPage'))
const ProfitabilityLabPage = lazy(() => import('./features/ProfitabilityLabPage'))
const KarobarScorePage = lazy(() => import('./features/KarobarScorePage'))
const FXTracePage = lazy(() => import('./features/FXTracePage'))
const ReceiptVerificationPage = lazy(() => import('./features/ReceiptVerificationPage'))
const KhataPage = lazy(() => import('./features/KhataPage'))
const ExportsPage = lazy(() => import('./features/ExportsPage'))
const CataloguePage = lazy(() => import('./features/CataloguePage'))
const PurchasesPage = lazy(() => import('./features/PurchasesPage'))
const POSPage = lazy(() => import('./features/POSPage'))
const AnalyticsPage = lazy(() => import('./features/AnalyticsPage'))

type ModulePage = {
  path: string
  label: string
  description: string
  icon: LucideIcon
}

const modules: ModulePage[] = [
  {
    path: '/catalogue',
    label: 'Products',
    description: 'Add products, sizes, colours, prices and stock.',
    icon: Boxes,
  },
  {
    path: '/purchases',
    label: 'Buy stock',
    description: 'Order goods, receive stock and pay suppliers.',
    icon: PackageCheck,
  },
  {
    path: '/pos',
    label: 'Sell at counter (POS)',
    description: 'Scan or find products, take payment and print a receipt.',
    icon: ShoppingCart,
  },
  {
    path: '/sales-inventory',
    label: 'Sales & Inventory',
    description: 'Manage products, customers, orders, stock and invoices.',
    icon: Boxes,
  },
  {path: '/marketing', label: 'Customer outreach', description: 'Find loyal buyers and prepare customer messages.', icon: BookOpen },
  {
    path: '/analytics',
    label: 'Sales insights',
    description: 'Find best sellers, loyal buyers, slow stock and reliable suppliers.',
    icon: BarChart3,
  },
  {
    path: '/settlements',
    label: 'Courier & bank payments',
    description: 'Check if couriers and banks paid you the right amount.',
    icon: GitCompareArrows,
  },
  { path: '/accounting', label: 'Accounting', description: 'Record income, costs, assets and money owed.', icon: BookOpen },
  { path: '/reconciliation', label: 'Check records', description: 'Find missing records and money that does not match.', icon: CheckCircle2 },
  {
    path: '/cash-flow',
    label: 'Cash planning',
    description: 'See whether you will have enough cash for upcoming bills.',
    icon: ChartNoAxesCombined,
  },
  {
    path: '/profitability',
    label: 'Profit & costs',
    description: 'See what you earn per product and how many sales cover your costs.',
    icon: FlaskConical,
  },
  {
    path: '/karobar-score',
    label: 'Shop health',
    description: 'See what is going well and what records need attention.',
    icon: Gauge,
  },
  {
    path: '/fxtrace',
    label: 'Foreign payments',
    description: 'Track foreign invoices, fees and rupees received.',
    icon: ArrowLeftRight,
  },
  {
    path: '/documents',
    label: 'Receipts & bills',
    description: 'Attach and check receipts, bills and payment documents.',
    icon: FileCheck,
  },
  {
    path: '/khata',
    label: 'Khata & dues',
    description: 'See who owes you, what you owe and which bills are due.',
    icon: BookOpen,
  },
  {
    path: '/exports',
    label: 'Download reports',
    description: 'Download your reports as Excel or CSV.',
    icon: FileSpreadsheet,
  },
]

const toolSearchAliases: Record<string, string> = {
  '/catalogue': 'catalogue sku variants barcode', '/purchases': 'purchasing receiving purchase order', '/pos': 'checkout counter point of sale',
  '/analytics': 'analytics segmentation rfm abc xyz', '/settlements': 'settlement detective reconciliation cod', '/cash-flow': 'cash flow radar forecast',
  '/profitability': 'profitability lab margin break even', '/karobar-score': 'karobar score readiness', '/fxtrace': 'fxtrace currency exchange',
  '/documents': 'document verification receipts', '/khata': 'khata aging udhaar ledger', '/exports': 'exports reports excel csv',
}

const navigation = [
  { path: '/', label: 'Shop Overview', icon: LayoutDashboard },
  ...modules.map(({ path, label, icon }) => ({ path, label, icon })),
]

function Dashboard({ chooseShop = false, onChooseDone = () => {} }: {chooseShop?: boolean; onChooseDone?: () => void} = {}) {
  const [businessData, setBusinessData] = useState<SharedBusinessData | null>(null)
  const [dataLoadError, setDataLoadError] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [creating, setCreating] = useState(false)
  const [showNewBusiness, setShowNewBusiness] = useState(false)
  const [welcomeStage, setWelcomeStage] = useState<'start' | 'demo' | 'new'>('start')
  const welcomeHeadingRef = useRef<HTMLHeadingElement>(null)
  const goToWelcomeStage = (stage: 'start' | 'demo' | 'new') => { setStatus(''); setWelcomeStage(stage) }
  useEffect(() => { if (welcomeStage !== 'start') welcomeHeadingRef.current?.focus() }, [welcomeStage])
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
      if (hasSampleData) {
        if (!window.confirm('Start a new business? Your current demo will be downloaded as a backup first.')) return
        downloadBackup(await getAllBusinessData())
      }
      await createEmptyBusiness(businessName, businessType, hasSampleData)
      await refreshBusinessData()
      window.dispatchEvent(new Event('karobar:close-tutorial'))
      setBusinessName('')
      setBusinessType('')
      onChooseDone()
      setStatus('Business created. Add your products to begin.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The business workspace could not be created.')
    } finally {
      setCreating(false)
    }
  }

  // Sample data is explicitly opt-in and always replaces the current workspace.
  const loadSampleData = async (demoType: 'clothing' | 'kiryana') => {
    if (creating) return
    setCreating(true)
    try {
      const existing = await getAllBusinessData()
      if (existing.businessProfiles.length) {
        if (existing.businessProfiles[0].provenance !== 'demo') throw Error('Your business records were not replaced.')
        if (!window.confirm('Switch demo shops? Your current demo will download as a backup first.')) return
        downloadBackup(existing)
      }
      await replaceAllBusinessData(await (await import('./data/demoReady')).readyDemo(demoType==='kiryana'?createKiryanaDemo():createTutorialData()))
      try { localStorage.setItem('karobar-tutorial-step','0') } catch { /* optional */ }
      window.dispatchEvent(new Event('karobar:open-tutorial'))
      await refreshBusinessData()
      onChooseDone()
      setStatus('Demo shop ready.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not open demo shop.')
    } finally { setCreating(false) }
  }

  const resetSampleData = async () => {
    if (!hasSampleData) return
    if (!window.confirm('Reset this demo to its original records? Your changes will download as a backup first.')) return

    try {
      const existing = await getAllBusinessData()
      if (existing.businessProfiles[0]?.provenance !== 'demo') throw Error('Your business records were not replaced.')
      downloadBackup(existing)
      await replaceAllBusinessData(await (await import('./data/demoReady')).readyDemo(businessData?.businessProfiles[0]?.id === 'business-kiryana-demo' ? createKiryanaDemo() : businessData?.businessProfiles[0]?.id === 'business-tutorial' ? createTutorialData() : businessData?.businessProfiles[0]?.id === 'business-j-reference' ? createJReferenceData() : createDemoBusinessData()))
      await refreshBusinessData()
      try { localStorage.setItem('karobar-tutorial-step','0') } catch { /* optional */ }
      window.dispatchEvent(new Event('karobar:close-tutorial'))
      setStatus('Demo restored to original records.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The sample business could not be reset.')
    }
  }

  const switchDemo=async()=>{
    if(!hasSampleData||!window.confirm('Switch demo shops? This replaces only the current demo records.'))return
    try{
      const existing=await getAllBusinessData()
      if(existing.businessProfiles[0]?.provenance!=='demo')throw Error('Your real business was not replaced.')
      downloadBackup(existing)
      await replaceAllBusinessData(await (await import('./data/demoReady')).readyDemo(existing.businessProfiles[0].id==='business-kiryana-demo'?createTutorialData():createKiryanaDemo()))
      try{localStorage.setItem('karobar-tutorial-step','0')}catch{/* optional */}
      window.dispatchEvent(new Event('karobar:open-tutorial'))
      await refreshBusinessData()
      setStatus('Demo shop switched.')
    }catch(error){setStatus(error instanceof Error?error.message:'Could not switch demo.')}
  }
  const startOver = async () => {
    if (creating) return
    const current = await getAllBusinessData().catch(() => null)
    const profile = current?.businessProfiles[0]
    if (!current || !profile) { setStatus('Could not open this shop.'); return }
    if (!window.confirm('Start over? All business records on this device will be removed. A backup file will download first.')) return
    setCreating(true)
    try {
      downloadBackup(current)
      await clearLocalBusinessData(profile.id)
      try { localStorage.removeItem('karobar-tutorial-step'); localStorage.removeItem('karobar-tutorial-open'); sessionStorage.removeItem('karobar-startup-seen') } catch { /* optional */ }
      window.dispatchEvent(new Event('karobar:close-tutorial'))
      setShowNewBusiness(false)
      setWelcomeStage('start')
      onChooseDone()
      await refreshBusinessData()
      setStatus('Shop cleared. Choose a demo or start a new business.')
    } catch(error) {
      setStatus(error instanceof Error ? error.message : 'Could not start over. Your records were not cleared.')
    } finally { setCreating(false) }
  }
  const exportData = async () => {
    try {
      const data = await getAllBusinessData()
      if (!data.businessProfiles.length) {
        throw new Error('Create or restore a business before exporting data.')
      }
      downloadBackup(data)
      setStatus('Backup downloaded. Keep it somewhere safe.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The backup could not be created.')
    }
  }

  const restoreData = async (file: File) => {
    try {
      const data = parseBackupFile(await file.text())
      const current = await getAllBusinessData()
      if (current.businessProfiles.length) {
        if (!window.confirm('Replace this shop with the backup? A copy of your current shop will download first.')) return
        downloadBackup(current)
      }
      await replaceAllBusinessData(data)
      await refreshBusinessData()
      onChooseDone()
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
  const selecting = chooseShop && hasSampleData
  const showWelcome = !hasBusiness || selecting

  return (
    <div className="page-content dashboard-content">
      {hasBusiness && !selecting && <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />SHOP OVERVIEW</div>
          <h1>Shop Overview</h1>
          <p className="page-description">Sales, stock and cash flow at a glance.</p>
        </div>
      </div>}

      {hasBusiness && !selecting && <div className="compact-workspace"><h2>{business?.name}</h2>{hasSampleData && <span className="preview-badge">Demo shop</span>}<span>{businessData?.products.length} products · {businessData?.orders.length} orders</span>{hasSampleData && <button className="secondary-button" type="button" onClick={() => setShowNewBusiness(true)}>Start my business</button>}{hasSampleData && <button className="secondary-button" type="button" onClick={() => window.dispatchEvent(new Event('karobar:choose-shop'))}>Choose shop</button>}<button className="secondary-button workspace-backup-button" type="button" onClick={() => void exportData()}><Download size={15}/> Back up</button><button className="text-button" type="button" onClick={() => window.dispatchEvent(new Event('karobar:open-tutorial'))}>Tutorial</button></div>}
      {!loading && !dataLoadError && (showWelcome || (hasSampleData && showNewBusiness)) && (
        <section className="onboarding-panel">
          {showWelcome && <>
            <div className="first-launch-brand"><span className="brand-mark">K</span><strong>KAROBAR IQ</strong></div>
            {welcomeStage !== 'start' && <button className="welcome-back" type="button" disabled={creating} onClick={() => goToWelcomeStage('start')}><ChevronLeft size={17} />Back</button>}
            <h1 ref={welcomeHeadingRef} tabIndex={-1}>{welcomeStage === 'demo' ? 'Choose a demo shop' : welcomeStage === 'new' ? 'Create your business' : 'Welcome to KAROBAR IQ'}</h1>
            {welcomeStage === 'start' && <div className="welcome-options">
              <button className="welcome-choice welcome-choice-featured" type="button" onClick={() => goToWelcomeStage('demo')}><span className="welcome-choice-icon"><BookOpen size={26} aria-hidden="true"/></span><strong>Learn with a demo shop</strong><small>Try a ready-made shop with a step-by-step tutorial.</small><ChevronRight className="welcome-choice-arrow" size={20} aria-hidden="true"/></button>
              <button className="welcome-choice" type="button" onClick={() => goToWelcomeStage('new')}><span className="welcome-choice-icon"><Building2 size={26} aria-hidden="true"/></span><strong>Start my business</strong><small>Set up your shop with your own products and records.</small><ChevronRight className="welcome-choice-arrow" size={20} aria-hidden="true"/></button>
            </div>}
            {selecting && welcomeStage === 'start' && <button className="welcome-back" type="button" onClick={onChooseDone}>Continue current shop</button>}
            {welcomeStage === 'demo' && <div className="welcome-options">
              <button className="welcome-choice welcome-choice-featured" type="button" disabled={creating} onClick={() => void loadSampleData('clothing')}><span className="welcome-choice-icon"><Shirt size={26} aria-hidden="true"/></span><strong>Clothing shop</strong><small>Products, sizes, orders, couriers and payments.</small><ChevronRight className="welcome-choice-arrow" size={20} aria-hidden="true"/></button>
              <button className="welcome-choice" type="button" disabled={creating} onClick={() => void loadSampleData('kiryana')}><span className="welcome-choice-icon grocery"><ShoppingBasket size={26} aria-hidden="true"/></span><strong>Kiryana shop</strong><small>Groceries, cash sales, udhaar and suppliers.</small><ChevronRight className="welcome-choice-arrow" size={20} aria-hidden="true"/></button>
            </div>}
          </>}
          {hasBusiness && !selecting && <h2>Start my business</h2>}
          {((showWelcome && welcomeStage === 'new') || (hasBusiness && !selecting && showNewBusiness)) && <form className="onboarding-form" onSubmit={event => { event.preventDefault(); if (!creating && businessName.trim()) void createBusiness() }}>
            <label>Business name<input required value={businessName} onChange={event => setBusinessName(event.target.value)} placeholder="Your shop name"/></label>
            <label>Business type (optional)<input value={businessType} onChange={event => setBusinessType(event.target.value)} placeholder="Clothing, grocery, etc."/></label>
            <button className="button-primary" type="submit" disabled={creating || !businessName.trim()}>{creating ? 'Creating…' : 'Create business'}</button>
            {hasBusiness && !selecting && <button className="secondary-button" type="button" disabled={creating} onClick={() => setShowNewBusiness(false)}>Cancel</button>}
          </form>}
        </section>
      )}

      {loading ? (
        <section className="workspace-state-card" role="status" aria-live="polite">
          <span className="workspace-state-indicator" />
          <div><strong>Opening your shop</strong><p>Loading saved business records from this device…</p></div>
        </section>
      ) : dataLoadError && !businessData ? (
        <section className="workspace-state-card workspace-state-error" role="alert">
          <div><strong>Couldn’t open your shop</strong><p>{dataLoadError}</p></div>
          <button className="secondary-button" type="button" onClick={() => void refreshBusinessData()}>Try again</button>
        </section>
      ) : hasBusiness && !selecting ? <CommandCentre data={businessData} /> : null}

      {((hasBusiness && !selecting) || welcomeStage === 'new') && <details className="data-actions dashboard-disclosure">
        <summary id="data-actions-title">{hasBusiness && !selecting ? 'Manage this workspace' : 'Restore an existing backup'}</summary>
        <div className="section-title-row">
          <div><span className="section-kicker">YOUR BACKUP</span></div>
          <span className="section-aside">Saved on this device</span>
        </div>
        <div className="action-grid">
          <button className="data-action" type="button" onClick={() => restoreInputRef.current?.click()}><span className="data-action-icon"><Upload size={17} /></span><span><strong>Restore backup</strong><small>Open a saved backup file</small></span></button>
          <button className="data-action" type="button" onClick={() => void exportData()} disabled={!hasBusiness}><span className="data-action-icon"><Download size={17} /></span><span><strong>Export backup</strong><small>Download a copy of your whole shop</small></span></button>
          {hasSampleData&&<button className="data-action" type="button" onClick={()=>void switchDemo()}><span><strong>Switch to {business?.id==='business-kiryana-demo'?'clothing':'kiryana'} demo</strong><small>Replace current demo only</small></span></button>}
          {hasSampleData && <button className="data-action" type="button" onClick={() => void resetSampleData()}><span className="data-action-icon"><RotateCcw size={17} /></span><span><strong>Reset demo shop</strong><small>Restore original records and keep a backup</small></span></button>}
          {hasBusiness && !selecting && <button className="data-action reset-workspace-action" type="button" disabled={creating} onClick={() => void startOver()}><span className="data-action-icon"><RotateCcw size={17}/></span><span><strong>Start over</strong><small>Back up, clear this shop and return to welcome</small></span></button>}
          <input ref={restoreInputRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void restoreData(file)
          }} />
        </div>
      </details>}
      {status && <div className="data-status" role="status"><CheckCircle2 size={15} /><span>{status}</span></div>}

      {hasBusiness && !selecting && <details className="module-section dashboard-disclosure"><summary id="modules-heading">Business tools</summary>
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
      </details>}

      {((hasBusiness && !selecting) || welcomeStage === 'new') && <section className="trust-note" aria-label="Data storage">
        <span className="trust-icon"><ArrowDownLeft size={16} /></span>
        <p><strong>Saved on this device only.</strong> Download a backup file to keep a safe copy before changing devices.</p>
      </section>}
    </div>
  )
}

function PageNotFound() {
  return <div className="page-content not-found"><span className="section-kicker">PAGE NOT FOUND</span><h1>That page doesn’t exist.</h1><p className="page-description">Choose a tool from the menu.</p><NavLink className="button-primary" to="/">Go to Shop Overview <ArrowUpRight size={15} /></NavLink></div>
}

function ApplicationShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [navSearch, setNavSearch] = useState('')
  const [tutorialOpen, setTutorialOpen] = useState(() => { try { return localStorage.getItem('karobar-tutorial-open') === 'yes' } catch { return false } })
  const [tutorialSession, setTutorialSession] = useState(0)
  const [workspaceReady, setWorkspaceReady] = useState<boolean|null>(null)
  const [chooseShop,setChooseShop]=useState(false)
  const firstWorkspaceCheck=useRef(true)
  const finishWelcome=()=>{setChooseShop(false);try{sessionStorage.setItem('karobar-startup-seen','yes')}catch{/* optional */}}
  const [workspaceError, setWorkspaceError] = useState('')
  const [chai, setChai] = useState<number|null>(null)
  const jokes = ['Stock gin lo, phir chai pi lo.','Udhar ki mithai, cash ki chai.','Barcode scan karo, andaaza nahi lagao!','Profit ka hisaab pehle, samosay baad mein.','Dukaan ka hisaab saaf, chai ka cup bhi saaf.']
  useEffect(() => {
    let active=true
    const refresh=()=>{void getAllBusinessData().then(data=>{if(active){
      const profile=data.businessProfiles[0]
      if(firstWorkspaceCheck.current){
        firstWorkspaceCheck.current=false
        let seen=false;try{seen=sessionStorage.getItem('karobar-startup-seen')==='yes'}catch{/* optional */}
        if(profile?.provenance==='demo'&&!seen)setChooseShop(true)
      }
      if(profile)try{sessionStorage.setItem('karobar-startup-seen','yes')}catch{/* optional */}
      setWorkspaceReady(Boolean(profile));setWorkspaceError('')
    }}).catch(()=>{if(active)setWorkspaceError('Could not open saved records. Reload or restore a backup.')})}
    refresh()
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT,refresh)
    return()=>{active=false;window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT,refresh)}
  },[])
  useEffect(()=>{const open=()=>setChooseShop(true);window.addEventListener('karobar:choose-shop',open);return()=>window.removeEventListener('karobar:choose-shop',open)},[])
  useEffect(()=>{try{localStorage.setItem('karobar-tutorial-open',tutorialOpen?'yes':'no')}catch{/* optional */}},[tutorialOpen])
  useEffect(() => {
    const open = () => { setTutorialOpen(true); setTutorialSession(n => n + 1) }
    const close=()=>setTutorialOpen(false)
    window.addEventListener('karobar:open-tutorial', open)
    window.addEventListener('karobar:close-tutorial', close)
    return () => {window.removeEventListener('karobar:open-tutorial', open);window.removeEventListener('karobar:close-tutorial', close)}
  }, [])
  const mobileNavRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const currentPage = modules.find((module) => module.path === location.pathname)
  const pageTitle = currentPage?.label ?? (location.pathname === '/' ? 'Shop Overview' : 'Workspace')

  const closeMobileNav = () => { setMobileNavOpen(false); setNavSearch('') }
  const matchesTool = (path: string) => {
    const item = navigation.find(entry => entry.path === path)
    const description = modules.find(module => module.path === path)?.description ?? ''
    const searchable = `${item?.label ?? ''} ${description} ${path.replaceAll('-', ' ')} ${toolSearchAliases[path] ?? ''}`.toLowerCase()
    return navSearch.trim().toLowerCase().split(/\s+/).every(word => searchable.includes(word))
  }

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

  if (workspaceError) return <div className="first-launch-screen"><Dashboard/></div>
  if (workspaceReady === null) return <div className="first-launch-screen" role="status">Opening your shop…</div>
  if (!workspaceReady || chooseShop) return location.pathname !== '/' ? <Navigate to="/" replace/> : <div className="first-launch-screen"><Dashboard chooseShop={chooseShop} onChooseDone={finishWelcome}/></div>
  return (
    <div className={`app-shell${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
      {mobileNavOpen && <button className="nav-backdrop" aria-label="Close navigation" onClick={closeMobileNav} />}
      <aside ref={mobileNavRef} className={`sidebar${mobileNavOpen ? ' sidebar-open' : ''}`} aria-label="Main navigation">
        {mobileNavOpen && <button className="sidebar-close" type="button" aria-label="Close navigation" onClick={closeMobileNav}><X size={18} /></button>}
        <NavLink className="brand" to="/" onClick={closeMobileNav}>
          <span className="brand-mark" aria-hidden="true">K</span>
          <span className="brand-copy"><strong>KAROBAR <span>IQ</span></strong><small>Sales, stock and money</small></span>
        </NavLink>

        <button type="button" className="sidebar-collapse" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!sidebarCollapsed} onClick={() => { setSidebarCollapsed((value) => !value); setNavSearch('') }}><Menu size={17}/><span>Hide menu</span></button>
        {!sidebarCollapsed && <label className="sidebar-search"><Search size={15}/><input aria-label="Find a tool" placeholder="Find a tool…" value={navSearch} onChange={(event) => setNavSearch(event.target.value)} /></label>}
        <nav className="side-nav" aria-label="Modules">
          {[
            { label: 'Overview', paths: ['/'] },
            { label: 'Run your shop', paths: ['/catalogue', '/purchases', '/pos', '/sales-inventory'] },
            { label: 'Money & payments', paths: ['/accounting', '/settlements', '/reconciliation', '/cash-flow', '/khata', '/fxtrace'] },
            { label: 'Understand your shop', paths: ['/analytics', '/marketing', '/profitability', '/karobar-score'] },
            { label: 'Records & tools', paths: ['/documents', '/exports'] },
          ].map((group) => ({ ...group, paths: group.paths.filter(matchesTool) })).filter((group) => group.paths.length > 0).map((group) => <div className="nav-group" key={group.label}><div className="workspace-label">{group.label}</div>{group.paths.map((path) => {
            const item = navigation.find((entry) => entry.path === path)
            if (!item) return null
            const Icon = item.icon
            return <NavLink className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`} to={path} onClick={closeMobileNav} key={path} end={path === '/'} title={item.label} aria-label={item.label}><Icon size={17} strokeWidth={1.8} /><span>{item.label}</span></NavLink>
          })}</div>)}
        </nav>
        {!sidebarCollapsed && navSearch.trim() && !navigation.some(item => matchesTool(item.path)) && <p className="nav-empty" role="status">No tools found. Try sales, stock or payments.</p>}

        <div className="sidebar-bottom">
          <button type="button" className="sidebar-collapse" onClick={() => { setTutorialOpen(true); closeMobileNav() }}><BookOpen size={16}/><span>Tutorial</span></button>
          <button type="button" className="sidebar-collapse" aria-label="Chai break" onClick={()=>{setChai(chai===null?0:(chai+1)%jokes.length);closeMobileNav()}}><Coffee size={16}/><span>Chai break</span></button>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button ref={menuButtonRef} className="menu-toggle" type="button" aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(!mobileNavOpen)}>
              {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <div className="breadcrumb"><span>My shop</span><span className="breadcrumb-slash">/</span><strong>{pageTitle}</strong></div>
          </div>
          <div className="topbar-actions">
            <div className="topbar-quick-links" aria-label="Quick actions">
              <NavLink className="topbar-action-link" to="/pos">New sale</NavLink>
              <NavLink className="topbar-action-link" to="/settlements">Import payments</NavLink>
              <NavLink className="topbar-action-link" to="/exports">Reports</NavLink>
            </div>
            <BusinessSearch/>
            <AskKarobarAssistant />
            <div className="topbar-status"><span className="status-indicator"/>Saved on this device</div>
          </div>
        </header>

        {chai !== null && <section className="chai-panel"><Coffee size={22}/><div><strong>Chai break ☕</strong><p>{jokes[chai]}</p></div><button className="secondary-button" onClick={()=>setChai((chai+1)%jokes.length)}>Another one</button><button className="icon-button" aria-label="Close chai break" onClick={()=>setChai(null)}><X size={16}/></button></section>}
        {tutorialOpen && <BusinessTutorial key={tutorialSession} onClose={() => setTutorialOpen(false)} />}
        <Suspense fallback={<div className="page-content" role="status">Opening page…</div>}><Routes>
          <Route path="/" element={<Dashboard />} />
          {modules.map((module) => <Route path={module.path} element={module.path === '/sales-inventory' ? <SalesInventoryPage key={location.search} /> : module.path === '/marketing' ? <CustomerMarketingPage /> : module.path === '/analytics' ? <AnalyticsPage /> : module.path === '/catalogue' ? <CataloguePage key={location.search} /> : module.path === '/purchases' ? <PurchasesPage /> : module.path === '/pos' ? <POSPage /> : module.path === '/settlements' ? <SettlementDetectivePage /> : module.path === '/accounting' ? <AccountingPage /> : module.path === '/reconciliation' ? <RecordChecksPage /> : module.path === '/cash-flow' ? <CashFlowRadarPage /> : module.path === '/profitability' ? <ProfitabilityLabPage /> : module.path === '/karobar-score' ? <KarobarScorePage /> : module.path === '/documents' ? <ReceiptVerificationPage /> : module.path === '/khata' ? <KhataPage key={location.search} /> : module.path === '/exports' ? <ExportsPage /> : <FXTracePage />} key={module.path} />)}
          <Route path="/cloud" element={<Navigate to="/" replace />} />
          <Route path="*" element={<PageNotFound />} />
        </Routes></Suspense>


        <footer className="page-footer"><span>KAROBAR IQ <span className="footer-separator">·</span> Sales, stock and money</span><span>Saved on this device</span></footer>
      </main>
    </div>
  )
}

function App() {
  return <BrowserRouter><ApplicationShell /></BrowserRouter>
}

export default App


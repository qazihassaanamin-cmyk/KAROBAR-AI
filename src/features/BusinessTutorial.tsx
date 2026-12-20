import { useEffect,useState } from 'react'
import { getAllBusinessData } from '../services/database'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'

const steps = [
  ['/', 'Your shop', 'See how much you sold, what you earned and what needs attention.', 'Change the date range to see your sales.'],
  ['/catalogue', 'Products', 'Add items, sizes, prices and barcodes.', 'Click Add product. Enter a name, SKU, price and opening stock, then save. You can edit the demo freely.'],
  ['/purchases', 'Buy stock', 'Order goods from a supplier and record what arrives.', 'Click New purchase order, select a supplier and product, then enter quantity and cost. Save and receive the order.'],
  ['/pos', 'Make a sale', 'Find an item, add it to the cart and choose how the buyer pays.', 'Search by name or scan a barcode, add an item, select Cash, then Post sale & preview receipt. Print or close the receipt.'],
  ['/pos', 'Speak to add items', 'Use your voice in Urdu or English to add a product or prepare an invoice.', 'Click Speak to sell beside Scan barcode. Check the items, add them to the cart and choose payment. You can type instead.'],
  ['/sales-inventory', 'Sales and stock', 'See orders, customers and items in stock.', 'Find an order and check its delivery status.'],
  ['/settlements', 'Match money', 'Check whether the courier or bank paid you the right amount.', 'If you use couriers, import courier and bank statements. For a local shop, review bank payments or skip this page.'],
  ['/cash-flow', 'Money coming in and going out', 'Check whether you have enough money for upcoming bills.', 'Review the cash forecast.'],
  ['/khata', 'Who owes money?', 'See money owed by customers and money you owe suppliers.', 'Open a customer ledger.'],
  ['/fxtrace', 'Foreign payments', 'Track foreign invoices, fees and rupees received.', 'If you sell abroad, review an invoice and payout. A local shop can skip this page.'],
  ['/analytics', 'Understand your sales', 'Find best-selling items and loyal buyers.', 'Change the filters and open a sales group.'],
  ['/marketing', 'Customer outreach', 'Find regular buyers and people who have not bought recently.', 'Prepare a message and copy it.'],
  ['/profitability', 'Profit', 'Check how much you earn after costs.', 'Try a price or cost change in the calculator.'],
  ['/karobar-score', 'Shop health', 'See what records you still need to add.', 'Review a suggestion.'],
  ['/documents', 'Receipts and bills', 'Attach a photo or PDF to a business record.', 'Open a receipt, check its details and click Confirm & verify.'],
  ['/accounting', 'Accounting', 'Record money in and out. Check that both sides balance.', 'Open Profit & loss to see the demo accounts. Review new entries before posting.'],
  ['/reconciliation', 'Check your records', 'Find missing links and money that does not add up.', 'Open a record that needs checking.'],
  ['/', 'Back up your shop', 'Keep a copy of your shop in a safe place.', 'Open Manage this workspace and choose Export backup. Keep the downloaded file.'],
  ['/exports', 'Keep a copy', 'Download a report or a backup of your shop.', 'Export a report as Excel or CSV.'],
  ['/', 'Chai break', 'You have seen the main tools. Practise as much as you like.', 'Open Chai break in the menu for a little shopkeeper humour.'],
] as const

export default function BusinessTutorial({ onClose }: { onClose: () => void }) {
  const navigate=useNavigate()
  const location=useLocation()
  const [index, setIndex] = useState(() => {
    try { const saved = Number(localStorage.getItem('karobar-tutorial-step')); return Number.isInteger(saved) && saved >= 0 && saved < steps.length ? saved : 0 } catch { return 0 }
  })
  const [mobileExpanded, setMobileExpanded] = useState(false)
  const [demoKind,setDemoKind]=useState<'kiryana'|'clothing'|'other'>('other')
  useEffect(()=>{let active=true;void getAllBusinessData().then(data=>{if(active){const id=data.businessProfiles[0]?.id;setDemoKind(id==='business-kiryana-demo'?'kiryana':id==='business-tutorial'?'clothing':'other')}}).catch(()=>{});return()=>{active=false}},[])
  const [path, title, description, defaultAction] = steps[index]
  const action=title==='Speak to add items'?defaultAction:demoKind==='kiryana'?({
    '/catalogue':'Find Atta 5 kg bag. Check its price, stock and barcode; try adding another grocery item.',
    '/purchases':'Open the received sugar order, then create a new order from the grocery distributor.',
    '/pos':'Scan or search KIR-ATTA. Add it to the cart, choose Cash or Credit, and print a receipt.',
    '/khata':'Open Nadeem’s khata. See the part payment and remaining udhaar; record another payment.',
    '/settlements':'Most local sales use cash or wallet. Review bank payments, or skip if you do not use couriers.',
    '/analytics':'Compare staple foods, dairy and snacks. Find what is selling and what needs reordering.',
    '/accounting':'Review shop sales, supplier purchase, cash receipts and credit entries before posting.',
  } as Record<string,string>)[path]??defaultAction:demoKind==='clothing'&&path==='/settlements'?'Download and import the practice courier Excel, then the bank Excel. Match the payments and review differences.':defaultAction
  const move = (next: number) => { setIndex(next); navigate(steps[next][0]); try { localStorage.setItem('karobar-tutorial-step', String(next)) } catch { /* tutorial works without storage */ } }
  return <section className={'tutorial-panel' + (mobileExpanded ? ' tutorial-mobile-expanded' : '')} aria-label="Shop tutorial">
    <div className="tutorial-heading"><BookOpen size={19}/><strong className="tutorial-desktop-heading">Learn KAROBAR · {index + 1} / {steps.length}</strong><button type="button" className="tutorial-mobile-toggle" aria-expanded={mobileExpanded} aria-controls="tutorial-step-content" onClick={() => setMobileExpanded(v => !v)}><span><small>Learn KAROBAR · {index + 1}/{steps.length}</small><strong>{title}</strong></span><ChevronDown size={16}/></button><button className="icon-button" type="button" onClick={onClose} aria-label="Close tutorial"><X size={18}/></button></div>
    <progress max={steps.length} value={index + 1} aria-label="Tutorial progress"/>
    <div id="tutorial-step-content" className="tutorial-step-content"><h2>{title}</h2><p>{description}</p><p><strong>Try:</strong> {action}</p>{location.pathname!==path&&<p>Open this page to try the step.</p>}
    <div className="tutorial-actions">
      <button type="button" className="secondary-button" disabled={!index} onClick={() => move(index - 1)}><ChevronLeft size={15}/>Back</button>
      <NavLink className="button-primary" to={path}>Open page</NavLink>
      <button type="button" className="secondary-button" onClick={() => window.dispatchEvent(new CustomEvent('karobar:open-assistant', { detail: { question: `Explain how to use ${title} in KAROBAR IQ in very simple English.` } }))}>Ask AI</button>
      <button type="button" className="secondary-button" onClick={() => index === steps.length - 1 ? (setIndex(0), (()=>{try{localStorage.setItem('karobar-tutorial-step','0')}catch{/* optional */}})(), onClose()) : move(index + 1)}>{index === steps.length - 1 ? 'Finish' : 'Next'}<ChevronRight size={15}/></button>
    </div></div>
  </section>
}

import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react'

const steps = [
  ['/', 'Your shop', 'See how much you sold, what you earned and what needs attention.', 'Change the date range to see your sales.'],
  ['/catalogue', 'Products', 'Add items, sizes, prices and barcodes.', 'Open a product and check its stock.'],
  ['/purchases', 'Buy stock', 'Order goods from a supplier and record what arrives.', 'Open a purchase order and review its bill.'],
  ['/pos', 'Make a sale', 'Find an item, add it to the cart and choose how the buyer pays.', 'Try a sale in the demo shop and print its receipt.'],
  ['/sales-inventory', 'Sales and stock', 'See orders, customers and items in stock.', 'Find an order and check its delivery status.'],
  ['/settlements', 'Match money', 'Check whether the courier or bank paid you the right amount.', 'Review a payment match or import a bank file.'],
  ['/cash-flow', 'Money coming in and going out', 'Check whether you have enough money for upcoming bills.', 'Review the cash forecast.'],
  ['/khata', 'Who owes money?', 'See money owed by customers and money you owe suppliers.', 'Open a customer ledger.'],
  ['/fxtrace', 'Foreign payments', 'Track foreign invoices, fees and rupees received.', 'Review an invoice and its payout.'],
  ['/analytics', 'Understand your sales', 'Find best-selling items and loyal buyers.', 'Change the filters and open a sales group.'],
  ['/marketing', 'Customer outreach', 'Find regular buyers and people who have not bought recently.', 'Prepare a message and copy it.'],
  ['/profitability', 'Profit', 'Check how much you earn after costs.', 'Try a price or cost change in the calculator.'],
  ['/karobar-score', 'Shop health', 'See what records you still need to add.', 'Review a suggestion.'],
  ['/documents', 'Receipts and bills', 'Attach a photo or PDF to a business record.', 'Try uploading a sample receipt.'],
  ['/reconciliation', 'Check your records', 'Find missing links and money that does not add up.', 'Open a record that needs checking.'],
  ['/exports', 'Keep a copy', 'Download a report or a backup of your shop.', 'Export a report as Excel or CSV.'],
] as const

export default function BusinessTutorial({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(() => {
    try { const saved = Number(localStorage.getItem('karobar-tutorial-step')); return Number.isInteger(saved) && saved >= 0 && saved < steps.length ? saved : 0 } catch { return 0 }
  })
  const [path, title, description, action] = steps[index]
  const move = (next: number) => { setIndex(next); try { localStorage.setItem('karobar-tutorial-step', String(next)) } catch { /* tutorial works without storage */ } }
  return <section className="tutorial-panel" aria-label="Shop tutorial">
    <div className="tutorial-heading"><BookOpen size={19}/><strong>Learn KAROBAR · {index + 1} / {steps.length}</strong><button className="icon-button" type="button" onClick={onClose} aria-label="Close tutorial"><X size={18}/></button></div>
    <progress max={steps.length} value={index + 1} aria-label="Tutorial progress"/>
    <h2>{title}</h2><p>{description}</p><p><strong>Try:</strong> {action}</p>
    <div className="tutorial-actions">
      <button type="button" className="secondary-button" disabled={!index} onClick={() => move(index - 1)}><ChevronLeft size={15}/>Back</button>
      <NavLink className="button-primary" to={path}>Open page</NavLink>
      <button type="button" className="secondary-button" onClick={() => window.dispatchEvent(new CustomEvent('karobar:open-assistant', { detail: { question: `Explain how to use ${title} in KAROBAR IQ in very simple English.` } }))}>Ask AI</button>
      <button type="button" className="secondary-button" onClick={() => index === steps.length - 1 ? (move(0), onClose()) : move(index + 1)}>{index === steps.length - 1 ? 'Finish' : 'Next'}<ChevronRight size={15}/></button>
    </div>
  </section>
}

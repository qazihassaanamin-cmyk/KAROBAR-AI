import VoiceAction from './VoiceAction'
import type { VoiceCartLine } from './VoiceEntry'
import BarcodeScanner from './BarcodeScanner'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Banknote, CreditCard, Search, ShoppingCart, Wallet, X, CheckCircle2, AlertCircle, Smartphone, Building2, Clock, RefreshCcw, Printer } from 'lucide-react'
import { getAllBusinessData } from '../services/database'
import { searchProducts, postSaleAtomic, openCashDrawerSession, closeCashDrawerSession, getOpenCashDrawerSession } from '../services/posRepository'
import { saveCustomer } from '../services/salesRepository'
import type { SharedBusinessData, TenderMethod } from '../types/data'
import { rupeesToMinor } from '../domain/sales'
import { tenderMethodLabel } from '../domain/pos'

const minorToRupees = (amountMinor: number) => (amountMinor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })

const TENDER_METHODS: TenderMethod[] = ['cash', 'card', 'bank_transfer', 'mobile_wallet', 'credit']

function CartItemKey(item: { productId: string; variantId?: string }) {
  return `${item.productId}|${item.variantId ?? ''}`
}

export default function POSPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [status, setStatus] = useState('')
  const [statusKind, setStatusKind] = useState<'info' | 'error' | 'success'>('info')

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Array<{
    id: string
    name: string
    sku: string
    barcode?: string
    variantId?: string
    variantDisplayName?: string
    attributes: Record<string, string>
    sellingPriceMinor: number
    availableOnHand: number
    locationId?: string
  }>>([])
  const [scannerOpen,setScannerOpen]=useState(false)
  const [searching, setSearching] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [posting, setPosting] = useState(false)

  const [cart, setCart] = useState<Array<{
    productId: string
    variantId?: string
    productName: string
    variantName: string
    sku: string
    barcode?: string
    unitPriceMinor: number
    quantity: number
    discountMinor: number
    locationId?: string
    attributes: Record<string, string>
    availableOnHand: number
  }>>([])

  const [customerId, setCustomerId] = useState<string | undefined>()
  const [customerName, setCustomerName] = useState('')
  const [notes, setNotes] = useState('')

  const [tenders, setTenders] = useState<Array<{ method: TenderMethod; amountMinor: number; reference: string; expectedSettlementDate?: string }>>([])
  const [editingTenderIndex, setEditingTenderIndex] = useState<number | null>(null)

  const [cashDrawer, setCashDrawer] = useState<{ open: boolean; sessionId?: string; openingCashMinor?: number }>({ open: false })
  const [cashDrawerAmount, setCashDrawerAmount] = useState('')
  const [closingAmount, setClosingAmount] = useState('')

  const [receiptModal, setReceiptModal] = useState<{ open: boolean; orderId?: string; invoiceNumber?: string; totalMinor?: number; subtotalMinor?: number; discountMinor?: number; changeDueMinor?: number; items?: typeof cart; tenders?: typeof tenders; cashier?: string; customerName?: string; date?: string }>({ open: false })
  const idempotencyKeyRef = useRef<string | null>(null)

  const searchInputRef = useRef<HTMLInputElement>(null)
  const receiptCloseRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!receiptModal.open) return
    const searchInput = searchInputRef.current
    receiptCloseRef.current?.focus()
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape') setReceiptModal({ open: false }) }
    window.addEventListener('keydown', dismiss)
    return () => { window.removeEventListener('keydown', dismiss); searchInput?.focus() }
  }, [receiptModal.open])

  useEffect(() => {
    let active = true
    void Promise.all([getAllBusinessData(), getOpenCashDrawerSession()])
      .then(([savedData, session]) => {
        if (!active) return
        setData(savedData)
        if (session) setCashDrawer({ open: true, sessionId: session.id, openingCashMinor: session.openingCashMinor })
      })
      .catch(() => { if (active) setStatus('Saved records could not be read.'); setStatusKind('error') })
    return () => { active = false }
  }, [])

  const subtotalMinor = useMemo(() => cart.reduce((sum, item) => sum + item.unitPriceMinor * item.quantity, 0), [cart])
  const discountMinor = useMemo(() => cart.reduce((sum, item) => sum + item.discountMinor, 0), [cart])
  const orderTotalMinor = useMemo(() => Math.max(0, subtotalMinor - discountMinor), [subtotalMinor, discountMinor])
  const totalTendered = useMemo(() => tenders.reduce((sum, t) => sum + t.amountMinor, 0), [tenders])
  const changeDue = useMemo(() => Math.max(0, totalTendered - orderTotalMinor), [totalTendered, orderTotalMinor])
  const tenderShortfall = useMemo(() => Math.max(0, orderTotalMinor - totalTendered), [orderTotalMinor, totalTendered])

  useEffect(() => {
    let active = true
    const q = searchQuery.trim()
    const timer = setTimeout(async () => {
      if (!q) { setSearchResults([]); setSearching(false); return }
      setSearching(true)
      try {
        const results = await searchProducts(q)
        if (active) setSearchResults(results.slice(0, 50))
      } catch (error) {
        if (active) {
          setSearchResults([])
          setStatus(error instanceof Error ? error.message : 'Product search failed.')
          setStatusKind('error')
        }
      } finally { if (active) setSearching(false) }
    }, 150)
    return () => { active = false; clearTimeout(timer) }
  }, [searchQuery, data])

  const addToCart = useCallback((result: typeof searchResults[number]) => {
    if (result.availableOnHand <= 0) {
      setStatus(`${result.sku} has no available stock.`); setStatusKind('error')
      return
    }
    const key = CartItemKey({ productId: result.id, variantId: result.variantId })
    setCart((current) => {
      const existing = current.find((item) => CartItemKey(item) === key)
      if (existing) {
        if (existing.quantity + 1 > result.availableOnHand) {
          setStatus(`Only ${result.availableOnHand} units of ${result.sku} are available.`); setStatusKind('error')
          return current
        }
        return current.map((item) => CartItemKey(item) === key ? { ...item, quantity: item.quantity + 1 } : item)
      }
      setStatus(`${result.sku} added to cart.`); setStatusKind('success')
      return [...current, {
        productId: result.id,
        variantId: result.variantId,
        productName: result.name,
        variantName: result.variantDisplayName ?? 'Default',
        sku: result.sku,
        barcode: result.barcode,
        unitPriceMinor: result.sellingPriceMinor,
        quantity: 1,
        discountMinor: 0,
        locationId: result.locationId,
        attributes: result.attributes,
        availableOnHand: result.availableOnHand,
      }]
    })
    setSearchQuery('')
    setSearchResults([])
    if (searchInputRef.current) searchInputRef.current.focus()
  }, [])

  const addVoiceCart=async(lines:VoiceCartLine[],businessId:string)=>{
    const latest=await getAllBusinessData()
    if(latest.businessProfiles[0]?.id!==businessId||data?.businessProfiles[0]?.id!==businessId)throw Error('Shop changed. Open voice again.')
    if(tenders.length)throw Error('Remove the payment before adding more items.')
    const next=cart.map(item=>({...item}))
    for(const line of lines){
      if(!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>1000000)throw Error('Enter a whole quantity for every item.')
      const variant=latest.productVariants?.find(v=>v.id===line.variantId&&v.active)
      if(!variant)throw Error('Choose an item for every row.')
      const result=(await searchProducts(variant.sku)).find(r=>r.variantId===variant.id)
      if(!result)throw Error('Item is unavailable.')
      const key=CartItemKey({productId:result.id,variantId:result.variantId})
      const existing=next.find(item=>CartItemKey(item)===key)
      if((existing?.quantity??0)+line.quantity>result.availableOnHand)throw Error('Only '+result.availableOnHand+' units of '+result.sku+' are available.')
      if(existing){if(existing.unitPriceMinor!==result.sellingPriceMinor)throw Error('Price changed. Remove the old item and try again.');existing.quantity+=line.quantity;existing.availableOnHand=result.availableOnHand}
      else next.push({productId:result.id,variantId:result.variantId,productName:result.name,variantName:result.variantDisplayName??'Default',sku:result.sku,barcode:result.barcode,unitPriceMinor:result.sellingPriceMinor,quantity:line.quantity,discountMinor:0,locationId:result.locationId,attributes:result.attributes,availableOnHand:result.availableOnHand})
    }
    setCart(next);setSearchQuery('');setStatus('Items added. Choose payment to finish.');setStatusKind('success')
  }

  const handleBarcode = async (code:string) => {
    setSearchQuery(code)
    try {
      const matches=(await searchProducts(code)).filter(row=>row.barcode===code||row.sku===code)
      if(matches.length===1)addToCart(matches[0])
      else {setStatus(matches.length?'More than one item matches. Choose an item.':'No exact barcode found.');setStatusKind('error')}
    } catch {setStatus('Barcode search failed.');setStatusKind('error')}
  }
  const updateQuantity = useCallback((index: number, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1) {
      setStatus('Quantity must be a whole number of 1 or more.'); setStatusKind('error')
      return
    }
    const item = cart[index]
    if (!item) return
    if (quantity > item.availableOnHand) {
      setStatus(`Only ${item.availableOnHand} units available.`); setStatusKind('error')
      return
    }
    setCart((current) => current.map((entry, i) => i === index ? { ...entry, quantity } : entry))
  }, [cart])

  const removeFromCart = useCallback((index: number) => {
    setCart((current) => current.filter((_, i) => i !== index))
    setStatus('Item removed from cart.'); setStatusKind('info')
  }, [])

  const clearCart = useCallback(() => {
    setCart([])
    setTenders([])
    setCustomerId(undefined)
    setCustomerName('')
    setNotes('')
    setStatus('Cart cleared.'); setStatusKind('info')
  }, [])

  const updateTender = useCallback((index: number, amountMinor: number, reference: string) => {
    if (!Number.isInteger(amountMinor) || amountMinor < 0) {
      setStatus('Tender amount must be a whole number.'); setStatusKind('error')
      return
    }
    setTenders((current) => current.map((t, i) => i === index ? { ...t, amountMinor, reference } : t))
    setEditingTenderIndex(null)
  }, [])

  const removeTender = useCallback((index: number) => {
    setTenders((current) => current.filter((_, i) => i !== index))
  }, [])

  const openDrawer = useCallback(async () => {
    const amount = rupeesToMinor(Number(cashDrawerAmount))
    if (!Number.isInteger(amount) || amount < 0) {
      setStatus('Enter a valid opening cash amount.'); setStatusKind('error')
      return
    }
    try {
      const session = await openCashDrawerSession('cashier-1', amount)
      setCashDrawer({ open: true, sessionId: session.id, openingCashMinor: amount })
      setCashDrawerAmount('')
      setStatus(`Cash drawer opened. Opening balance: PKR ${minorToRupees(amount)}.`); setStatusKind('success')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Cash drawer could not be opened.'); setStatusKind('error')
    }
  }, [cashDrawerAmount])

  const closeDrawer = useCallback(async () => {
    if (!cashDrawer.sessionId) {
      setStatus('No open cash drawer session.'); setStatusKind('error')
      return
    }
    const amount = rupeesToMinor(Number(closingAmount))
    if (!Number.isInteger(amount) || amount < 0) {
      setStatus('Enter a valid closing cash amount.'); setStatusKind('error')
      return
    }
    try {
      await closeCashDrawerSession(cashDrawer.sessionId, amount)
      setCashDrawer({ open: false })
      setClosingAmount('')
      setStatus(`Cash drawer closed. Closing balance: PKR ${minorToRupees(amount)}.`); setStatusKind('success')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Cash drawer could not be closed.'); setStatusKind('error')
    }
  }, [cashDrawer.sessionId, closingAmount])

  const postSale = useCallback(async () => {
    if (!cart.length) {
      setStatus('Add items to the cart before checkout.'); setStatusKind('error')
      return
    }
    if (tenderShortfall > 0) {
      setStatus(`Tender short by PKR ${minorToRupees(tenderShortfall)}. Add more payment.`); setStatusKind('error')
      return
    }
    if (changeDue > 0 && !tenders.some((t) => t.method === 'cash')) {
      setStatus('Cash tender is required to give change.'); setStatusKind('error')
      return
    }

    try {
      setPosting(true)
      idempotencyKeyRef.current ??= crypto.randomUUID()
      const receiptItems = cart.map((item) => ({ ...item }))
      const receiptTenders = tenders.map((tender) => ({ ...tender }))
      const receiptSubtotalMinor = cart.reduce((sum, item) => sum + item.unitPriceMinor * item.quantity, 0)
      const result = await postSaleAtomic({
        customerId,
        channel: 'pos',
        staffId: 'cashier-1',
        paymentMethod: tenders.length > 1 || tenders.some((t) => t.method !== 'cash') ? 'mixed' : tenders[0]?.method ?? 'cash',
        items: cart.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          locationId: item.locationId,
          quantity: item.quantity,
          discountMinor: item.discountMinor,
        })),
        discountMinor,
        shippingMinor: 0,
        tenders: tenders.map((t) => ({ method: t.method, amountMinor: t.amountMinor, reference: t.reference, expectedSettlementDate: t.expectedSettlementDate })),
        notes,
        idempotencyKey: idempotencyKeyRef.current,
        cashDrawerSessionId: cashDrawer.sessionId,
      })

      setReceiptModal({ open: true, orderId: result.order.id, invoiceNumber: result.invoiceId ? data?.invoices.find((invoice) => invoice.id === result.invoiceId)?.invoiceNumber : undefined, totalMinor: result.order.grossTotalMinor, subtotalMinor: receiptSubtotalMinor, discountMinor, changeDueMinor: result.order.changeDueMinor, items: receiptItems, tenders: receiptTenders, cashier: 'cashier-1', customerName: customerName || 'Walk-in customer', date: result.order.orderDate })
      idempotencyKeyRef.current = null
      setCart([])
      setTenders([])
      setCustomerId(undefined)
      setCustomerName('')
      setNotes('')
      setStatus(`Sale posted: ${result.order.id}. Invoice ${result.invoiceId}.`); setStatusKind('success')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Sale could not be posted.'); setStatusKind('error')
    } finally {
      setPosting(false)
    }
  }, [cart, customerId, tenders, tenderShortfall, changeDue, discountMinor, notes, cashDrawer.sessionId, customerName, data])

  const hasOpenDrawer = Boolean(cashDrawer.open)
  const categories = [...new Set((data?.products ?? []).map((product) => product.category).filter((category): category is string => Boolean(category)))].sort()
  const shortcutProducts = (data?.products ?? []).filter((product) => !categoryFilter || product.category === categoryFilter).slice(0, 6)
  const canCheckout = cart.length > 0 && !posting && tenderShortfall === 0 && (changeDue === 0 || tenders.some((t) => t.method === 'cash'))

  if (!data) {
    return <div className="page-content module-content"><p>Loading saved business records…</p></div>
  }

  return (
    <div className="page-content pos-page" role="application" aria-label="Point of sale">
      <div className="pos-header">
        <div className="pos-header-left">
          <Building2 size={20} strokeWidth={1.8} />
          <div>
            <span className="pos-eyebrow">POINT OF SALE</span>
            <h1>Fast checkout</h1>
          </div>
        </div>
        <div className="pos-header-right">
          <div className="cash-drawer-status">
            {hasOpenDrawer ? (
              <div className="drawer-open"><CheckCircle2 size={13} strokeWidth={1.8} /><span>Drawer open · {cashDrawer.openingCashMinor !== undefined ? `PKR ${minorToRupees(cashDrawer.openingCashMinor)}` : ''}</span></div>
            ) : (
              <div className="drawer-open-controls">
                <label>Opening cash (PKR)<input aria-label="Opening cash amount in PKR" type="number" min="0" step="0.01" value={cashDrawerAmount} onChange={(event) => setCashDrawerAmount(event.target.value)} placeholder="0" /></label>
                <button className="drawer-closed" type="button" onClick={openDrawer}>
                  <Wallet size={13} strokeWidth={1.8} />Open cash drawer
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {status && <div className={`data-status pos-status ${statusKind}`} role="status"><span>{statusKind === 'success' ? <CheckCircle2 size={13} /> : statusKind === 'error' ? <AlertCircle size={13} /> : <Clock size={13} />}</span><span>{status}</span><button type="button" aria-label="Dismiss message" onClick={() => { setStatus(''); setStatusKind('info') }}><X size={12} /></button></div>}

      <div className="pos-body">
        <section className="pos-cart-panel" aria-label="Cart and payment">
          <div className="pos-panel-header">
            <ShoppingCart size={15} /><span>Cart ({cart.reduce((sum, item) => sum + item.quantity, 0)})</span>
          </div>

          <div className="cart-list">
            {cart.map((item, index) => (
              <div key={CartItemKey(item)} className="cart-row">
                <div className="cart-item-info">
                  <div className="cart-item-name">{item.productName}</div>
                  {item.variantName !== 'Default' && <div className="cart-item-variant">{item.variantName}</div>}
                  <div className="cart-item-sku">{item.sku}</div>
                  <label className="cart-item-qty-label">Qty<input type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateQuantity(index, Number(event.target.value))} /></label>
                  <label className="cart-item-qty-label">Discount (PKR)<input type="number" min="0" step="0.01" value={item.discountMinor / 100} onChange={(event) => {
                    const discount = rupeesToMinor(Number(event.target.value) || 0)
                    const cap = item.unitPriceMinor * item.quantity
                    setCart((current) => current.map((entry, i) => i === index ? { ...entry, discountMinor: Math.max(0, Math.min(cap, discount)) } : entry))
                  }} /></label>
                </div>
                <div className="cart-item-price">
                  <span>PKR {minorToRupees(item.unitPriceMinor * item.quantity - item.discountMinor)}</span>
                </div>
                <button type="button" className="cart-item-remove" aria-label="Remove item" onClick={() => removeFromCart(index)}>
                  <X size={12} strokeWidth={1.8} />
                </button>
              </div>
            ))}
            {cart.length === 0 && <div className="cart-empty">Scan or tap a product to start.</div>}
          </div>

          <div className="cart-totals">
            <div className="total-row"><span>Subtotal</span><span>PKR {minorToRupees(subtotalMinor)}</span></div>
            <div className="total-row"><span>Discount</span><span>- PKR {minorToRupees(discountMinor)}</span></div>
            <div className="total-row total-row-final"><span>Total</span><span>PKR {minorToRupees(orderTotalMinor)}</span></div>
          </div>

          {cart.length > 0 && (
            <div className="customer-section">
              <label htmlFor="pos-customer">Customer</label>
              <div className="customer-select-row">
                <select id="pos-customer" value={customerId ?? ''} onChange={(event) => { const customer = data.customers.find((item) => item.id === event.target.value); setCustomerId(customer?.id); setCustomerName(customer?.displayName ?? '') }}>
                  <option value="">Walk-in customer</option>
                  {data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.displayName}{customer.phone ? ` · ${customer.phone}` : ''}</option>)}
                </select>
                <button type="button" className="customer-add" onClick={async () => {
                  const name = window.prompt('New customer name')?.trim()
                  if (!name) return
                  try {
                    const customer = await saveCustomer({ displayName: name })
                    setCustomerId(customer.id); setCustomerName(customer.displayName)
                    setData((current) => current ? { ...current, customers: [...current.customers, customer] } : current)
                  } catch (error) { setStatus(error instanceof Error ? error.message : 'Customer could not be saved.'); setStatusKind('error') }
                }}><span style={{ marginRight: 6 }}>+</span>Add</button>
              </div>
            </div>
          )}

          {cart.length > 0 && (
            <details className="notes-section"><summary>Sale notes (optional)</summary>
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Sale notes…" aria-label="Sale notes" rows={2} />
            </details>
          )}

          <div className="tender-panel">
            <span className="tender-label">Payment method</span>
            <div className="tender-grid">
              {TENDER_METHODS.map((method) => {
                const existing = tenders.find((t) => t.method === method)
                const isCredit = method === 'credit'
                return (
                  <button
                    key={method}
                    type="button"
                    className={`tender-button ${existing ? 'tender-active' : ''} ${isCredit ? 'tender-credit' : ''}`}
                    disabled={editingTenderIndex !== null && tenders[editingTenderIndex]?.method !== method}
                    onClick={() => {
                      if (editingTenderIndex !== null && tenders[editingTenderIndex]?.method === method) {
                        setEditingTenderIndex(null)
                        return
                      }
                      if (existing) {
                        setEditingTenderIndex(tenders.findIndex((t) => t.method === method))
                      } else {
                        const remaining = Math.max(0, orderTotalMinor - totalTendered)
                        if (remaining <= 0) return
                        setTenders((current) => [...current, { method, amountMinor: remaining, reference: '' }])
                      }
                    }}
                  >
                    <span className="tender-icon">
                      {method === 'cash' && <Banknote size={14} strokeWidth={1.8} />}
                      {method === 'card' && <CreditCard size={14} strokeWidth={1.8} />}
                      {method === 'bank_transfer' && <Banknote size={14} strokeWidth={1.8} />}
                      {method === 'mobile_wallet' && <Smartphone size={14} strokeWidth={1.8} />}
                      {method === 'credit' && <CreditCard size={14} strokeWidth={1.8} />}
                    </span>
                    <span className="tender-name">{tenderMethodLabel(method)}</span>
                    {existing && <span className="tender-amount">PKR {minorToRupees(existing.amountMinor)}</span>}
                  </button>
                )
              })}
            </div>
            {editingTenderIndex !== null && (
              <div className="tender-edit">
                <input type="number" min="0" step="0.01" aria-label="Amount paid in PKR" value={(tenders[editingTenderIndex]?.amountMinor ?? 0) / 100} onChange={(event) => {
                  const tender = tenders[editingTenderIndex]
                  if (tender) setTenders(tenders.map((t, i) => i === editingTenderIndex ? { ...t, amountMinor: rupeesToMinor(Number(event.target.value) || 0) } : t))
                }} />
                <input type="text" value={tenders[editingTenderIndex]?.reference ?? ''} onChange={(event) => {
                  const tender = tenders[editingTenderIndex]
                  if (tender) setTenders(tenders.map((t, i) => i === editingTenderIndex ? { ...t, reference: event.target.value } : t))
                }} placeholder="Payment reference (optional)" />
                {['card', 'bank_transfer', 'mobile_wallet'].includes(tenders[editingTenderIndex]?.method ?? '') && <input aria-label="Expected payment date" type="date" value={tenders[editingTenderIndex]?.expectedSettlementDate ?? ''} onChange={(event) => {
                  const index = editingTenderIndex
                  setTenders((current) => current.map((tender, i) => i === index ? { ...tender, expectedSettlementDate: event.target.value || undefined } : tender))
                }} />}
                <button type="button" className="button-outline" onClick={() => { const tender = tenders[editingTenderIndex!]; if (tender) updateTender(editingTenderIndex!, tender.amountMinor, tender.reference) }}>Done</button>
                <button type="button" className="button-outline" onClick={() => setEditingTenderIndex(null)}>Cancel</button>
              </div>
            )}
            <details className="split-tenders"><summary>Add another payment method</summary><div className="tender-quick-add">
              {TENDER_METHODS.map((method) => (
                <button key={method} type="button" className="button-outline" onClick={() => {
                  const remaining = Math.max(0, orderTotalMinor - totalTendered)
                  if (remaining <= 0) { setStatus('The order is already fully tendered. Remove or edit a tender first.'); setStatusKind('error'); return }
                  if (tenders.some((item) => item.method === method && method !== 'cash' && method !== 'card' && method !== 'mobile_wallet')) { setStatus(`Only one ${tenderMethodLabel(method)} tender is allowed.`); setStatusKind('info'); return }
                  setTenders((current) => [...current, { method, amountMinor: remaining, reference: '' }])
                }}>+ {tenderMethodLabel(method)}</button>
              ))}
            </div></details>
            <div className="tender-list">
              {tenders.map((tender, index) => (
                <div key={index} className="tender-entry">
                  <span>{tenderMethodLabel(tender.method)}</span>
                  <span>PKR {minorToRupees(tender.amountMinor)}</span>
                  {tender.reference && <span className="tender-ref">{tender.reference}</span>}
                  <button type="button" className="tender-remove" aria-label="Remove payment" onClick={() => removeTender(index)}>
                    <X size={11} strokeWidth={1.8} />
                  </button>
                </div>
              ))}
              {tenders.length === 0 && <span className="tender-none">Choose how the customer pays.</span>}
            </div>
          </div>

          {tenderShortfall > 0 && <div className="tender-alert error">Tender short by PKR {minorToRupees(tenderShortfall)}.</div>}
          {changeDue > 0 && <div className="tender-alert info">Change due: PKR {minorToRupees(changeDue)}.</div>}

          <div className="pos-footer-actions">
            <button type="button" className="button-outline" disabled={!cart.length} onClick={clearCart}><RefreshCcw size={14} strokeWidth={1.8} />Clear</button>
            <button type="button" className="button-primary" disabled={!canCheckout} onClick={postSale}>
              <Printer size={14} strokeWidth={1.8} />{posting ? 'Posting…' : 'Post sale & preview receipt'}
            </button>
          </div>

          {hasOpenDrawer && (
            <div className="drawer-close-panel">
              <label>Closing cash (PKR)</label>
              <input type="number" min="0" step="0.01" value={closingAmount} onChange={(event) => setClosingAmount(event.target.value)} placeholder="Closing cash count" />
              <button type="button" className="button-outline" disabled={!closingAmount} onClick={closeDrawer}><Banknote size={13} strokeWidth={1.8} />Close drawer</button>
            </div>
          )}
        </section>

        <aside className="pos-search-panel">
          <div className="pos-panel-header">
            <Search size={15} /><span>Scan or search products</span>
          </div>
          <div className="search-input-wrap">
            <input
              ref={searchInputRef}
              className="search-input"
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Name, SKU or barcode…"
              autoFocus
              aria-label="Search products by name, SKU or barcode"
            />
            {searching && <span className="search-busy">Searching…</span>}
          </div>

          <div className="voice-scan-actions"><button className="secondary-button" type="button" onClick={()=>setScannerOpen(true)}>Scan barcode</button><VoiceAction kind="invoice" label="Speak to sell" onCart={addVoiceCart} disabled={posting}/></div>
          {scannerOpen&&<BarcodeScanner onClose={()=>setScannerOpen(false)} onScan={code=>void handleBarcode(code)}/>}
          <div className="category-shortcuts">
            <span className="shortcut-label">Shop by category</span>
            <div className="shortcut-grid category-filter-grid">
              <button type="button" className={!categoryFilter ? 'category-filter active' : 'category-filter'} onClick={() => setCategoryFilter('')}>All</button>
              {categories.map((category) => <button type="button" key={category} className={categoryFilter === category ? 'category-filter active' : 'category-filter'} onClick={() => setCategoryFilter(category)}>{category}</button>)}
            </div>
            <div className="shortcut-grid">
              {shortcutProducts.map((product) => {
                const variants = (data.productVariants ?? []).filter((variant) => variant.productId === product.id)
                const variant = variants.length === 1 ? variants[0] : undefined
                const available = variant ? Math.max(0, (data.stockBalances ?? []).filter((b) => b.variantId === variant.id).reduce((sum, b) => sum + b.onHand - b.reserved, 0)) : Math.max(0, product.physicalStock - product.reservedStock)
                return (
                  <button
                    key={product.id}
                    type="button"
                    className={`shortcut-button ${available <= 0 ? 'shortcut-out' : ''}`}
                    disabled={available <= 0}
                    onClick={() => { if (variants.length > 1) { setSearchQuery(product.name); searchInputRef.current?.focus(); return } if (available > 0) addToCart({
                      id: product.id,
                      name: product.name,
                      sku: variant?.sku ?? product.sku,
                      barcode: variant?.barcode,
                      variantId: variant?.id,
                      variantDisplayName: variant?.displayName,
                      attributes: variant?.attributes ? Object.fromEntries(Object.entries(variant.attributes).filter(([, value]) => Boolean(value))) : {},
                      sellingPriceMinor: variant?.sellingPriceMinor ?? product.sellingPriceMinor,
                      availableOnHand: available,
                      locationId: undefined,
                    }) }}
                  >
                    <span className="shortcut-sku">{variant?.sku ?? product.sku}</span>
                    <span className="shortcut-name">{product.name}{variant && variant.displayName !== "Default" ? ` · ${variant.displayName}` : ""}</span>
                    <span className="shortcut-price">{variants.length > 1 ? 'Choose variant' : `PKR ${minorToRupees(variant?.sellingPriceMinor ?? product.sellingPriceMinor)}`}</span>
                    <span className={`shortcut-stock ${available <= 0 ? 'stock-zero' : ''}`}>{available}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {searchResults.length > 0 && (
            <div className="search-results">
              <span className="results-label">Results</span>
              <div className="results-list">
                {searchResults.map((result) => (
                  <button
                    key={`${result.id}|${result.variantId ?? ''}`}
                    type="button"
                    className={`result-row ${result.availableOnHand <= 0 ? 'result-out' : ''}`}
                    disabled={result.availableOnHand <= 0}
                    onClick={() => result.availableOnHand > 0 && addToCart(result)}
                  >
                    <div className="result-info">
                      <div className="result-name">{result.name}</div>
                      <div className="result-sku">{result.sku}{result.variantDisplayName ? ` · ${result.variantDisplayName}` : ''}</div>
                      {result.barcode && result.barcode!==result.sku && <div className="result-barcode">{result.barcode}</div>}
                    </div>
                    <div className="result-meta">
                      <span className="result-price">PKR {minorToRupees(result.sellingPriceMinor)}</span>
                      <span className={`result-stock ${result.availableOnHand <= 0 ? 'stock-zero' : ''}`}>{result.availableOnHand}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchQuery.trim() && searchResults.length === 0 && !searching && (
            <div className="no-results">No products match "<span>{searchQuery}</span>"</div>
          )}
        </aside>
      </div>

      {receiptModal.open && (
        <div className="modal-overlay" onClick={() => setReceiptModal({ open: false })}>
          <div className="modal receipt-modal" role="dialog" aria-modal="true" aria-label="Sale receipt" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header"><span>Receipt</span><button ref={receiptCloseRef} type="button" className="modal-close" aria-label="Close receipt" onClick={() => setReceiptModal({ open: false })}><X size={15} strokeWidth={1.8} /></button></div>
            <div className="receipt-body">
              <div className="receipt-head"><strong>KAROBAR IQ</strong><div>Point of Sale Receipt</div></div>
              <div className="receipt-meta">
                <div><span>Order:</span><span>{receiptModal.orderId}</span></div>
                {receiptModal.invoiceNumber && <div><span>Invoice:</span><span>{receiptModal.invoiceNumber}</span></div>}
                <div><span>Date:</span><span>{receiptModal.date}</span></div>
                <div><span>Cashier:</span><span>{receiptModal.cashier}</span></div>
                <div><span>Customer:</span><span>{receiptModal.customerName}</span></div>
              </div>
              <table className="receipt-table">
                <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
                <tbody>
                  {(receiptModal.items ?? []).map((item) => (
                    <tr key={CartItemKey(item)}><td>{item.variantName !== 'Default' ? `${item.productName} · ${item.variantName}` : item.productName}</td><td>{item.quantity}</td><td>PKR {minorToRupees(item.unitPriceMinor)}</td><td>PKR {minorToRupees(item.unitPriceMinor * item.quantity - item.discountMinor)}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="receipt-totals">
                <div><span>Subtotal</span><span>PKR {minorToRupees(receiptModal.subtotalMinor ?? 0)}</span></div>
                <div><span>Discount</span><span>- PKR {minorToRupees(receiptModal.discountMinor ?? 0)}</span></div>
                <div className="receipt-total"><span>Total</span><span>PKR {minorToRupees(receiptModal.totalMinor ?? 0)}</span></div>
                <div><span>Tendered</span><span>PKR {minorToRupees((receiptModal.tenders ?? []).reduce((sum, tender) => sum + tender.amountMinor, 0))}</span></div>
                <div><span>Change</span><span>PKR {minorToRupees(receiptModal.changeDueMinor ?? 0)}</span></div>
              </div>
              <div className="receipt-foot">
                {(receiptModal.tenders ?? []).map((t, index) => (
                  <div key={`${t.method}-${index}`} className="receipt-tender"><span>{tenderMethodLabel(t.method)}</span><span>PKR {minorToRupees(t.amountMinor)}</span></div>
                ))}
                <div className="receipt-note">Thank you for your purchase. This receipt is not official tax documentation.</div>
              </div>
            </div>
            <div className="modal-actions"><button type="button" className="button-primary" onClick={() => { window.print(); setReceiptModal({ open: false }) }}><Printer size={14} strokeWidth={1.8} />Print receipt</button></div>
          </div>
        </div>
      )}
    </div>
  )
}


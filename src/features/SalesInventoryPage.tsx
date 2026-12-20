import VoiceAction from './VoiceAction'
import { orderChannel } from '../domain/orderChannels'
import { useEffect, useState } from 'react'
import { Box, Boxes, CreditCard, Edit3, Plus, Printer, Search, Trash2, UserPlus, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { getAllBusinessData } from '../services/database'
import type { Customer, Invoice, Product, SharedBusinessData } from '../types/data'
import { channelLabel } from '../domain/pos'
import {
  changeOrderFulfilmentStatus,
  changeOrderStatus,
  createInvoiceFromOrder,
  createOrder,
  deleteProduct,
  recordInvoicePayment,
  recordStockReturn,
  saveCustomer,
  saveProduct,
  updateInvoiceStatus,
  updateInvoiceTax,
} from '../services/salesRepository'

const minorToRupees = (amountMinor: number) => (amountMinor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })
const rupeesInputToMinor = (value: string) => Math.round((Number(value) || 0) * 100)

export default function SalesInventoryPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const params = new URLSearchParams(window.location.search)
  const [tab, setTab] = useState<'products' | 'customers' | 'orders' | 'invoices'>(() => { const value=params.get('tab'); return value==='customers'||value==='orders'||value==='invoices'?value:'products' })
  const [status, setStatus] = useState('')
  const [customerSearch, setCustomerSearch] = useState(() => params.get('tab')==='customers'?params.get('q')??'':'')
  const [orderSearch,setOrderSearch]=useState(()=>params.get('tab')==='orders'?params.get('q')??'':'')
  const [invoiceSearch,setInvoiceSearch]=useState(()=>params.get('tab')==='invoices'?params.get('q')??'':'')
  const [productSearch, setProductSearch] = useState('')
  const [showProductForm, setShowProductForm] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [showCustomerForm, setShowCustomerForm] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [showOrderForm, setShowOrderForm] = useState(false)
  const [channelFilter, setChannelFilter] = useState('all')
  const [fulfilmentFilter, setFulfilmentFilter] = useState('all')

  const refresh = async () => {
    try { setData(await getAllBusinessData()) }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Saved records could not be read.') }
  }

  useEffect(() => {
    let active = true
    void getAllBusinessData()
      .then((savedData) => { if (active) setData(savedData) })
      .catch((error) => { if (active) setStatus(error instanceof Error ? error.message : 'Saved records could not be read.') })
    return () => { active = false }
  }, [])

  const run = async (action: () => Promise<unknown>, success: string) => {
    try { await action(); await refresh(); setStatus(success) }
    catch (error) { setStatus(error instanceof Error ? error.message : 'The change could not be saved.') }
  }

  if (!data) return <div className="page-content module-content"><p>Loading saved business records…</p></div>

  const filteredCustomers = data.customers.filter((customer) => `${customer.displayName} ${customer.phone ?? ''} ${customer.email ?? ''}`.toLowerCase().includes(customerSearch.toLowerCase()))
  const filteredProducts = data.products.filter((product) => {
    const variants = (data.productVariants ?? []).filter((variant) => variant.productId === product.id)
    return `${product.name} ${product.sku} ${product.category ?? ''} ${product.brand ?? ''} ${variants.map((variant) => `${variant.sku} ${variant.barcode ?? ''} ${variant.displayName}`).join(' ')}`.toLowerCase().includes(productSearch.toLowerCase())
  })

  return (
    <div className="page-content sales-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />SALES & INVENTORY</div>
          <h1>Manage products, customers and sales.</h1>
          <p className="page-description">Manage products, customers, orders and invoices.</p>
        </div>
        <span className="preview-badge"><span />Local records</span>
      </div>

      <div className="sales-tabs" role="tablist" aria-label="Sales and inventory sections">
        <button type="button" role="tab" aria-selected={tab === 'products'} className={tab === 'products' ? 'sales-tab active' : 'sales-tab'} onClick={() => setTab('products')}><Boxes size={16} />Products</button>
        <button type="button" role="tab" aria-selected={tab === 'customers'} className={tab === 'customers' ? 'sales-tab active' : 'sales-tab'} onClick={() => setTab('customers')}><UserPlus size={16} />Customers</button>
        <button type="button" role="tab" aria-selected={tab === 'orders'} className={tab === 'orders' ? 'sales-tab active' : 'sales-tab'} onClick={() => setTab('orders')}><Box size={16} />Orders</button>
        <button type="button" role="tab" aria-selected={tab === 'invoices'} className={tab === 'invoices' ? 'sales-tab active' : 'sales-tab'} onClick={() => setTab('invoices')}><CreditCard size={16} />Invoices</button>
      </div>

      {status && <div className="data-status sales-status" role="status"><span>{status}</span><button type="button" aria-label="Dismiss message" onClick={() => setStatus('')}><X size={13} /></button></div>}

      {tab === 'products' && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">CATALOGUE & STOCK</span><h2>Products</h2></div><div className="form-actions"><NavLink className="secondary-button" to="/catalogue">Manage product variants</NavLink><button className="button-primary" type="button" onClick={() => { setEditingProduct(null); setShowProductForm(true) }}><Plus size={15} />Add single-SKU product</button></div></div>
          <label className="search-field"><Search size={15} /><input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Search product name or SKU" /></label>
          {showProductForm && <ProductForm product={editingProduct} onCancel={() => setShowProductForm(false)} onSave={(product) => void run(async () => {
            await saveProduct(product)
            setShowProductForm(false)
          }, 'Product saved.')} />}
          <div className="responsive-table">
            <table><thead><tr><th>Product</th><th>SKU</th><th>Selling price</th><th>Variable cost</th><th>Physical</th><th>Reserved</th><th>Status</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>{filteredProducts.map((product) => (
                <tr key={product.id}><td><strong>{product.name}</strong></td><td>{product.sku}</td><td>PKR {minorToRupees(product.sellingPriceMinor)}</td><td>PKR {minorToRupees(product.totalVariableCostMinor)}</td><td>{product.physicalStock}</td><td>{product.reservedStock}</td><td><span className={product.physicalStock <= product.reorderLevel ? 'stock-status low' : 'stock-status'}>{product.physicalStock <= product.reorderLevel ? 'Low stock' : 'In stock'}</span></td><td><div className="table-actions">{(data.productVariants ?? []).filter((variant) => variant.productId === product.id).length > 1 ? <NavLink className="text-button" to="/catalogue">Manage</NavLink> : <button type="button" aria-label={`Edit ${product.name}`} onClick={() => { setEditingProduct(product); setShowProductForm(true) }}><Edit3 size={14} /></button>}<button type="button" aria-label={`Record return for ${product.name}`} onClick={() => { const kind = window.prompt(`Return type for ${product.name}: enter SELLABLE or DAMAGED`); if (!kind) return; const value = window.prompt(`Returned quantity for ${product.name}`); if (!value) return; const normalizedKind = kind.trim().toUpperCase(); if (normalizedKind === 'DAMAGED') void run(() => recordStockReturn(product.id, Number(value), 'damaged_return'), 'Damaged return recorded; stock was not increased.'); else if (normalizedKind === 'SELLABLE') void run(() => recordStockReturn(product.id, Number(value), 'sellable_return'), 'Sellable return recorded and physical stock restored.'); else setStatus('Enter SELLABLE or DAMAGED.') }}><Box size={14} /></button><button type="button" aria-label={`Delete ${product.name}`} onClick={() => { if (window.confirm(`Delete ${product.name}?`)) void run(() => deleteProduct(product.id), 'Product deleted.') }}><Trash2 size={14} /></button></div></td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'customers' && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">CUSTOMER DIRECTORY</span><h2>Customers</h2></div><button className="button-primary" type="button" onClick={() => { setEditingCustomer(null); setShowCustomerForm(true) }}><Plus size={15} />Add customer</button></div>
          <label className="search-field"><Search size={15} /><input value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search name, phone or email" /></label>
          {showCustomerForm && <CustomerForm customer={editingCustomer} onCancel={() => setShowCustomerForm(false)} onSave={(customer) => void run(async () => {
            await saveCustomer(customer)
            setShowCustomerForm(false)
          }, 'Customer saved.')} />}
          <div className="responsive-table"><table><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Orders</th><th>Invoices</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{filteredCustomers.map((customer) => {
            const customerOrders = data.orders.filter((order) => order.customerId === customer.id)
            const invoiceCount = data.invoices.filter((invoice) => customerOrders.some((order) => order.id === invoice.orderId)).length
            return <tr key={customer.id}><td><strong>{customer.displayName}</strong></td><td>{customer.phone || '—'}</td><td>{customer.email || '—'}</td><td>{customerOrders.length}</td><td>{invoiceCount}</td><td><button className="text-button" type="button" onClick={() => { setEditingCustomer(customer); setShowCustomerForm(true) }}><Edit3 size={14} />Edit</button></td></tr>
          })}</tbody></table></div>
        </section>
      )}

      {tab === 'orders' && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">SALES ORDERS</span><h2>Orders</h2></div><button className="button-primary" type="button" onClick={() => setShowOrderForm(true)} disabled={!data.customers.length || !data.products.length}><Plus size={15} />Create order</button></div>
          {showOrderForm && <OrderForm data={data} onCancel={() => setShowOrderForm(false)} onSave={(draft) => void run(async () => {
            await createOrder(draft)
            setShowOrderForm(false)
          }, 'Order saved.')} />}
          <div className="order-filters">
            <label>Find sale<input value={orderSearch} onChange={e=>setOrderSearch(e.target.value)} placeholder="Order number"/></label><label>Channel<select value={channelFilter} onChange={(event) => setChannelFilter(event.target.value)}><option value="all">All channels</option>{['pos', 'whatsapp', 'instagram', 'website', 'marketplace', 'cod', 'wholesale', 'unassigned'].map((channel) => <option value={channel} key={channel}>{channelLabel(channel)}</option>)}</select></label>
            <label>Fulfilment<select value={fulfilmentFilter} onChange={(event) => setFulfilmentFilter(event.target.value)}><option value="all">All fulfilment states</option>{['pending', 'picking', 'packed', 'dispatched', 'delivered', 'failed', 'returned', 'cancelled'].map((status) => <option value={status} key={status}>{status}</option>)}</select></label>
          </div>
          <div className="responsive-table"><table><thead><tr><th>Order</th><th>Customer</th><th>Channel</th><th>Date</th><th>Total</th><th>Payment</th><th>Fulfilment</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{data.orders.filter((order) => order.id.toLowerCase().includes(orderSearch.toLowerCase()) && (channelFilter === 'all' || orderChannel(order) === channelFilter) && (fulfilmentFilter === 'all' || order.fulfilmentStatus === fulfilmentFilter)).map((order) => (
            <tr key={order.id}><td><button className="text-button" type="button" onClick={() => { const items = data.orderItems.filter((item) => item.orderId === order.id); const summary = items.map((item) => { const product = data.products.find((entry) => entry.id === item.productId); return `${item.quantity} × ${product?.name ?? 'Product'} (${minorToRupees(item.lineTotalMinor)} PKR)` }).join('\n'); window.alert(`Order ${order.id}\nChannel: ${channelLabel(orderChannel(order))}\nStaff: ${order.staffId || 'Unassigned'}\n${summary}\nDiscount: PKR ${minorToRupees(order.discountMinor)}\nShipping: PKR ${minorToRupees(order.shippingMinor)}\nTotal: PKR ${minorToRupees(order.grossTotalMinor)}`) }}>{order.id}</button></td><td>{data.customers.find((customer) => customer.id === order.customerId)?.displayName || 'Walk-in / not selected'}</td><td>{channelLabel(orderChannel(order))}</td><td>{order.orderDate}</td><td>PKR {minorToRupees(order.grossTotalMinor)}</td><td><span className="order-status">{order.paymentMethod}</span></td><td><span className="order-status">{order.fulfilmentStatus}</span></td><td><div className="status-actions">{order.status === 'draft' && <button type="button" onClick={() => void run(() => changeOrderStatus(order.id, 'confirmed'), 'Stock reserved for order.')}>Confirm</button>}{order.status === 'confirmed' && order.fulfilmentStatus !== 'returned' && order.fulfilmentStatus !== 'failed' && <><button type="button" onClick={() => void run(() => changeOrderFulfilmentStatus(order.id, 'picking'), 'Order is being picked.')}>Pick</button><button type="button" onClick={() => void run(() => changeOrderFulfilmentStatus(order.id, 'packed'), 'Order packed.')}>Pack</button><button type="button" onClick={() => void run(() => changeOrderFulfilmentStatus(order.id, 'dispatched'), 'Order dispatched.')}>Dispatch</button><button type="button" onClick={() => void run(() => changeOrderFulfilmentStatus(order.id, 'delivered'), 'Order delivered.')}>Deliver</button><button type="button" onClick={() => void run(() => changeOrderFulfilmentStatus(order.id, 'failed'), 'Delivery failure recorded.')}>Fail</button><button type="button" onClick={() => void run(() => changeOrderStatus(order.id, 'cancelled'), 'Reservation released.')}>Cancel</button></>}</div></td></tr>
          ))}</tbody></table></div>
        </section>
      )}

      {tab === 'invoices' && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">INVOICES & PAYMENTS</span><h2>Invoices</h2></div><span className="section-aside">Creating an invoice never creates payment</span></div>
          <label className="search-field"><Search size={15}/><input aria-label="Find invoice" value={invoiceSearch} onChange={e=>setInvoiceSearch(e.target.value)} placeholder="Invoice number"/></label><div className="invoice-create-row"><VoiceAction kind="invoice" label="Speak to create invoice" onSaved={()=>void refresh()}/><label><span>Generate invoice from order</span><select id="invoice-order" defaultValue=""><option value="" disabled>Select order</option>{data.orders.filter((order) => !data.invoices.some((invoice) => invoice.orderId === order.id)).map((order) => <option value={order.id} key={order.id}>{order.id} · PKR {minorToRupees(order.grossTotalMinor)}</option>)}</select></label><button className="button-primary" type="button" onClick={() => { const select = document.querySelector<HTMLSelectElement>('#invoice-order'); if (select?.value) void run(() => createInvoiceFromOrder(select.value, true), 'Draft invoice created.') }}>Create draft</button></div>
          <div className="responsive-table"><table><thead><tr><th>Invoice</th><th>Order</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{data.invoices.filter(invoice=>[invoice.invoiceNumber,invoice.orderId??''].join(' ').toLowerCase().includes(invoiceSearch.toLowerCase())).map((invoice) => (
            <tr key={invoice.id}><td><strong>{invoice.invoiceNumber}</strong></td><td>{invoice.orderId || '—'}</td><td>PKR {minorToRupees(invoice.totalMinor)}</td><td>PKR {minorToRupees(invoice.paidMinor)}</td><td>PKR {minorToRupees(invoice.totalMinor - invoice.paidMinor)}</td><td><span className="order-status">{invoice.status}</span></td><td><div className="status-actions"><button type="button" onClick={() => printInvoice(invoice, data)}><Printer size={13} />Print</button><button type="button" onClick={() => { const value = window.prompt(`Manual tax in PKR for ${invoice.invoiceNumber}. This is not legal/tax advice.`); if (value !== null) void run(() => updateInvoiceTax(invoice.id, rupeesInputToMinor(value)), 'Manual tax updated.') }}>Tax</button>{invoice.status === 'draft' && <button type="button" onClick={() => void run(() => updateInvoiceStatus(invoice.id, 'issued'), 'Invoice marked issued.')}>Issue</button>}{invoice.status !== 'paid' && invoice.status !== 'cancelled' && <><button type="button" onClick={() => void run(() => updateInvoiceStatus(invoice.id, 'overdue'), 'Invoice marked overdue.')}>Overdue</button><button type="button" onClick={() => { const value = window.prompt('Payment received in PKR'); if (value) void run(() => recordInvoicePayment(invoice.id, rupeesInputToMinor(value)), 'Payment recorded against invoice.') }}>Payment</button></>}<button type="button" onClick={() => void run(() => updateInvoiceStatus(invoice.id, invoice.status === 'cancelled' ? 'issued' : 'cancelled'), 'Invoice status updated.')}>{invoice.status === 'cancelled' ? 'Restore' : 'Cancel'}</button></div></td></tr>
          ))}</tbody></table></div>
        </section>
      )}
    </div>
  )
}

function ProductForm({ product, onCancel, onSave }: { product: Product | null; onCancel: () => void; onSave: (product: Omit<Product, 'id' | 'updatedAt' | 'totalVariableCostMinor' | 'provenance'> & { id?: string }) => void }) {
  const [name, setName] = useState(product?.name ?? '')
  const [sku, setSku] = useState(product?.sku ?? '')
  const [selling, setSelling] = useState(product ? String(product.sellingPriceMinor / 100) : '')
  const [purchase, setPurchase] = useState(product ? String(product.purchaseCostMinor / 100) : '')
  const [packaging, setPackaging] = useState(product ? String(product.packagingCostMinor / 100) : '')
  const [delivery, setDelivery] = useState(product ? String(product.deliveryCostMinor / 100) : '')
  const [other, setOther] = useState(product ? String(product.otherVariableCostMinor / 100) : '')
  const [stock, setStock] = useState(product ? String(product.physicalStock) : '0')
  const [reorder, setReorder] = useState(product ? String(product.reorderLevel) : '5')

  return <form className="editor-panel" onSubmit={(event) => { event.preventDefault(); onSave({ id: product?.id, sku: sku.trim(), name: name.trim(), currency: 'PKR', sellingPriceMinor: rupeesInputToMinor(selling), purchaseCostMinor: rupeesInputToMinor(purchase), packagingCostMinor: rupeesInputToMinor(packaging), deliveryCostMinor: rupeesInputToMinor(delivery), otherVariableCostMinor: rupeesInputToMinor(other), openingStock: product?.openingStock ?? Number(stock), physicalStock: Number(stock), reservedStock: product?.reservedStock ?? 0, reorderLevel: Number(reorder), active: true }) }}>
    <div className="form-grid"><label>Product name<input required value={name} onChange={(event) => setName(event.target.value)} /></label><label>SKU<input required value={sku} onChange={(event) => setSku(event.target.value)} /></label><label>Selling price (PKR)<input required type="number" min="0" step="0.01" value={selling} onChange={(event) => setSelling(event.target.value)} /></label><label>Purchase cost (PKR)<input required type="number" min="0" step="0.01" value={purchase} onChange={(event) => setPurchase(event.target.value)} /></label><label>Packaging (PKR)<input required type="number" min="0" step="0.01" value={packaging} onChange={(event) => setPackaging(event.target.value)} /></label><label>Delivery (PKR)<input required type="number" min="0" step="0.01" value={delivery} onChange={(event) => setDelivery(event.target.value)} /></label><label>Other variable cost (PKR)<input required type="number" min="0" step="0.01" value={other} onChange={(event) => setOther(event.target.value)} /></label><label>Physical stock<input required type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} /></label><label>Low-stock level<input required type="number" min="0" step="1" value={reorder} onChange={(event) => setReorder(event.target.value)} /></label></div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save product</button></div>
  </form>
}

function CustomerForm({ customer, onCancel, onSave }: { customer: Customer | null; onCancel: () => void; onSave: (customer: Omit<Customer, 'id' | 'countryCode' | 'provenance' | 'createdAt' | 'updatedAt'> & { id?: string }) => void }) {
  const [name, setName] = useState(customer?.displayName ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  return <form className="editor-panel" onSubmit={(event) => { event.preventDefault(); onSave({ id: customer?.id, displayName: name, phone, email }) }}><div className="form-grid"><label>Customer name<input required value={name} onChange={(event) => setName(event.target.value)} /></label><label>Phone<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label></div><div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save customer</button></div></form>
}

function OrderForm({ data, onCancel, onSave }: { data: SharedBusinessData; onCancel: () => void; onSave: (draft: { customerId?: string; channel?: import('../types/data').OrderChannel; staffId?: string; paymentMethod?: import('../types/data').OrderPaymentMethod; items: Array<{ productId: string; variantId?: string; locationId?: string; quantity: number; discountMinor: number }>; discountMinor: number; shippingMinor: number; status?: import('../types/data').OrderStatus; fulfilmentStatus?: import('../types/data').FulfilmentStatus }) => void }) {
  const [customerId, setCustomerId] = useState(data.customers[0]?.id ?? '')
  const [channel, setChannel] = useState<import('../types/data').OrderChannel>('website')
  const defaultLocationId = data.locations?.find((location) => location.isDefault)?.id ?? data.locations?.[0]?.id
  const makeLine = (productId: string) => {
    const variants = (data.productVariants ?? []).filter((variant) => variant.productId === productId)
    return {
      productId,
      variantId: variants.length === 1 ? variants[0].id : '',
      locationId: defaultLocationId ?? '',
      quantity: 1,
      discountMinor: 0,
    }
  }
  const [items, setItems] = useState([makeLine(data.products[0]?.id ?? '')])
  const [discount, setDiscount] = useState('0')
  const [shipping, setShipping] = useState('0')
  const [status, setStatus] = useState<'draft' | 'confirmed'>('draft')

  const subtotal = items.reduce((total, item) => {
    const product = data.products.find((entry) => entry.id === item.productId)
    const variant = data.productVariants?.find((entry) => entry.id === item.variantId)
    return total + ((variant?.sellingPriceMinor ?? product?.sellingPriceMinor ?? 0) * item.quantity - item.discountMinor)
  }, 0)

  return <form className="editor-panel" onSubmit={(event) => { event.preventDefault(); onSave({ customerId, channel, paymentMethod: channel === 'cod' ? 'cod' : channel === 'wholesale' ? 'credit' : 'mixed', items, discountMinor: rupeesInputToMinor(discount), shippingMinor: rupeesInputToMinor(shipping), status }) }}>
    <div className="form-grid"><label>Channel<select value={channel} onChange={(event) => setChannel(event.target.value as import('../types/data').OrderChannel)}>{['whatsapp', 'instagram', 'website', 'marketplace', 'cod', 'wholesale', 'unassigned'].map((value) => <option value={value} key={value}>{channelLabel(value)}</option>)}</select></label><label>Customer<select required value={customerId} onChange={(event) => setCustomerId(event.target.value)}><option value="" disabled>Select customer</option>{data.customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.displayName}</option>)}</select></label><label>Order discount (PKR)<input type="number" min="0" step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} /></label><label>Shipping (PKR)<input type="number" min="0" step="0.01" value={shipping} onChange={(event) => setShipping(event.target.value)} /></label><label>Initial status<select value={status} onChange={(event) => setStatus(event.target.value as 'draft' | 'confirmed')}><option value="draft">Draft</option><option value="confirmed">Confirmed / reserve stock</option></select></label></div>
    <div className="order-lines">{items.map((item, index) => {
      const familyVariants = (data.productVariants ?? []).filter((variant) => variant.productId === item.productId)
      const selectedVariant = familyVariants.find((variant) => variant.id === item.variantId)
      return <div className="order-line" key={index}>
        <label>Product<select value={item.productId} onChange={(event) => setItems(items.map((entry, entryIndex) => entryIndex === index ? makeLine(event.target.value) : entry))}>{data.products.map((product) => <option value={product.id} key={product.id}>{product.name}</option>)}</select></label>
        {familyVariants.length > 1 && <label>Variant<select required value={item.variantId} onChange={(event) => setItems(items.map((entry, entryIndex) => entryIndex === index ? { ...entry, variantId: event.target.value } : entry))}><option value="">Select SKU</option>{familyVariants.map((variant) => <option value={variant.id} key={variant.id}>{variant.displayName} - {variant.sku} - PKR {minorToRupees(variant.sellingPriceMinor)}</option>)}</select></label>}
        {data.locations?.length ? <label>Stock location<select value={item.locationId} onChange={(event) => setItems(items.map((entry, entryIndex) => entryIndex === index ? { ...entry, locationId: event.target.value } : entry))}>{data.locations.filter((location) => location.active).map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label> : null}
        <label>Quantity<input type="number" min="1" step="1" value={item.quantity} onChange={(event) => setItems(items.map((entry, entryIndex) => entryIndex === index ? { ...entry, quantity: Number(event.target.value) } : entry))} /></label>
        <label>Item discount (PKR)<input type="number" min="0" step="0.01" value={item.discountMinor / 100} onChange={(event) => setItems(items.map((entry, entryIndex) => entryIndex === index ? { ...entry, discountMinor: rupeesInputToMinor(event.target.value) } : entry))} /></label>
        <small>{selectedVariant ? `Available: ${Math.max(0, (data.stockBalances ?? []).filter((balance) => balance.variantId === selectedVariant.id && balance.locationId === item.locationId).reduce((sum, balance) => sum + balance.onHand - balance.reserved, 0))}` : 'Select a variant SKU to use its price and stock.'}</small>
        {items.length > 1 && <button type="button" className="remove-line" aria-label="Remove order line" onClick={() => setItems(items.filter((_, entryIndex) => entryIndex !== index))}><X size={14} /></button>}
      </div>
    })}</div>
    <button className="secondary-button add-line-button" type="button" onClick={() => setItems([...items, makeLine(data.products[0]?.id ?? '')])}><Plus size={14} />Add product</button>
    <div className="order-total"><span>Calculated total</span><strong>PKR {minorToRupees(Math.max(0, subtotal - rupeesInputToMinor(discount) + rupeesInputToMinor(shipping)))}</strong></div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save order</button></div>
  </form>
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => {
  switch (character) {
    case '&': return '&amp;'
    case '<': return '&lt;'
    case '>': return '&gt;'
    case '"': return '&quot;'
    case "'": return '&#39;'
    default: return character
  }
})

function printInvoice(invoice: Invoice, data: SharedBusinessData) {
  const business = data.businessProfiles[0]
  const order = data.orders.find((item) => item.id === invoice.orderId)
  const customer = data.customers.find((item) => item.id === order?.customerId)
  const lines = data.invoiceLines.filter((line) => line.invoiceId === invoice.id)
  const printWindow = window.open('', '_blank', 'width=800,height=700')
  if (!printWindow) return
  printWindow.document.write(`<html><head><title>${escapeHtml(invoice.invoiceNumber)}</title><style>body{font-family:Arial,sans-serif;color:#17241f;padding:36px}h1{font-size:28px}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{border-bottom:1px solid #ddd;padding:10px;text-align:left}tfoot td{font-weight:bold}.status{margin-top:20px}</style></head><body><h1>${escapeHtml(business?.name ?? 'KAROBAR IQ')}</h1><p>Pakistan</p><h2>Invoice ${escapeHtml(invoice.invoiceNumber)}</h2><p>Customer: ${escapeHtml(customer?.displayName ?? 'Not specified')}${customer?.phone ? `<br>Phone: ${escapeHtml(customer.phone)}` : ''}${customer?.email ? `<br>Email: ${escapeHtml(customer.email)}` : ''}<br>Issue date: ${escapeHtml(invoice.issueDate)}<br>Status: ${escapeHtml(invoice.status)}</p><table><thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead><tbody>${lines.map((line) => `<tr><td>${escapeHtml(line.description)}</td><td>${line.quantity}</td><td>PKR ${(line.unitPriceMinor / 100).toFixed(2)}</td><td>PKR ${(line.lineTotalMinor / 100).toFixed(2)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Shipping</td><td>PKR ${(invoice.shippingMinor / 100).toFixed(2)}</td></tr><tr><td colspan="3">Manually entered tax</td><td>PKR ${(invoice.manualTaxMinor / 100).toFixed(2)}</td></tr><tr><td colspan="3">Invoice total</td><td>PKR ${(invoice.totalMinor / 100).toFixed(2)}</td></tr><tr><td colspan="3">Paid</td><td>PKR ${(invoice.paidMinor / 100).toFixed(2)}</td></tr><tr><td colspan="3">Balance</td><td>PKR ${((invoice.totalMinor - invoice.paidMinor) / 100).toFixed(2)}</td></tr></tfoot></table><p class="status">Invoice status: ${escapeHtml(invoice.status)}. This is a manually created invoice record, not official tax documentation. It is not proof of payment.</p></body></html>`)
  printWindow.document.close()
  printWindow.focus()
  printWindow.print()
}


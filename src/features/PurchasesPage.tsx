import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { supplierBillOutstanding } from '../domain/khata'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData } from '../services/database'
import { recordSupplierBillPayment, saveSupplierBill, saveSupplier } from '../services/khataRepository'
import {
  allocateReceiptLandedCost,
  cancelPurchaseOrder,
  receivePurchaseOrder,
  recordPurchaseReturn,
  savePurchaseOrder,
} from '../services/purchaseRepository'
import type {
  GoodsReceipt,
  LandedCostAllocationMethod,
  LandedCostCategory,
  PurchaseOrder,
  SharedBusinessData,
} from '../types/data'

const minorToRupees = (value: number) => (value / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })
const rupeesInputToMinor = (value: string) => Math.round((Number(value) || 0) * 100)
const today = () => new Date().toISOString().slice(0, 10)

export default function PurchasesPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [status, setStatus] = useState('')
  const [editingPo, setEditingPo] = useState<PurchaseOrder | null>(null)
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null)
  const [billReceipt, setBillReceipt] = useState<GoodsReceipt | null>(null)
  const [landedReceipt, setLandedReceipt] = useState<GoodsReceipt | null>(null)
  const [returnReceipt, setReturnReceipt] = useState<GoodsReceipt | null>(null)
  const [paymentBillId, setPaymentBillId] = useState('')
  const [supplierSetup, setSupplierSetup] = useState(false)
  const [supplierName, setSupplierName] = useState('')
  const [supplierPhone, setSupplierPhone] = useState('')
  const [savingSupplier, setSavingSupplier] = useState(false)
  const [purchaseSetup, setPurchaseSetup] = useState(false)

  const refresh = async (): Promise<boolean> => {
    try {
      setData(await getAllBusinessData())
      return true
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Purchasing data could not be loaded.')
      return false
    }
  }
  useEffect(() => {
    void setTimeout(() => void refresh(), 0)
    const refreshLatest = () => { void refresh() }
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshLatest)
    window.addEventListener('focus', refreshLatest)
    return () => {
      window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshLatest)
      window.removeEventListener('focus', refreshLatest)
    }
  }, [])

  const run = async (action: () => Promise<unknown>, success: string): Promise<boolean> => {
    try {
      await action()
      if (!await refresh()) return false
      setStatus(success)
      return true
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The purchase record could not be saved.')
      return false
    }
  }

  if (!data) return <div className="page-content module-content"><p>Loading purchase records…</p></div>
  const orders = data.purchaseOrders ?? []
  const orderLines = data.purchaseOrderLines ?? []
  const receipts = data.goodsReceipts ?? []
  const receiptLines = data.goodsReceiptLines ?? []
  const allocations = data.landedCostAllocations ?? []
  const purchaseReturns = data.purchaseReturns ?? []
  const readyToOrder = Boolean(data.productVariants?.length && data.locations?.length)
  const newOrder = (supplierId = '') => {
    setEditingPo({ id: '', poNumber: '', supplierId, locationId: '', orderDate: today(), status: 'draft', currency: 'PKR', expectedShippingMinor: 0, expectedOtherCostMinor: 0, provenance: 'manual', createdAt: '', updatedAt: '' })
    setPurchaseSetup(false)
  }
  const addSupplier = async () => {
    if (savingSupplier) return
    setSavingSupplier(true)
    try {
      const supplier = await saveSupplier({ name: supplierName, phone: supplierPhone })
      if (!await refresh()) return
      setSupplierName(''); setSupplierPhone(''); setSupplierSetup(false)
      setStatus('Supplier added.')
      if (readyToOrder && purchaseSetup) newOrder(supplier.id)
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not add supplier.') }
    finally { setSavingSupplier(false) }
  }
  const selectedPaymentBill = data.supplierBills.find((bill) => bill.id === paymentBillId)

  return (
    <div className="page-content sales-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />PURCHASING & RECEIVING</div>
          <h1>Purchasing &amp; Receiving</h1>
          <p className="page-description">Order goods, receive stock and pay suppliers.</p>
        </div>
        <span className="preview-badge"><span />Manual records</span>
      </div>

      {status && <div className="data-status sales-status" role="status"><span>{status}</span><button type="button" aria-label="Dismiss message" onClick={() => setStatus('')}>×</button></div>}
      {purchaseSetup && <section className="overview-panel purchase-setup">
        <h2>Get ready to buy stock</h2>
        {!data.suppliers.length && <p>Add a supplier below.</p>}
        {!readyToOrder && <p>Add a product with a stock location first. <NavLink className="text-button" to="/catalogue">Add products</NavLink></p>}
      </section>}
      {supplierSetup && <section className="overview-panel purchase-setup"><h2>Add supplier</h2><form className="onboarding-form" onSubmit={event => { event.preventDefault(); void addSupplier() }}>
        <label>Supplier name<input value={supplierName} onChange={event => setSupplierName(event.target.value)} required autoFocus/></label>
        <label>Phone (optional)<input value={supplierPhone} onChange={event => setSupplierPhone(event.target.value)} type="tel"/></label>
        <button className="button-primary" type="submit" disabled={savingSupplier || !supplierName.trim()}>{savingSupplier ? 'Saving…' : 'Save supplier'}</button>
        <button className="secondary-button" type="button" onClick={() => setSupplierSetup(false)}>Cancel</button>
      </form></section>}

      <section className="sales-section">
        <div className="sales-section-header">
          <div><span className="section-kicker">PURCHASE ORDERS</span><h2>Supplier orders</h2></div>
          <div className="tutorial-actions"><button className="secondary-button" type="button" onClick={() => setSupplierSetup(value => !value)}><Plus size={15}/>Add supplier</button>
          <button className="button-primary" type="button" onClick={() => {
            if (editingPo) { setEditingPo(null); return }
            if (!data.suppliers.length || !readyToOrder) { setPurchaseSetup(true); if (!data.suppliers.length) setSupplierSetup(true); return }
            newOrder()
          }}><Plus size={15}/>{editingPo ? 'Close form' : 'New purchase order'}</button></div>
        </div>
        {editingPo && <PurchaseOrderForm
          key={editingPo.id || 'new'}
          data={data}
          purchaseOrder={editingPo.id ? editingPo : null}
          initialSupplierId={editingPo.supplierId}
          lines={orderLines.filter((line) => line.purchaseOrderId === editingPo.id)}
          onCancel={() => setEditingPo(null)}
          onSave={(draft) => void run(() => savePurchaseOrder(draft), 'Purchase order saved; stock remains unchanged.').then((saved) => { if (saved) setEditingPo(null) })}
        />}
        <div className="responsive-table"><table>
          <thead><tr><th>PO</th><th>Supplier</th><th>Order date</th><th>Expected</th><th>Lines</th><th>Status</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
          <tbody>{orders.map((po) => {
            const lines = orderLines.filter((line) => line.purchaseOrderId === po.id)
            const hasReceipts = receipts.some((receipt) => receipt.purchaseOrderId === po.id)
            const openQty = lines.reduce((sum, line) => sum + Math.max(0, line.orderedQty - line.receivedQty), 0)
            return <tr key={po.id}>
              <td><strong>{po.poNumber}</strong></td>
              <td>{data.suppliers.find((supplier) => supplier.id === po.supplierId)?.name ?? 'Unknown supplier'}</td>
              <td>{po.orderDate}</td><td>{po.expectedDate ?? '—'}</td>
              <td>{lines.map((line) => {
                const variant = data.productVariants?.find((item) => item.id === line.variantId)
                return `${variant?.sku ?? line.variantId}: ${line.receivedQty}/${line.orderedQty}`
              }).join(' · ')}</td>
              <td><span className="order-status">{po.status}</span>{openQty > 0 && po.status !== 'cancelled' ? <small>{openQty} still open</small> : null}</td>
              <td><div className="status-actions">
                {!hasReceipts && po.status !== 'cancelled' && <button type="button" onClick={() => setEditingPo(po)}>Edit</button>}
                {openQty > 0 && po.status !== 'cancelled' && <button type="button" onClick={() => setReceivingPo(po)}>Receive</button>}
                {po.status !== 'cancelled' && openQty > 0 && <button type="button" onClick={() => void run(() => cancelPurchaseOrder(po.id), 'Remaining incoming quantity cancelled.')}>Cancel open</button>}
              </div></td>
            </tr>
          })}</tbody>
        </table></div>
        {orders.length === 0 && <p className="empty-state">No purchase orders yet.</p>}
      </section>

      {receivingPo && <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">GOODS RECEIVED NOTE</span><h2>Receive {receivingPo.poNumber}</h2></div><button className="secondary-button" type="button" onClick={() => setReceivingPo(null)}>Close</button></div>
        <ReceiptForm
          purchaseOrder={receivingPo}
          lines={orderLines.filter((line) => line.purchaseOrderId === receivingPo.id)}
          data={data}
          onCancel={() => setReceivingPo(null)}
          onSave={(draft) => void run(() => receivePurchaseOrder(draft), 'Goods receipt posted; received stock was updated once.').then((saved) => { if (saved) setReceivingPo(null) })}
        />
      </section>}

      <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">GOODS RECEIPTS</span><h2>Receiving and landed costs</h2></div></div>
        <div className="responsive-table"><table>
          <thead><tr><th>GRN</th><th>PO / supplier</th><th>Date</th><th>Received</th><th>Discrepancies</th><th>Landed cost allocated</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
          <tbody>{receipts.map((receipt) => {
            const lines = receiptLines.filter((line) => line.goodsReceiptId === receipt.id)
            const extraCost = allocations.filter((allocation) => allocation.goodsReceiptId === receipt.id).reduce((sum, allocation) => sum + allocation.amountMinor, 0)
            const hasBill = data.supplierBills.some((bill) => bill.goodsReceiptId === receipt.id)
            return <tr key={receipt.id}>
              <td><strong>{receipt.grnNumber}</strong></td>
              <td>{orders.find((po) => po.id === receipt.purchaseOrderId)?.poNumber ?? data.suppliers.find((supplier) => supplier.id === receipt.supplierId)?.name ?? 'Supplier'}</td>
              <td>{receipt.receivedDate}</td>
              <td>{lines.map((line) => `${data.productVariants?.find((variant) => variant.id === line.variantId)?.sku ?? line.variantId}: ${line.receivedQty} good, ${line.damagedQty} damaged`).join(' · ')}</td>
              <td>{lines.filter((line) => line.damagedQty > 0 || line.discrepancyNote).map((line) => line.discrepancyNote || `${line.damagedQty} damaged`).join(' · ') || 'None recorded'}</td>
              <td>PKR {minorToRupees(extraCost)}</td>
              <td><div className="status-actions">
                <button type="button" onClick={() => setLandedReceipt(receipt)}>Allocate landed cost</button>
                {!hasBill && <button type="button" onClick={() => setBillReceipt(receipt)}>Record supplier bill</button>}
                <button type="button" onClick={() => setReturnReceipt(receipt)}>Purchase return</button>
              </div></td>
            </tr>
          })}</tbody>
        </table></div>
        {receipts.length === 0 && <p className="empty-state">No stock received yet.</p>}
      </section>

      {landedReceipt && <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">LANDED COST ALLOCATION</span><h2>{landedReceipt.grnNumber}</h2></div><button className="secondary-button" type="button" onClick={() => setLandedReceipt(null)}>Close</button></div>
        <LandedCostForm receipt={landedReceipt} data={data} onCancel={() => setLandedReceipt(null)} onSave={(draft) => void run(() => allocateReceiptLandedCost(draft), 'Landed cost allocated to received variant costs.').then((saved) => { if (saved) setLandedReceipt(null) })} />
      </section>}

      {billReceipt && <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">SUPPLIER BILL</span><h2>Record bill for {billReceipt.grnNumber}</h2></div><button className="secondary-button" type="button" onClick={() => setBillReceipt(null)}>Close</button></div>
        <SupplierBillForm receipt={billReceipt} data={data} onCancel={() => setBillReceipt(null)} onSave={(draft) => void run(() => saveSupplierBill(draft), 'Supplier bill recorded as payable; inventory was not changed.').then((saved) => { if (saved) setBillReceipt(null) })} />
      </section>}

      {returnReceipt && <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">PURCHASE RETURN</span><h2>Return stock from {returnReceipt.grnNumber}</h2></div><button className="secondary-button" type="button" onClick={() => setReturnReceipt(null)}>Close</button></div>
        <PurchaseReturnForm receipt={returnReceipt} data={data} onCancel={() => setReturnReceipt(null)} onSave={(draft) => void run(() => recordPurchaseReturn(draft), 'Purchase return and supplier credit note recorded.').then((saved) => { if (saved) setReturnReceipt(null) })} />
      </section>}

      <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">SUPPLIER PAYABLES</span><h2>Bills and payments</h2></div><NavLink className="secondary-button" to="/khata">Open supplier ledgers</NavLink></div>
        <div className="responsive-table"><table>
          <thead><tr><th>Supplier bill</th><th>Supplier</th><th>Linked receipt</th><th>Amount</th><th>Outstanding</th><th>Status</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
          <tbody>{data.supplierBills.map((bill) => {
            const outstanding = supplierBillOutstanding(bill, data.paymentAllocations, data.ledgerAdjustments)
            return <tr key={bill.id}><td><strong>{bill.billNumber}</strong></td><td>{data.suppliers.find((supplier) => supplier.id === bill.supplierId)?.name ?? 'Unknown supplier'}</td><td>{receipts.find((receipt) => receipt.id === bill.goodsReceiptId)?.grnNumber ?? '—'}</td><td>PKR {minorToRupees(bill.amountMinor)}</td><td>PKR {minorToRupees(outstanding)}</td><td><span className="order-status">{bill.status}</span></td><td>{outstanding > 0 && <button className="text-button" type="button" onClick={() => setPaymentBillId(bill.id)}>Record payment</button>}</td></tr>
          })}</tbody>
        </table></div>
        {data.supplierBills.length === 0 && <p className="empty-state">No supplier bills yet.</p>}
      </section>

      {selectedPaymentBill && <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">SUPPLIER PAYMENT</span><h2>Pay {selectedPaymentBill.billNumber}</h2></div><button className="secondary-button" type="button" onClick={() => setPaymentBillId('')}>Close</button></div>
        <SupplierPaymentForm bill={selectedPaymentBill} data={data} onCancel={() => setPaymentBillId('')} onSave={(draft) => void run(() => recordSupplierBillPayment(draft), 'Supplier payment recorded and allocated.').then((saved) => { if (saved) setPaymentBillId('') })} />
      </section>}

      <section className="sales-section">
        <div className="sales-section-header"><div><span className="section-kicker">PURCHASE RETURNS</span><h2>Return history</h2></div></div>
        <div className="responsive-table"><table><thead><tr><th>Date</th><th>Variant</th><th>Quantity</th><th>Credit</th><th>Supplier</th><th>Reason</th></tr></thead><tbody>{purchaseReturns.map((purchaseReturn) => <tr key={purchaseReturn.id}><td>{purchaseReturn.returnDate}</td><td>{data.productVariants?.find((variant) => variant.id === purchaseReturn.variantId)?.sku ?? purchaseReturn.variantId}</td><td>{purchaseReturn.quantity}</td><td>PKR {minorToRupees(purchaseReturn.totalCreditMinor)}</td><td>{data.suppliers.find((supplier) => supplier.id === purchaseReturn.supplierId)?.name ?? '—'}</td><td>{purchaseReturn.reason}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  )
}

function PurchaseOrderForm({ data, purchaseOrder, initialSupplierId, lines, onCancel, onSave }: {
  data: SharedBusinessData
  purchaseOrder: PurchaseOrder | null
  initialSupplierId?: string
  lines: NonNullable<SharedBusinessData['purchaseOrderLines']>
  onCancel: () => void
  onSave: (draft: Parameters<typeof savePurchaseOrder>[0]) => void
}) {
  const [poNumber, setPoNumber] = useState(purchaseOrder?.poNumber ?? '')
  const [supplierId, setSupplierId] = useState(purchaseOrder?.supplierId || initialSupplierId || data.suppliers[0]?.id || '')
  const [locationId, setLocationId] = useState(purchaseOrder?.locationId ?? data.locations?.find((location) => location.isDefault)?.id ?? data.locations?.[0]?.id ?? '')
  const [orderDate, setOrderDate] = useState(purchaseOrder?.orderDate ?? today())
  const [expectedDate, setExpectedDate] = useState(purchaseOrder?.expectedDate ?? '')
  const [expectedShipping, setExpectedShipping] = useState(String((purchaseOrder?.expectedShippingMinor ?? 0) / 100))
  const [expectedOther, setExpectedOther] = useState(String((purchaseOrder?.expectedOtherCostMinor ?? 0) / 100))
  const [notes, setNotes] = useState(purchaseOrder?.notes ?? '')
  const [lineDrafts, setLineDrafts] = useState(() => purchaseOrder && lines.length
    ? lines.map((line) => ({ variantId: line.variantId, orderedQty: String(line.orderedQty), unitCost: String(line.unitCostMinor / 100), discount: String(line.discountMinor / 100) }))
    : [{ variantId: data.productVariants?.[0]?.id ?? '', orderedQty: '1', unitCost: '', discount: '0' }])

  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    onSave({
      id: purchaseOrder?.id,
      poNumber,
      supplierId,
      locationId,
      orderDate,
      expectedDate: expectedDate || undefined,
      currency: 'PKR',
      expectedShippingMinor: rupeesInputToMinor(expectedShipping),
      expectedOtherCostMinor: rupeesInputToMinor(expectedOther),
      notes,
      lines: lineDrafts.map((line) => ({
        variantId: line.variantId,
        orderedQty: Number(line.orderedQty),
        unitCostMinor: rupeesInputToMinor(line.unitCost),
        discountMinor: rupeesInputToMinor(line.discount),
      })),
    })
  }}>
    <div className="form-grid">
      <label>PO number<input required value={poNumber} onChange={(event) => setPoNumber(event.target.value)} /></label>
      <label>Supplier<select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>{data.suppliers.map((supplier) => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
      <label>Stock location<select required value={locationId} onChange={(event) => setLocationId(event.target.value)}>{data.locations?.filter((location) => location.active).map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label>
      <label>Order date<input required type="date" value={orderDate} onChange={(event) => setOrderDate(event.target.value)} /></label>
      <label>Expected date<input type="date" value={expectedDate} onChange={(event) => setExpectedDate(event.target.value)} /></label>
      <label>Expected shipping (PKR)<input type="number" min="0" step="0.01" value={expectedShipping} onChange={(event) => setExpectedShipping(event.target.value)} /></label>
      <label>Expected other cost (PKR)<input type="number" min="0" step="0.01" value={expectedOther} onChange={(event) => setExpectedOther(event.target.value)} /></label>
      <label>Notes<input value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    </div>
    <h3>Order lines</h3>
    <div className="responsive-table"><table><thead><tr><th>Variant / SKU</th><th>Quantity</th><th>Unit cost (PKR)</th><th>Line discount (PKR)</th><th></th></tr></thead><tbody>
      {lineDrafts.map((line, index) => <tr key={index}>
        <td><select required value={line.variantId} onChange={(event) => setLineDrafts(lineDrafts.map((item, row) => row === index ? { ...item, variantId: event.target.value } : item))}>{(data.productVariants ?? []).map((variant) => <option value={variant.id} key={variant.id}>{data.products.find((product) => product.id === variant.productId)?.name} - {variant.displayName} - {variant.sku}</option>)}</select></td>
        <td><input aria-label="Ordered quantity" type="number" min="1" step="1" required value={line.orderedQty} onChange={(event) => setLineDrafts(lineDrafts.map((item, row) => row === index ? { ...item, orderedQty: event.target.value } : item))} /></td>
        <td><input aria-label="Unit cost in PKR" type="number" min="0" step="0.01" required value={line.unitCost} onChange={(event) => setLineDrafts(lineDrafts.map((item, row) => row === index ? { ...item, unitCost: event.target.value } : item))} /></td>
        <td><input aria-label="Line discount in PKR" type="number" min="0" step="0.01" value={line.discount} onChange={(event) => setLineDrafts(lineDrafts.map((item, row) => row === index ? { ...item, discount: event.target.value } : item))} /></td>
        <td>{lineDrafts.length > 1 && <button className="text-button" type="button" onClick={() => setLineDrafts(lineDrafts.filter((_, row) => row !== index))}>Remove</button>}</td>
      </tr>)}
    </tbody></table></div>
    <button className="secondary-button add-line-button" type="button" onClick={() => setLineDrafts([...lineDrafts, { variantId: data.productVariants?.[0]?.id ?? '', orderedQty: '1', unitCost: '', discount: '0' }])}><Plus size={14} />Add variant line</button>
    <p className="section-aside">Expected fees and other costs are notes only; inventory increases only on a goods receipt.</p>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">{purchaseOrder ? 'Save changes' : 'Create purchase order'}</button></div>
  </form>
}

function ReceiptForm({ purchaseOrder, lines, data, onCancel, onSave }: {
  purchaseOrder: PurchaseOrder
  lines: NonNullable<SharedBusinessData['purchaseOrderLines']>
  data: SharedBusinessData
  onCancel: () => void
  onSave: (draft: Parameters<typeof receivePurchaseOrder>[0]) => void
}) {
  const [grnNumber, setGrnNumber] = useState('')
  const [receivedDate, setReceivedDate] = useState(today())
  const [sourceKey, setSourceKey] = useState('')
  const [note, setNote] = useState('')
  const [lineDrafts, setLineDrafts] = useState(() => lines.map((line) => ({
    purchaseOrderLineId: line.id,
    receivedQty: '0',
    damagedQty: '0',
    discrepancyNote: '',
  })))
  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    onSave({
      purchaseOrderId: purchaseOrder.id,
      grnNumber,
      receivedDate,
      sourceKey,
      note,
      lines: lineDrafts.map((line) => ({
        purchaseOrderLineId: line.purchaseOrderLineId,
        receivedQty: Number(line.receivedQty),
        damagedQty: Number(line.damagedQty),
        discrepancyNote: line.discrepancyNote,
      })),
    })
  }}>
    <div className="form-grid">
      <label>GRN / receipt number<input required value={grnNumber} onChange={(event) => setGrnNumber(event.target.value)} /></label>
      <label>Received date<input required type="date" value={receivedDate} onChange={(event) => setReceivedDate(event.target.value)} /></label>
      <label>Source reference (unique)<input required value={sourceKey} onChange={(event) => setSourceKey(event.target.value)} placeholder="Supplier delivery note reference" /></label>
      <label>Notes<input value={note} onChange={(event) => setNote(event.target.value)} /></label>
    </div>
    <div className="responsive-table"><table><thead><tr><th>Variant</th><th>Open</th><th>Good units</th><th>Damaged units</th><th>Discrepancy note</th></tr></thead><tbody>
      {lineDrafts.map((line, index) => {
        const poLine = lines.find((item) => item.id === line.purchaseOrderLineId)!
        const variant = data.productVariants?.find((item) => item.id === poLine.variantId)
        const open = poLine.orderedQty - poLine.receivedQty
        return <tr key={line.purchaseOrderLineId}>
          <td>{variant?.displayName} - {variant?.sku}</td><td>{open}</td>
          <td><input aria-label="Good units received" type="number" min="0" max={open} step="1" value={line.receivedQty} onChange={(event) => setLineDrafts(lineDrafts.map((item, row) => row === index ? { ...item, receivedQty: event.target.value } : item))} /></td>
          <td><input aria-label="Damaged units received" type="number" min="0" max={open} step="1" value={line.damagedQty} onChange={(event) => setLineDrafts(lineDrafts.map((item, row) => row === index ? { ...item, damagedQty: event.target.value } : item))} /></td>
          <td><input aria-label="Discrepancy note" value={line.discrepancyNote} onChange={(event) => setLineDrafts(lineDrafts.map((item, row) => row === index ? { ...item, discrepancyNote: event.target.value } : item))} /></td>
        </tr>
      })}
    </tbody></table></div>
    <p className="section-aside">Damaged units are recorded as quarantined and are not included in sellable on-hand quantity. Over-receipt is rejected.</p>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Post goods receipt</button></div>
  </form>
}

function LandedCostForm({ receipt, data, onCancel, onSave }: {
  receipt: GoodsReceipt
  data: SharedBusinessData
  onCancel: () => void
  onSave: (draft: Parameters<typeof allocateReceiptLandedCost>[0]) => void
}) {
  const [sourceKey, setSourceKey] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<LandedCostCategory>('freight')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<LandedCostAllocationMethod>('by_value')
  const [supplierBillId, setSupplierBillId] = useState('')
  const bills = data.supplierBills.filter((bill) => bill.supplierId === receipt.supplierId)
  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    onSave({
      goodsReceiptId: receipt.id,
      sourceKey,
      description,
      category,
      amountMinor: rupeesInputToMinor(amount),
      method,
      supplierBillId: supplierBillId || undefined,
    })
  }}>
    <div className="form-grid">
      <label>Cost source reference<input required value={sourceKey} onChange={(event) => setSourceKey(event.target.value)} /></label>
      <label>Description<input required value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Freight invoice reference or note" /></label>
      <label>Category<select value={category} onChange={(event) => setCategory(event.target.value as LandedCostCategory)}><option value="freight">Freight</option><option value="customs">Customs</option><option value="other">Other (including insurance or handling)</option></select></label>
      <label>Actual amount (PKR)<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>Allocation method<select value={method} onChange={(event) => setMethod(event.target.value as LandedCostAllocationMethod)}><option value="by_value">By received value</option><option value="by_quantity">By quantity</option><option value="by_weight">By weight</option></select></label>
      <label>Linked supplier bill (optional)<select value={supplierBillId} onChange={(event) => setSupplierBillId(event.target.value)}><option value="">Not linked</option>{bills.map((bill) => <option value={bill.id} key={bill.id}>{bill.billNumber}</option>)}</select></label>
    </div>
    <div className="section-aside">This cost is allocated to received variant costs. It does not create another stock receipt.</div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Allocate cost</button></div>
  </form>
}

function SupplierBillForm({ receipt, data, onCancel, onSave }: {
  receipt: GoodsReceipt
  data: SharedBusinessData
  onCancel: () => void
  onSave: (draft: Parameters<typeof saveSupplierBill>[0]) => void
}) {
  const purchaseOrder = data.purchaseOrders?.find((po) => po.id === receipt.purchaseOrderId)
  const [billNumber, setBillNumber] = useState('')
  const [issueDate, setIssueDate] = useState(today())
  const [dueDate, setDueDate] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    onSave({
      supplierId: receipt.supplierId,
      billNumber,
      issueDate,
      dueDate: dueDate || undefined,
      amountMinor: rupeesInputToMinor(amount),
      note,
      purchaseOrderId: receipt.purchaseOrderId,
      goodsReceiptId: receipt.id,
    })
  }}>
    <div className="form-grid">
      <label>Supplier<input readOnly value={data.suppliers.find((supplier) => supplier.id === receipt.supplierId)?.name ?? ''} /></label>
      <label>Linked PO<input readOnly value={purchaseOrder?.poNumber ?? '—'} /></label>
      <label>Bill number<input required value={billNumber} onChange={(event) => setBillNumber(event.target.value)} /></label>
      <label>Bill date<input required type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></label>
      <label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
      <label>Bill amount (PKR)<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>Note<input value={note} onChange={(event) => setNote(event.target.value)} /></label>
    </div>
    <p className="section-aside">Saving a bill adds a payable record only; the goods receipt is the only action that changes stock.</p>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save supplier bill</button></div>
  </form>
}

function SupplierPaymentForm({ bill, data, onCancel, onSave }: {
  bill: SharedBusinessData['supplierBills'][number]
  data: SharedBusinessData
  onCancel: () => void
  onSave: (draft: Parameters<typeof recordSupplierBillPayment>[0]) => void
}) {
  const [amount, setAmount] = useState('')
  const [paidAt, setPaidAt] = useState(today())
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const outstanding = supplierBillOutstanding(bill, data.paymentAllocations, data.ledgerAdjustments)
  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    onSave({ supplierId: bill.supplierId, supplierBillId: bill.id, amountMinor: rupeesInputToMinor(amount), paidAt, reference, note })
  }}>
    <div className="form-grid">
      <label>Outstanding (PKR)<input readOnly value={minorToRupees(outstanding)} /></label>
      <label>Payment amount (PKR)<input required type="number" min="0.01" max={outstanding / 100} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>Payment date<input required type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} /></label>
      <label>Payment reference<input value={reference} onChange={(event) => setReference(event.target.value)} /></label>
      <label>Note<input value={note} onChange={(event) => setNote(event.target.value)} /></label>
    </div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Record and allocate payment</button></div>
  </form>
}

function PurchaseReturnForm({ receipt, data, onCancel, onSave }: {
  receipt: GoodsReceipt
  data: SharedBusinessData
  onCancel: () => void
  onSave: (draft: Parameters<typeof recordPurchaseReturn>[0]) => void
}) {
  const lines = (data.goodsReceiptLines ?? []).filter((line) => line.goodsReceiptId === receipt.id && line.receivedQty > 0)
  const [lineId, setLineId] = useState(lines[0]?.id ?? '')
  const [quantity, setQuantity] = useState('1')
  const [reason, setReason] = useState('')
  const [returnDate, setReturnDate] = useState(today())
  const [supplierBillId, setSupplierBillId] = useState('')
  const selectedLine = lines.find((line) => line.id === lineId)
  const variant = data.productVariants?.find((item) => item.id === selectedLine?.variantId)
  const location = data.locations?.find((item) => item.id === receipt.locationId)
  const linkedPo = data.purchaseOrders?.find((po) => po.id === receipt.purchaseOrderId)
  const bills = data.supplierBills.filter((bill) => bill.supplierId === receipt.supplierId)
  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    if (!selectedLine || !variant) return
    onSave({
      supplierId: receipt.supplierId,
      goodsReceiptId: receipt.id,
      purchaseOrderId: receipt.purchaseOrderId,
      productId: selectedLine.productId,
      variantId: variant.id,
      locationId: receipt.locationId,
      quantity: Number(quantity),
      reason,
      returnDate,
      supplierBillId: supplierBillId || undefined,
    })
  }}>
    <div className="form-grid">
      <label>Variant<select required value={lineId} onChange={(event) => setLineId(event.target.value)}>{lines.map((line) => <option value={line.id} key={line.id}>{data.productVariants?.find((item) => item.id === line.variantId)?.sku} - {line.receivedQty} good received</option>)}</select></label>
      <label>Quantity<input required type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
      <label>Return date<input required type="date" value={returnDate} onChange={(event) => setReturnDate(event.target.value)} /></label>
      <label>Reason<input required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <label>Supplier bill credit (optional)<select value={supplierBillId} onChange={(event) => setSupplierBillId(event.target.value)}><option value="">Supplier account credit</option>{bills.map((bill) => <option value={bill.id} key={bill.id}>{bill.billNumber}</option>)}</select></label>
      <label>Location<input readOnly value={location?.name ?? linkedPo?.locationId ?? receipt.locationId} /></label>
    </div>
    <p className="section-aside">The return reduces available on-hand stock and records a supplier credit note. A linked bill cannot be credited below zero.</p>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Record purchase return</button></div>
  </form>
}


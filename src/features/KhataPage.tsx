import { useEffect, useMemo, useState } from 'react'
import { CircleHelp, Plus } from 'lucide-react'
import { getAllBusinessData } from '../services/database'
import type { SharedBusinessData } from '../types/data'
import {
  AGING_BUCKETS,
  AGING_LABELS,
  buildCustomerLedger,
  buildPayablesAging,
  buildReceivablesAging,
  buildSupplierLedger,
  type AgingBucket,
} from '../domain/khata'
import {
  addLedgerAdjustment,
  allocatePayment,
  generateRecurringOccurrences,
  markOccurrencePaid,
  recordCustomerPayment,
  recordSupplierPayment,
  removePaymentAllocation,
  saveRecurringObligation,
  saveSupplier,
  saveSupplierBill,
  setCustomerOpeningBalance,
  setRecurringStatus,
  skipOccurrence,
} from '../services/khataRepository'

const money = (minor: number) => `PKR ${(minor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`
const rupeesToMinor = (value: string) => Math.round((Number(value) || 0) * 100)

type Tab = 'customers' | 'suppliers' | 'aging' | 'recurring'

export default function KhataPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [status, setStatus] = useState('')
  const [tab, setTab] = useState<Tab>('customers')
  const [accountSearch, setAccountSearch] = useState('')
  const [agingAsOfDate, setAgingAsOfDate] = useState('')
  const [agingCustomerId, setAgingCustomerId] = useState('')
  const [agingSupplierId, setAgingSupplierId] = useState('')
  const [agingCurrency, setAgingCurrency] = useState('')
  const [agingBucket, setAgingBucket] = useState<AgingBucket | ''>('')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [selectedSupplierId, setSelectedSupplierId] = useState('')
  const [customerOpening, setCustomerOpening] = useState('')
  const [customerOpeningDue, setCustomerOpeningDue] = useState('')
  const [customerPaymentAmount, setCustomerPaymentAmount] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [supplierOpening, setSupplierOpening] = useState('')
  const [supplierOpeningDue, setSupplierOpeningDue] = useState('')
  const [billNumber, setBillNumber] = useState('')
  const [billDate, setBillDate] = useState('')
  const [billDue, setBillDue] = useState('')
  const [billAmount, setBillAmount] = useState('')
  const [supplierPaymentAmount, setSupplierPaymentAmount] = useState('')
  const [allocationPaymentId, setAllocationPaymentId] = useState('')
  const [allocationTargetId, setAllocationTargetId] = useState('')
  const [allocationAmount, setAllocationAmount] = useState('')
  const [adjustmentPartyType, setAdjustmentPartyType] = useState<'customer' | 'supplier'>('customer')
  const [adjustmentPartyId, setAdjustmentPartyId] = useState('')
  const [adjustmentKind, setAdjustmentKind] = useState<'credit_note' | 'debit_note'>('credit_note')
  const [adjustmentAmount, setAdjustmentAmount] = useState('')
  const [adjustmentReason, setAdjustmentReason] = useState('')
  const [recurringName, setRecurringName] = useState('')
  const [recurringCategory, setRecurringCategory] = useState<'rent' | 'salaries' | 'utilities' | 'advertising' | 'subscription' | 'restocking' | 'other'>('rent')
  const [recurringAmount, setRecurringAmount] = useState('')
  const [recurringPayee, setRecurringPayee] = useState('')
  const [recurringFrequency, setRecurringFrequency] = useState<'weekly' | 'monthly' | 'quarterly' | 'yearly'>('monthly')
  const [recurringStart, setRecurringStart] = useState('')
  const [recurringEnd, setRecurringEnd] = useState('')

  const refresh = async () => {
    try { setData(await getAllBusinessData()) }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Records could not be read.') }
  }

  useEffect(() => {
    let active = true
    void getAllBusinessData().then((saved) => { if (active) setData(saved) })
      .catch((error: unknown) => { if (active) setStatus(error instanceof Error ? error.message : 'Records could not be read.') })
    return () => { active = false }
  }, [])

  const run = async (action: () => Promise<unknown>, success: string) => {
    try { await action(); await refresh(); setStatus(success) }
    catch (error) { setStatus(error instanceof Error ? error.message : 'The action could not be completed.') }
  }

  const selectedCustomerLedger = useMemo(() => data && selectedCustomerId ? buildCustomerLedger(data, selectedCustomerId) : null, [data, selectedCustomerId])
  const selectedSupplierLedger = useMemo(() => data && selectedSupplierId ? buildSupplierLedger(data, selectedSupplierId) : null, [data, selectedSupplierId])
  const receivablesAging = useMemo(() => data ? buildReceivablesAging(data, agingAsOfDate || data.businessProfiles[0]?.snapshotDate) : null, [data, agingAsOfDate])
  const payablesAging = useMemo(() => data ? buildPayablesAging(data, agingAsOfDate || data.businessProfiles[0]?.snapshotDate) : null, [data, agingAsOfDate])

  if (!data) return <div className="page-content module-content"><p>Loading records…</p></div>

  const customerPayments = data.paymentRecords.filter((payment) => payment.customerId === selectedCustomerId)
  const customerInvoices = data.invoices.filter((invoice) => invoice.customerId === selectedCustomerId)
  const supplierPayments = data.paymentRecords.filter((payment) => payment.supplierId === selectedSupplierId)
  const supplierBills = data.supplierBills.filter((bill) => bill.supplierId === selectedSupplierId)
  const targetOptions = tab === 'suppliers'
    ? supplierBills.map((bill) => ({ id: bill.id, label: `Bill ${bill.billNumber} · ${money(bill.amountMinor)}`, type: 'supplier_bill' as const }))
    : customerInvoices.map((invoice) => ({ id: invoice.id, label: `Invoice ${invoice.invoiceNumber} · ${money(invoice.totalMinor)}`, type: 'invoice' as const }))

  return (
    <div className="page-content khata-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />KHATA, AGING &amp; RECURRING OBLIGATIONS</div>
          <h1>Khata &amp; Aging</h1>
          <p className="page-description">Party ledgers, aging buckets and recurring obligations built from your existing invoices, bills, payments and obligations. Balances are derived from the underlying records — nothing is duplicated.</p>
        </div>
        <span className="preview-badge"><span />Subledger</span>
      </div>

      <div className="sales-tabs" role="tablist" aria-label="Khata sections">
        <button type="button" role="tab" aria-selected={tab === 'customers'} className={tab === 'customers' ? 'sales-tab active' : 'sales-tab'} onClick={() => { setTab('customers'); setAccountSearch('') }}>Customers</button>
        <button type="button" role="tab" aria-selected={tab === 'suppliers'} className={tab === 'suppliers' ? 'sales-tab active' : 'sales-tab'} onClick={() => { setTab('suppliers'); setAccountSearch('') }}>Suppliers</button>
        <button type="button" role="tab" aria-selected={tab === 'aging'} className={tab === 'aging' ? 'sales-tab active' : 'sales-tab'} onClick={() => setTab('aging')}>Aging</button>
        <button type="button" role="tab" aria-selected={tab === 'recurring'} className={tab === 'recurring' ? 'sales-tab active' : 'sales-tab'} onClick={() => setTab('recurring')}>Recurring</button>
      </div>

      {status && <div className="data-status sales-status" role="status"><span>{status}</span></div>}

      {tab === 'customers' && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">CUSTOMER KHATA</span><h2>Customer ledgers</h2></div></div>
          <div className="allocation-form">
            <label>Customer<select value={selectedCustomerId} onChange={(event) => setSelectedCustomerId(event.target.value)}><option value="">Select customer</option>{data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.displayName}</option>)}</select></label>
          </div>
          <div className="khata-master-detail">
            <aside className="khata-account-list"><label>Find customer<input value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} placeholder="Search accounts" /></label>
            {data.customers.filter((entry) => entry.displayName.toLowerCase().includes(accountSearch.toLowerCase())).map((entry) => <button type="button" key={entry.id} className={`khata-account${entry.id === selectedCustomerId ? " active" : ""}`} onClick={() => setSelectedCustomerId(entry.id)} aria-pressed={entry.id === selectedCustomerId}>{entry.displayName}</button>)}
            </aside><div className="khata-ledger">
          {selectedCustomerId && selectedCustomerLedger && (
            <>
              <div className="reconciliation-summary">
                <div><span>Opening balance</span><strong>{money(selectedCustomerLedger.openingBalanceMinor)}</strong></div>
                <div><span>Invoiced</span><strong>{money(selectedCustomerLedger.invoicedMinor)}</strong></div>
                <div><span>Paid</span><strong>{money(selectedCustomerLedger.paidMinor)}</strong></div>
                <div><span>Adjustments</span><strong>{money(selectedCustomerLedger.adjustmentsMinor)}</strong></div>
                <div><span>Outstanding</span><strong>{money(selectedCustomerLedger.outstandingMinor)}</strong></div>
                <div><span>Overdue</span><strong>{money(selectedCustomerLedger.overdueMinor)}</strong></div>
              </div>
              <div className="allocation-form">
                <label>Opening balance (Rs)<input type="number" min="0" step="0.01" value={customerOpening} onChange={(event) => setCustomerOpening(event.target.value)} /></label>
                <label>Opening due date<input type="date" value={customerOpeningDue} onChange={(event) => setCustomerOpeningDue(event.target.value)} /></label>
                <button type="button" className="secondary-button" onClick={() => void run(() => setCustomerOpeningBalance(selectedCustomerId, rupeesToMinor(customerOpening), customerOpeningDue || undefined), 'Customer opening balance saved.')}>Save opening balance</button>
              </div>
              <div className="allocation-form">
                <label>Record payment (Rs)<input type="number" min="0" step="0.01" value={customerPaymentAmount} onChange={(event) => setCustomerPaymentAmount(event.target.value)} /></label>
                <button type="button" className="button-primary" onClick={() => void run(() => recordCustomerPayment({ customerId: selectedCustomerId, amountMinor: rupeesToMinor(customerPaymentAmount) }), 'Customer payment recorded.')}><Plus size={14} />Record payment</button>
              </div>
              <div className="responsive-table"><table><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th><th>Running balance</th><th>Status</th></tr></thead><tbody>
                {selectedCustomerLedger.entries.map((entry) => (
                  <tr key={entry.id}><td>{entry.date}</td><td>{entry.type.replace('_', ' ')}</td><td>{entry.description}</td><td>{money(entry.amountMinor)}</td><td>{money(entry.runningBalanceMinor)}</td><td>{entry.status ? AGING_LABELS[entry.status] : '—'}</td></tr>
                ))}
              </tbody></table></div>
              {selectedCustomerLedger.entries.length === 0 && <p className="empty-copy">No ledger entries yet. Add an opening balance, an invoice, or record a payment to begin this customer's Khata.</p>}

              <h3 className="subsection-title">Allocate a customer payment to invoices</h3>
              <div className="allocation-form">
                <label>Payment<select value={allocationPaymentId} onChange={(event) => setAllocationPaymentId(event.target.value)}><option value="">Select payment</option>{(customerPayments).map((payment) => <option key={payment.id} value={payment.id}>{payment.payerReference} · {money(payment.amountMinor)} · {payment.paidAt}</option>)}</select></label>
                <label>Invoice<select value={allocationTargetId} onChange={(event) => setAllocationTargetId(event.target.value)}><option value="">Select target</option>{targetOptions.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}</select></label>
                <label>Amount (Rs)<input type="number" min="0.01" step="0.01" value={allocationAmount} onChange={(event) => setAllocationAmount(event.target.value)} /></label>
                <button type="button" className="button-primary" onClick={() => void run(() => allocatePayment(allocationPaymentId, targetOptions.find((target) => target.id === allocationTargetId)?.type ?? 'invoice', allocationTargetId, rupeesToMinor(allocationAmount)), 'Payment allocated.')}>Allocate</button>
              </div>
              {data.paymentAllocations.length > 0 && <div className="responsive-table"><table><thead><tr><th>Payment</th><th>Target</th><th>Allocated</th><th></th></tr></thead><tbody>{data.paymentAllocations.map((allocation) => <tr key={allocation.id}><td>{data.paymentRecords.find((payment) => payment.id === allocation.paymentRecordId)?.payerReference ?? allocation.paymentRecordId}</td><td>{allocation.targetType.replace('_', ' ')} · {allocation.targetId}</td><td>{money(allocation.allocatedMinor)}</td><td><button type="button" className="text-button" onClick={() => void run(() => removePaymentAllocation(allocation.id), 'Allocation removed.')}>Remove</button></td></tr>)}</tbody></table></div>}
            </>
          )}
          {!selectedCustomerId && <p className="empty-copy">Select a customer to view their ledger and running balance.</p>}
          </div></div>
        </section>
      )}

      {tab === 'suppliers' && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">SUPPLIER KHATA</span><h2>Supplier ledgers</h2></div></div>
          <div className="allocation-form">
            <label>New supplier name<input type="text" value={supplierName} onChange={(event) => setSupplierName(event.target.value)} /></label>
            <label>Opening payable (Rs)<input type="number" min="0" step="0.01" value={supplierOpening} onChange={(event) => setSupplierOpening(event.target.value)} /></label>
            <label>Opening due date<input type="date" value={supplierOpeningDue} onChange={(event) => setSupplierOpeningDue(event.target.value)} /></label>
            <button type="button" className="secondary-button" onClick={() => void run(() => saveSupplier({ name: supplierName, openingBalanceMinor: rupeesToMinor(supplierOpening), openingDueDate: supplierOpeningDue || undefined }), 'Supplier saved.')}>Add supplier</button>
          </div>
          <div className="allocation-form">
            <label>Supplier<select value={selectedSupplierId} onChange={(event) => setSelectedSupplierId(event.target.value)}><option value="">Select supplier</option>{data.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
          </div>
          <div className="khata-master-detail">
            <aside className="khata-account-list"><label>Find supplier<input value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} placeholder="Search accounts" /></label>
            {data.suppliers.filter((entry) => entry.name.toLowerCase().includes(accountSearch.toLowerCase())).map((entry) => <button type="button" key={entry.id} className={`khata-account${entry.id === selectedSupplierId ? " active" : ""}`} onClick={() => setSelectedSupplierId(entry.id)} aria-pressed={entry.id === selectedSupplierId}>{entry.name}</button>)}
            </aside><div className="khata-ledger">
          {selectedSupplierId && selectedSupplierLedger && (
            <>
              <div className="reconciliation-summary">
                <div><span>Opening payable</span><strong>{money(selectedSupplierLedger.openingPayableMinor)}</strong></div>
                <div><span>Billed</span><strong>{money(selectedSupplierLedger.billedMinor)}</strong></div>
                <div><span>Paid</span><strong>{money(selectedSupplierLedger.paidMinor)}</strong></div>
                <div><span>Adjustments</span><strong>{money(selectedSupplierLedger.adjustmentsMinor)}</strong></div>
                <div><span>Outstanding payable</span><strong>{money(selectedSupplierLedger.outstandingMinor)}</strong></div>
                <div><span>Overdue</span><strong>{money(selectedSupplierLedger.overdueMinor)}</strong></div>
              </div>
              <div className="allocation-form">
                <label>Bill number<input type="text" value={billNumber} onChange={(event) => setBillNumber(event.target.value)} /></label>
                <label>Issue date<input type="date" value={billDate} onChange={(event) => setBillDate(event.target.value)} /></label>
                <label>Due date<input type="date" value={billDue} onChange={(event) => setBillDue(event.target.value)} /></label>
                <label>Amount (Rs)<input type="number" min="0" step="0.01" value={billAmount} onChange={(event) => setBillAmount(event.target.value)} /></label>
                <button type="button" className="secondary-button" onClick={() => void run(() => saveSupplierBill({ supplierId: selectedSupplierId, billNumber, issueDate: billDate, dueDate: billDue || undefined, amountMinor: rupeesToMinor(billAmount) }), 'Supplier bill saved.')}>Add bill</button>
              </div>
              <div className="allocation-form">
                <label>Record supplier payment (Rs)<input type="number" min="0" step="0.01" value={supplierPaymentAmount} onChange={(event) => setSupplierPaymentAmount(event.target.value)} /></label>
                <button type="button" className="button-primary" onClick={() => void run(() => recordSupplierPayment({ supplierId: selectedSupplierId, amountMinor: rupeesToMinor(supplierPaymentAmount) }), 'Supplier payment recorded.')}>Record payment</button>
              </div>
              <div className="responsive-table"><table><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th><th>Running balance</th><th>Status</th></tr></thead><tbody>
                {selectedSupplierLedger.entries.map((entry) => (
                  <tr key={entry.id}><td>{entry.date}</td><td>{entry.type.replace('_', ' ')}</td><td>{entry.description}</td><td>{money(entry.amountMinor)}</td><td>{money(entry.runningBalanceMinor)}</td><td>{entry.status ? AGING_LABELS[entry.status] : '—'}</td></tr>
                ))}
              </tbody></table></div>
              <h3 className="subsection-title">Allocate a supplier payment to bills</h3>
              <div className="allocation-form">
                <label>Payment<select value={allocationPaymentId} onChange={(event) => setAllocationPaymentId(event.target.value)}><option value="">Select payment</option>{supplierPayments.map((payment) => <option key={payment.id} value={payment.id}>{payment.payerReference} · {money(payment.amountMinor)} · {payment.paidAt}</option>)}</select></label>
                <label>Bill<select value={allocationTargetId} onChange={(event) => setAllocationTargetId(event.target.value)}><option value="">Select bill</option>{targetOptions.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}</select></label>
                <label>Amount (Rs)<input type="number" min="0.01" step="0.01" value={allocationAmount} onChange={(event) => setAllocationAmount(event.target.value)} /></label>
                <button type="button" className="button-primary" onClick={() => void run(() => allocatePayment(allocationPaymentId, 'supplier_bill', allocationTargetId, rupeesToMinor(allocationAmount)), 'Payment allocated.')}>Allocate</button>
              </div>
            </>
          )}
          {!selectedSupplierId && <p className="empty-copy">Add a supplier or select one to view its ledger, bills and payments.</p>}
          </div></div>
        </section>
      )}

      {tab === 'aging' && receivablesAging && payablesAging && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">AGING</span><h2>Receivables and payables aging</h2></div></div>
          <div className="allocation-form">
            <label>As of date<input type="date" value={agingAsOfDate || data.businessProfiles[0]?.snapshotDate || ''} onChange={(event) => setAgingAsOfDate(event.target.value)} /></label>
            <label>Currency<select value={agingCurrency} onChange={(event) => setAgingCurrency(event.target.value)}><option value="">All currencies</option>{[...new Set([...Object.keys(receivablesAging.totalsByCurrency), ...Object.keys(payablesAging.totalsByCurrency)])].map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></label>
            <label>Aging status<select value={agingBucket} onChange={(event) => setAgingBucket(event.target.value as AgingBucket | '')}><option value="">All buckets</option>{AGING_BUCKETS.map((bucket) => <option key={bucket} value={bucket}>{AGING_LABELS[bucket]}</option>)}</select></label>
            <label>Customer<select value={agingCustomerId} onChange={(event) => setAgingCustomerId(event.target.value)}><option value="">All customers</option>{data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.displayName}</option>)}</select></label>
            <label>Supplier<select value={agingSupplierId} onChange={(event) => setAgingSupplierId(event.target.value)}><option value="">All suppliers</option>{data.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
            <button type="button" className="secondary-button" onClick={() => { setAgingCustomerId(''); setAgingSupplierId(''); setAgingCurrency(''); setAgingBucket('') }}>Clear aging filters</button>
          </div>
          <h3 className="subsection-title">Receivables (customers) — {formatCurrencyTotals(receivablesAging.totalsByCurrency)}</h3>
          <AgingTable report={receivablesAging} partyId={agingCustomerId} currency={agingCurrency} bucket={agingBucket} />
          <h3 className="subsection-title">Payables (suppliers) — {formatCurrencyTotals(payablesAging.totalsByCurrency)}</h3>
          <AgingTable report={payablesAging} partyId={agingSupplierId} currency={agingCurrency} bucket={agingBucket} />
          <h3 className="subsection-title">Record a credit / debit note (adjustment)</h3>
          <div className="allocation-form">
            <label>Party type<select value={adjustmentPartyType} onChange={(event) => setAdjustmentPartyType(event.target.value as 'customer' | 'supplier')}><option value="customer">Customer</option><option value="supplier">Supplier</option></select></label>
            <label>Party<select value={adjustmentPartyId} onChange={(event) => setAdjustmentPartyId(event.target.value)}><option value="">Select party</option>{adjustmentPartyType === 'customer' ? data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.displayName}</option>) : data.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
            <label>Kind<select value={adjustmentKind} onChange={(event) => setAdjustmentKind(event.target.value as 'credit_note' | 'debit_note')}><option value="credit_note">Credit note</option><option value="debit_note">Debit note</option></select></label>
            <label>Amount (Rs)<input type="number" min="0.01" step="0.01" value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(event.target.value)} /></label>
            <label>Reason<input type="text" value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} /></label>
            <button type="button" className="secondary-button" onClick={() => void run(() => addLedgerAdjustment({ partyType: adjustmentPartyType, partyId: adjustmentPartyId, kind: adjustmentKind, amountMinor: rupeesToMinor(adjustmentAmount), currency: 'PKR', date: new Date().toISOString().slice(0, 10), reason: adjustmentReason }), 'Adjustment recorded.')}>Add adjustment</button>
          </div>
        </section>
      )}

      {tab === 'recurring' && (
        <section className="sales-section">
          <div className="sales-section-header"><div><span className="section-kicker">RECURRING OBLIGATIONS</span><h2>Recurring bills and obligations</h2></div></div>
          <div className="allocation-form">
            <label>Name<input type="text" value={recurringName} onChange={(event) => setRecurringName(event.target.value)} placeholder="e.g. Shop rent" /></label>
            <label>Category<select value={recurringCategory} onChange={(event) => setRecurringCategory(event.target.value as typeof recurringCategory)}><option value="rent">Rent</option><option value="salaries">Salaries</option><option value="utilities">Utilities</option><option value="advertising">Advertising</option><option value="subscription">Subscription</option><option value="restocking">Restocking</option><option value="other">Other</option></select></label>
            <label>Payee<input type="text" value={recurringPayee} onChange={(event) => setRecurringPayee(event.target.value)} /></label>
            <label>Amount (Rs)<input type="number" min="0" step="0.01" value={recurringAmount} onChange={(event) => setRecurringAmount(event.target.value)} /></label>
            <label>Frequency<select value={recurringFrequency} onChange={(event) => setRecurringFrequency(event.target.value as typeof recurringFrequency)}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label>
            <label>Start date<input type="date" value={recurringStart} onChange={(event) => setRecurringStart(event.target.value)} /></label>
            <label>End date (optional)<input type="date" value={recurringEnd} onChange={(event) => setRecurringEnd(event.target.value)} /></label>
            <button type="button" className="button-primary" onClick={() => void run(() => saveRecurringObligation({ name: recurringName, category: recurringCategory, payee: recurringPayee || undefined, amountMinor: rupeesToMinor(recurringAmount), currency: 'PKR', frequency: recurringFrequency, startDate: recurringStart, endDate: recurringEnd || undefined, nextDueDate: recurringStart, status: 'active' }), 'Recurring obligation saved.')}>Add recurring obligation</button>
          </div>
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={() => void run(() => generateRecurringOccurrences(), 'Missing recurring occurrences generated (once each).')}>Generate due occurrences</button>
          </div>
          {data.recurringObligations.length ? (
            <div className="responsive-table"><table><thead><tr><th>Name</th><th>Category</th><th>Amount</th><th>Frequency</th><th>Next due</th><th>Status</th><th></th></tr></thead><tbody>
              {data.recurringObligations.map((recurring) => (
                <tr key={recurring.id}>
                  <td>{recurring.name}{recurring.payee ? ` · ${recurring.payee}` : ''}</td><td>{recurring.category}</td><td>{money(recurring.amountMinor)}</td><td>{recurring.frequency}</td><td>{recurring.nextDueDate}</td><td>{recurring.status}</td>
                  <td>
                    <button type="button" className="text-button" onClick={() => void run(() => setRecurringStatus(recurring.id, recurring.status === 'active' ? 'paused' : 'active'), 'Recurring status updated.')}>{recurring.status === 'active' ? 'Pause' : 'Resume'}</button>
                    <button type="button" className="text-button" onClick={() => void run(() => setRecurringStatus(recurring.id, 'cancelled'), 'Recurring obligation cancelled.')}>Cancel</button>
                  </td>
                </tr>
              ))}
            </tbody></table></div>
          ) : <p className="empty-copy">No recurring obligations yet. Add rent, salaries, utilities, advertising, subscriptions or restocking commitments.</p>}

          <h3 className="subsection-title">Generated occurrences</h3>
          {data.financialObligations.filter((obligation) => obligation.recurringSourceId).length ? (
            <div className="responsive-table"><table><thead><tr><th>Occurrence</th><th>Due date</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>
              {data.financialObligations.filter((obligation) => obligation.recurringSourceId).map((obligation) => (
                <tr key={obligation.id}><td>{obligation.name}</td><td>{obligation.dueDate}</td><td>{money(obligation.amountMinor)}</td><td>{obligation.status}</td>
                  <td>
                    {obligation.status !== 'paid' && obligation.status !== 'skipped' && <button type="button" className="text-button" onClick={() => void run(() => markOccurrencePaid(obligation.id, new Date().toISOString().slice(0, 10)), 'Occurrence marked paid.')}>Mark paid</button>}
                    {obligation.status !== 'paid' && obligation.status !== 'skipped' && <button type="button" className="text-button" onClick={() => void run(() => skipOccurrence(obligation.id), 'Occurrence skipped.')}>Skip</button>}
                  </td>
                </tr>
              ))}
            </tbody></table></div>
          ) : <p className="empty-copy">No occurrences generated yet. Occurrences are generated once per period into the Cash Flow Radar schedule.</p>}
        </section>
      )}
    </div>
  )
}

function formatCurrencyTotals(totals: Record<string, number>) {
  return Object.entries(totals).map(([currency, minor]) => `${currency} ${(minor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`).join(' · ') || 'No outstanding balances'
}

function AgingTable({ report, partyId, currency, bucket }: { report: ReturnType<typeof buildReceivablesAging>; partyId: string; currency: string; bucket: AgingBucket | '' }) {
  const rowsByBucket = Object.fromEntries(AGING_BUCKETS.map((key) => [key, report.buckets[key].rows.filter((row) => (!partyId || row.partyId === partyId) && (!currency || row.currency === currency))])) as Record<AgingBucket, typeof report.buckets[AgingBucket]['rows']>
  const visibleBuckets = bucket ? [bucket] : AGING_BUCKETS
  return (
    <div className="responsive-table"><table>
      <thead><tr><th>Bucket</th><th>Count</th><th>Amount by currency</th></tr></thead>
      <tbody>
        {visibleBuckets.map((key: AgingBucket) => (
          <tr key={key}><td>{AGING_LABELS[key]}</td><td>{rowsByBucket[key].length}</td><td>{formatCurrencyTotals(rowsByBucket[key].reduce<Record<string, number>>((totals, row) => { totals[row.currency] = (totals[row.currency] ?? 0) + row.outstandingMinor; return totals }, {}))}</td></tr>
        ))}
      </tbody>
    </table>
    <details>
      <summary style={{ cursor: 'pointer' }}><CircleHelp size={13} /> Inspect outstanding records</summary>
      {visibleBuckets.map((key) => rowsByBucket[key].length > 0 && (
        <div key={key}>
          <strong>{AGING_LABELS[key]}</strong>
          <ul>{rowsByBucket[key].map((row) => <li key={row.targetId}>{row.label} · party {row.partyId || 'unlinked'} · source {row.targetId} · due {row.dueDate ?? '—'} · {row.currency} {(row.outstandingMinor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })}{row.overdueDays > 0 ? ` · ${row.overdueDays} days overdue` : ''}</li>)}</ul>
        </div>
      ))}
    </details></div>
  )
}


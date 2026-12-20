import { describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { calculateCourierFeeVariances, summariseCourierFeeVariances } from '../domain/courierFees'
import { calculateReconciliationSummary, refreshReconciliationIssues } from '../domain/settlement'
import { buildPayablesAging, buildReceivablesAging } from '../domain/khata'
import { buildExportTable } from '../services/exportService'
import { createTutorialData } from '../data/tutorialData'
import { tutorialSettlementRows } from '../data/tutorialFiles'
import type { SharedBusinessData } from '../types/data'

const r = (amount: number) => amount * 100
const timestamp = '2026-12-15T12:00:00.000Z'

function fourCodOrderAcceptanceFixture(): SharedBusinessData {
  const data = createDemoBusinessData()
  data.orders = [
    { id: 'O-101', orderDate: '2026-12-01', dispatchDate: '2026-12-02', courierPartner: 'Courier A', channel: 'cod', paymentMethod: 'cod', fulfilmentStatus: 'delivered', status: 'confirmed', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: r(5000), tenderTotalMinor: r(5000), changeDueMinor: 0, expectedCourierFeeMinor: r(250), expectedNetSettlementMinor: r(4750), provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'O-102', orderDate: '2026-12-02', dispatchDate: '2026-12-03', courierPartner: 'Courier B', channel: 'cod', paymentMethod: 'cod', fulfilmentStatus: 'delivered', status: 'confirmed', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: r(6000), tenderTotalMinor: r(6000), changeDueMinor: 0, expectedCourierFeeMinor: r(300), expectedNetSettlementMinor: r(5700), provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'O-103', orderDate: '2026-12-03', dispatchDate: '2026-12-04', courierPartner: 'Courier C', channel: 'cod', paymentMethod: 'cod', fulfilmentStatus: 'delivered', status: 'confirmed', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: r(12000), tenderTotalMinor: r(12000), changeDueMinor: 0, expectedCourierFeeMinor: r(400), expectedNetSettlementMinor: r(11600), provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'O-104', orderDate: '2026-12-04', dispatchDate: '2026-12-05', courierPartner: 'Courier A', channel: 'cod', paymentMethod: 'cod', fulfilmentStatus: 'delivered', status: 'confirmed', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: r(3000), tenderTotalMinor: r(3000), changeDueMinor: 0, expectedCourierFeeMinor: r(250), expectedNetSettlementMinor: r(2750), provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
  ]
  data.courierRateCards = [
    { id: 'rate-a', courierName: 'Courier A', effectiveDate: '2026-11-01', currency: 'PKR', flatShippingMinor: r(250), createdAt: timestamp, updatedAt: timestamp },
    { id: 'rate-b', courierName: 'Courier B', effectiveDate: '2026-11-01', currency: 'PKR', flatShippingMinor: r(300), createdAt: timestamp, updatedAt: timestamp },
    { id: 'rate-c', courierName: 'Courier C', effectiveDate: '2026-11-01', currency: 'PKR', flatShippingMinor: r(400), createdAt: timestamp, updatedAt: timestamp },
  ]
  data.courierSettlementLines = [
    { id: 'line-101', courierName: 'Courier A', orderId: 'O-101', expectedNetMinor: r(4750), reportedNetMinor: r(4750), actualCourierFeeMinor: r(250), currency: 'PKR', status: 'matched' },
    { id: 'line-102', courierName: 'Courier B', orderId: 'O-102', expectedNetMinor: r(5700), reportedNetMinor: r(5500), actualCourierFeeMinor: r(500), currency: 'PKR', status: 'issue', sourceImportId: 'courier-import-1', sourceWorksheet: 'COD', sourceRow: 4 },
    { id: 'line-103', courierName: 'Courier C', orderId: 'O-103', expectedNetMinor: r(11600), reportedNetMinor: r(11600), actualCourierFeeMinor: r(400), currency: 'PKR', status: 'matched' },
    { id: 'line-104', courierName: 'Courier A', orderId: 'O-104', expectedNetMinor: r(2750), reportedNetMinor: r(2750), actualCourierFeeMinor: r(250), currency: 'PKR', status: 'matched' },
  ]
  data.bankTransactions = [
    { id: 'bank-201', bankReference: 'B-201', postedAt: '2026-12-10', amountMinor: r(10250), currency: 'PKR', direction: 'credit', provenance: 'manual' },
    { id: 'bank-202', bankReference: 'B-202', postedAt: '2026-12-12', amountMinor: r(14100), currency: 'PKR', direction: 'credit', provenance: 'manual' },
  ]
  data.bankAllocations = [
    { id: 'allocation-101', bankTransactionId: 'bank-201', courierSettlementLineId: 'line-101', orderId: 'O-101', allocatedMinor: r(4750), currency: 'PKR', allocationType: 'manual' },
    { id: 'allocation-102', bankTransactionId: 'bank-201', courierSettlementLineId: 'line-102', orderId: 'O-102', allocatedMinor: r(5500), currency: 'PKR', allocationType: 'manual' },
    { id: 'allocation-103', bankTransactionId: 'bank-202', courierSettlementLineId: 'line-103', orderId: 'O-103', allocatedMinor: r(11600), currency: 'PKR', allocationType: 'manual' },
    { id: 'allocation-104', bankTransactionId: 'bank-202', courierSettlementLineId: 'line-104', orderId: 'O-104', allocatedMinor: r(2500), currency: 'PKR', allocationType: 'manual' },
  ]
  data.reconciliationIssues = refreshReconciliationIssues(data)
  return data
}

describe('connected four-COD-order settlement acceptance example', () => {
  it('reports COD-2 courier deduction and COD-3 bank shortfall from the generated practice workbooks', () => {
    const data = createTutorialData()
    const courierRows = tutorialSettlementRows(data, 'courier')
    const bankRows = tutorialSettlementRows(data, 'bank')
    const cod2Courier = courierRows.find((row) => row.order_id === 'DEMO-COD-2')!
    const cod3Courier = courierRows.find((row) => row.order_id === 'DEMO-COD-3')!
    const cod2Bank = bankRows.find((row) => row.settlement_reference === 'PRACTICE-PAYOUT-DEMO-COD-2')!
    const cod3Bank = bankRows.find((row) => row.settlement_reference === 'PRACTICE-PAYOUT-DEMO-COD-3')!

    data.courierSettlementLines = [
      { id: 'practice-cod2', courierName: 'Practice Courier', orderId: 'DEMO-COD-2', trackingNumber: 'DEMO-TRACK-2', settlementReference: cod2Courier.settlement_reference!, expectedNetMinor: r(cod2Courier.expected_net!), reportedNetMinor: r(cod2Courier.reported_net!), currency: 'PKR', status: 'issue' },
      { id: 'practice-cod3', courierName: 'Practice Courier', orderId: 'DEMO-COD-3', trackingNumber: 'DEMO-TRACK-3', settlementReference: cod3Courier.settlement_reference!, expectedNetMinor: r(cod3Courier.expected_net!), reportedNetMinor: r(cod3Courier.reported_net!), currency: 'PKR', status: 'matched' },
    ]
    data.bankTransactions = [
      { id: 'practice-bank-cod2', bankReference: cod2Bank.bank_reference!, postedAt: cod2Bank.posted_date!, amountMinor: r(cod2Bank.amount!), currency: 'PKR', direction: 'credit', settlementReference: cod2Bank.settlement_reference!, provenance: 'imported' },
      { id: 'practice-bank-cod3', bankReference: cod3Bank.bank_reference!, postedAt: cod3Bank.posted_date!, amountMinor: r(cod3Bank.amount!), currency: 'PKR', direction: 'credit', settlementReference: cod3Bank.settlement_reference!, provenance: 'imported' },
    ]
    data.bankAllocations = []

    expect(cod2Courier.expected_net).toBe(1950)
    expect(cod2Courier.reported_net).toBe(1750)
    expect(cod3Courier.expected_net).toBe(5450)
    expect(cod3Courier.reported_net).toBe(5450)
    expect(cod2Bank.amount).toBe(1750)
    expect(cod3Bank.amount).toBe(5350)

    data.reconciliationIssues = refreshReconciliationIssues(data)
    expect(data.reconciliationIssues.find((issue) => issue.orderId === 'DEMO-COD-2')).toMatchObject({ type: 'unexpected_courier_deduction', amountMinor: r(200), explanation: expect.stringContaining('PKR 200.00') })
    expect(data.reconciliationIssues.find((issue) => issue.orderId === 'DEMO-COD-3')).toMatchObject({ type: 'bank_outstanding', amountMinor: r(100), bankTransactionIds: ['practice-bank-cod3'], explanation: expect.stringContaining('PKR 100.00') })
  })

  it('separates the PKR 200 courier variance, PKR 250 bank outstanding and PKR 450 total COD gap', () => {
    const data = fourCodOrderAcceptanceFixture()
    const summary = calculateReconciliationSummary(data)
    const fees = summariseCourierFeeVariances(calculateCourierFeeVariances(data))

    expect(summary).toMatchObject({ expectedMinor: r(24800), courierReportedMinor: r(24600), bankReceivedMinor: r(24350), unexpectedCourierDeductionMinor: r(200), bankOutstandingMinor: r(250), totalDifferenceMinor: r(450) })
    expect(fees.totalVarianceMinor).toBe(r(200))
    expect(data.reconciliationIssues.find((issue) => issue.type === 'unexpected_courier_deduction' && issue.orderId === 'O-102')).toMatchObject({ amountMinor: r(200), courierSettlementLineId: 'line-102', sourceImportId: 'courier-import-1', sourceWorksheet: 'COD', sourceRow: 4 })
    expect(data.reconciliationIssues.find((issue) => issue.type === 'bank_outstanding' && issue.orderId === 'O-104')).toMatchObject({ amountMinor: r(250), courierSettlementLineId: 'line-104', bankTransactionIds: ['bank-202'] })
    const exported = buildExportTable(data, 'settlement_discrepancies', { status: 'open', currency: 'PKR' })
    const exportedAmountMinor = exported.rows.reduce((sum, row) => sum + Math.round(Number(row.amount) * 100), 0)
    expect(exportedAmountMinor).toBe(r(450))
    expect(exported.summary).toContain('PKR 450.00')
  })

  it('reconciles the extensive example supplier payable and customer aging to their invoice/bill records', () => {
    const data = createDemoBusinessData()
    data.businessProfiles[0].snapshotDate = '2026-12-18'
    const customer = { id: 'nisa-aging-customer', displayName: 'Nisa Aging Customer', countryCode: 'PK' as const, openingBalanceMinor: 0, provenance: 'manual' as const, createdAt: timestamp, updatedAt: timestamp }
    const supplier = { id: 'nisa-aging-supplier', name: 'Bismillah Textiles', openingBalanceMinor: 0, provenance: 'manual' as const, createdAt: timestamp, updatedAt: timestamp }
    data.customers = [customer]
    data.suppliers = [supplier]
    data.invoices = [
      { id: 'nisa-overdue-invoice', customerId: customer.id, invoiceNumber: 'NISA-OVERDUE', issueDate: '2026-11-20', dueDate: '2026-12-10', status: 'unpaid', currency: 'PKR', discountMinor: 0, shippingMinor: 0, manualTaxMinor: 0, totalMinor: r(8000), paidMinor: 0, provenance: 'manual' },
      { id: 'nisa-current-invoice', customerId: customer.id, invoiceNumber: 'NISA-CURRENT', issueDate: '2026-12-10', dueDate: '2026-12-25', status: 'unpaid', currency: 'PKR', discountMinor: 0, shippingMinor: 0, manualTaxMinor: 0, totalMinor: r(25000), paidMinor: 0, provenance: 'manual' },
    ]
    data.supplierBills = [{ id: 'nisa-local-bill', supplierId: supplier.id, billNumber: 'LPO-014-BILL', issueDate: '2026-12-02', dueDate: '2026-12-19', amountMinor: r(118250), currency: 'PKR', status: 'partly_paid', provenance: 'manual', createdAt: timestamp, updatedAt: timestamp }]
    data.paymentRecords = [{ id: 'nisa-supplier-payment', payerType: 'supplier', payerReference: supplier.name, supplierId: supplier.id, paidAt: '2026-12-10', amountMinor: r(73250), currency: 'PKR', method: 'manual', provenance: 'manual' }]
    data.paymentAllocations = [{ id: 'nisa-payment-allocation', paymentRecordId: 'nisa-supplier-payment', targetType: 'supplier_bill', targetId: 'nisa-local-bill', allocatedMinor: r(73250), currency: 'PKR', createdAt: timestamp }]

    const receivables = buildReceivablesAging(data, '2026-12-18')
    const payables = buildPayablesAging(data, '2026-12-18')

    expect(receivables.totalsByCurrency.PKR).toBe(r(33000))
    expect(receivables.buckets['8_15'].amountMinor).toBe(r(8000))
    expect(receivables.buckets.not_due.rows).toContainEqual(expect.objectContaining({ targetId: 'nisa-current-invoice', partyId: customer.id, outstandingMinor: r(25000) }))
    expect(payables.totalsByCurrency.PKR).toBe(r(45000))
    expect(payables.buckets.not_due.rows).toContainEqual(expect.objectContaining({ targetId: 'nisa-local-bill', partyId: supplier.id, outstandingMinor: r(45000) }))
  })
})

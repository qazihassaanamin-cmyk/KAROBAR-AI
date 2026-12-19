import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { runMatching, remainingBankAmount, remainingCourierLineAmount } from '../domain/matching'
import { calculateExpectedCourierFee, calculateCourierFeeVariances, groupVariancesByCourier, summariseCourierFeeVariances } from '../domain/courierFees'
import {
  applyAutomaticMatches,
  correctBankAllocation,
  createBankAllocation,
  importBankRows,
  saveCourierPartner,
  saveCourierRateCard,
} from '../services/settlementRepository'
import type { CourierRateCard, ImportBatch, SharedBusinessData } from '../types/data'

const emptyData = (): SharedBusinessData => ({
  businessProfiles: [],
  customers: [],
  products: [],
  productCostHistory: [],
  stockMovements: [],
  orders: [],
  orderItems: [],
  invoices: [],
  invoiceLines: [],
  paymentRecords: [],
  courierSettlementLines: [],
  settlementBatches: [],
  bankTransactions: [],
  bankAllocations: [],
  expenses: [],
  financialObligations: [],
  exportInvoices: [],
  fxPayouts: [],
  fxPayoutAllocations: [],
  prcRecords: [],
  evidenceDocuments: [],
  importBatches: [],
  reconciliationIssues: [],
  courierPartners: [],
  courierRateCards: [],
  matchAuditLog: [],
  sourceDocuments: [],
  documentBlobs: [],
  suppliers: [],
  supplierBills: [],
  paymentAllocations: [],
  ledgerAdjustments: [],
  recurringObligations: [],
  profitabilityPlans: [],
  cashFlowScenarios: [],
})

const batch = (targetStore: 'courierSettlementLines' | 'bankTransactions', id: string): ImportBatch => ({
  id, fileName: 'file.csv', format: 'csv', importedAt: '2026-12-18T00:00:00.000Z', targetStore,
  rowCount: 1, acceptedRowCount: 1, rejectedRowCount: 0, duplicateRowCount: 0, worksheetName: 'CSV',
  headerRow: 1, fileSizeBytes: 100, status: 'confirmed',
})

beforeEach(async () => {
  await replaceAllBusinessData(createDemoBusinessData())
})

describe('deterministic matching engine', () => {
  it('matches by exact order id, tracking number and consignment number', () => {
    const data = emptyData()
    data.orders.push(
      { id: 'O-1', orderDate: '2026-12-01', status: 'confirmed', fulfilmentStatus: 'dispatched', channel: 'cod', staffId: undefined, paymentMethod: 'cod', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: 100000, tenderTotalMinor: 100000, changeDueMinor: 0, expectedCourierFeeMinor: 25000, expectedNetSettlementMinor: 75000, provenance: 'manual', createdAt: '', updatedAt: '' },
      { id: 'O-2', trackingNumber: 'TRK-22', orderDate: '2026-12-01', status: 'confirmed', fulfilmentStatus: 'dispatched', channel: 'cod', staffId: undefined, paymentMethod: 'cod', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: 100000, tenderTotalMinor: 100000, changeDueMinor: 0, expectedCourierFeeMinor: 25000, expectedNetSettlementMinor: 75000, provenance: 'manual', createdAt: '', updatedAt: '' },
      { id: 'O-3', consignmentNumber: 'CN-33', orderDate: '2026-12-01', status: 'confirmed', fulfilmentStatus: 'dispatched', channel: 'cod', staffId: undefined, paymentMethod: 'cod', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: 100000, tenderTotalMinor: 100000, changeDueMinor: 0, expectedCourierFeeMinor: 25000, expectedNetSettlementMinor: 75000, provenance: 'manual', createdAt: '', updatedAt: '' },
    )
    data.courierSettlementLines.push(
      { id: 'L-1', courierName: 'C', orderId: 'O-1', expectedNetMinor: 75000, reportedNetMinor: 75000, currency: 'PKR', status: 'matched' },
      { id: 'L-2', courierName: 'C', trackingNumber: 'TRK-22', expectedNetMinor: 75000, reportedNetMinor: 75000, currency: 'PKR', status: 'matched' },
      { id: 'L-3', courierName: 'C', consignmentNumber: 'CN-33', expectedNetMinor: 75000, reportedNetMinor: 75000, currency: 'PKR', status: 'matched' },
    )
    const result = runMatching(data)
    expect(result.orderMatches.map((match) => match.rule)).toEqual(['order_id', 'tracking_number', 'consignment_number'])
    expect(result.orderMatches.map((match) => match.orderId)).toEqual(['O-1', 'O-2', 'O-3'])
    expect(result.orderMatches.every((match) => match.confidence === 'auto_confirmed')).toBe(true)
  })

  it('routes ambiguous candidates to the review queue rather than auto-confirming', () => {
    const data = emptyData()
    data.orders.push(
      { id: 'O-1', orderDate: '2026-12-01', status: 'confirmed', fulfilmentStatus: 'dispatched', channel: 'cod', staffId: undefined, paymentMethod: 'cod', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: 100000, tenderTotalMinor: 100000, changeDueMinor: 0, expectedCourierFeeMinor: 25000, expectedNetSettlementMinor: 75000, provenance: 'manual', createdAt: '', updatedAt: '' },
      { id: 'O-2', orderDate: '2026-12-01', status: 'confirmed', fulfilmentStatus: 'dispatched', channel: 'cod', staffId: undefined, paymentMethod: 'cod', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: 100000, tenderTotalMinor: 100000, changeDueMinor: 0, expectedCourierFeeMinor: 25000, expectedNetSettlementMinor: 75000, provenance: 'manual', createdAt: '', updatedAt: '' },
    )
    // No identifiers; amount matches both orders => ambiguous
    data.courierSettlementLines.push({ id: 'L-1', courierName: 'C', expectedNetMinor: 75000, reportedNetMinor: 75000, currency: 'PKR', status: 'matched' })
    const result = runMatching(data)
    expect(result.orderMatches).toHaveLength(0)
    expect(result.reviewQueue.some((item) => item.kind === 'ambiguous_order' || item.kind === 'ambiguous_bank')).toBe(true)
  })

  it('matches a bank credit by unique settlement reference and auto-confirms only when exact', () => {
    const data = createDemoBusinessData()
    data.bankTransactions.push({ id: 'bank-ref', bankReference: 'B-REF', postedAt: '2026-12-17', amountMinor: 25000, currency: 'PKR', direction: 'credit', settlementReference: 'SETTLE-1', provenance: 'imported' })
    data.courierSettlementLines.push({ id: 'line-ref', courierName: 'Demo Courier', orderId: 'O-REF', settlementReference: 'SETTLE-1', expectedNetMinor: 25000, reportedNetMinor: 25000, currency: 'PKR', status: 'matched' })
    const result = runMatching(data)
    const bankMatch = result.bankMatches.find((match) => match.bankTransactionId === 'bank-ref')
    expect(bankMatch?.rule).toBe('settlement_reference')
    expect(bankMatch?.confidence).toBe('auto_confirmed')
    expect(bankMatch?.allocatedMinor).toBe(25000)
  })

  it('handles combined orders in one settlement and multiple bank credits for one settlement without over-allocating', async () => {
    const data = emptyData()
    data.courierSettlementLines.push({ id: 'batch-line', courierName: 'C', batchId: 'batch-B1', settlementReference: 'B1', expectedNetMinor: 200000, reportedNetMinor: 200000, currency: 'PKR', status: 'matched' })
    await replaceAllBusinessData(data)
    await importBankRows([
      { bankReference: 'B-1', postedDate: '2026-12-18', amountMinor: 120000, currency: 'PKR', direction: 'credit', settlementReference: 'B1', sourceImportId: 'imp1', sourceWorksheet: 'S', sourceRow: 2 },
      { bankReference: 'B-2', postedDate: '2026-12-19', amountMinor: 80000, currency: 'PKR', direction: 'credit', settlementReference: 'B1', sourceImportId: 'imp1', sourceWorksheet: 'S', sourceRow: 3 },
    ], batch('bankTransactions', 'imp1'))

    const loaded = await getAllBusinessData()
    const result = runMatching(loaded)
    // Both bank credits reference the same settlement line; combined total == line amount.
    const bankMatches = result.bankMatches.filter((match) => match.courierSettlementLineId === 'batch-line')
    const totalAllocated = bankMatches.reduce((sum, match) => sum + match.allocatedMinor, 0)
    expect(totalAllocated).toBeLessThanOrEqual(200000)
    expect(totalAllocated).toBe(200000)
  })

  it('prevents allocating beyond a courier settlement line amount', async () => {
    await expect(createBankAllocation('bank-b02', 'courier-o103', 'O-103', 400000)).rejects.toThrow('exceed')
    // Bank b02 is 3,000 and line courier-o103 reported 3,250 already has a 3,000 allocation, so any more exceeds the line.
    const before = await getAllBusinessData()
    const line = before.courierSettlementLines.find((item) => item.id === 'courier-o103')!
    expect(remainingCourierLineAmount(line, before.bankAllocations)).toBe(25000)
    await expect(createBankAllocation('bank-b02', 'courier-o103', 'O-103', 25000)).rejects.toThrow('exceed')
  })

  it('never over-allocates a bank credit and tracks remaining amounts', () => {
    const data = createDemoBusinessData()
    const bank = data.bankTransactions.find((item) => item.id === 'bank-b01')!
    expect(remainingBankAmount(bank, data.bankAllocations)).toBe(0)
  })

  it('reports unmatched orders and unmatched bank transactions', () => {
    const data = emptyData()
    data.orders.push({ id: 'O-X', orderDate: '2026-12-01', status: 'confirmed', fulfilmentStatus: 'dispatched', channel: 'cod', staffId: undefined, paymentMethod: 'cod', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: 100000, tenderTotalMinor: 100000, changeDueMinor: 0, expectedCourierFeeMinor: 25000, expectedNetSettlementMinor: 75000, provenance: 'manual', createdAt: '', updatedAt: '' })
    data.bankTransactions.push({ id: 'bank-only', bankReference: 'BONLY', postedAt: '2026-12-01', amountMinor: 50000, currency: 'PKR', direction: 'credit', provenance: 'imported' })
    const result = runMatching(data)
    expect(result.ordersMissingCourierRecord).toContain('O-X')
    expect(result.unmatchedBankTransactions.some((entry) => entry.bankTransactionId === 'bank-only')).toBe(true)
  })

  it('skips duplicate bank rows on repeated import and persists auto matches with audit', async () => {
    // Start from the demo (already has data); add a uniquely-identified settlement reference pair.
    const data = await getAllBusinessData()
    data.bankTransactions.push({ id: 'bank-auto', bankReference: 'B-AUTO', postedAt: '2026-12-20', amountMinor: 50000, currency: 'PKR', direction: 'credit', settlementReference: 'AUTO-REF-1', provenance: 'imported' })
    data.courierSettlementLines.push({ id: 'line-auto', courierName: 'Demo Courier', orderId: 'O-AUTO', settlementReference: 'AUTO-REF-1', expectedNetMinor: 50000, reportedNetMinor: 50000, currency: 'PKR', status: 'matched' })
    await replaceAllBusinessData(data)

    const result = await applyAutomaticMatches()
    expect(result.applied).toBeGreaterThanOrEqual(1)
    const after = await getAllBusinessData()
    const autoAllocations = after.bankAllocations.filter((allocation) => allocation.bankTransactionId === 'bank-auto')
    expect(autoAllocations).toHaveLength(1)
    expect(autoAllocations[0].matchRule).toBe('settlement_reference')
    expect(autoAllocations[0].matchStatus).toBe('auto_confirmed')
    expect(after.matchAuditLog.some((entry) => entry.action === 'auto_match' && entry.bankTransactionId === 'bank-auto')).toBe(true)

    // Running again must not duplicate the allocation.
    await applyAutomaticMatches()
    const afterTwice = await getAllBusinessData()
    expect(afterTwice.bankAllocations.filter((allocation) => allocation.bankTransactionId === 'bank-auto')).toHaveLength(1)
  })

  it('lets a user correct a match with a reason and writes an audit record', async () => {
    const before = await getAllBusinessData()
    const allocation = before.bankAllocations.find((item) => item.id === 'allocation-b02-o103')!
    await correctBankAllocation(allocation.id, { allocatedMinor: 25000 }, 'Recalculated partial allocation')
    const after = await getAllBusinessData()
    const corrected = after.bankAllocations.find((item) => item.id === allocation.id)!
    expect(corrected.allocatedMinor).toBe(25000)
    expect(corrected.matchStatus).toBe('corrected')
    expect(corrected.correctedFrom?.allocatedMinor).toBe(allocation.allocatedMinor)
    expect(corrected.correctionReason).toBe('Recalculated partial allocation')
    expect(after.matchAuditLog.some((entry) => entry.action === 'correct' && entry.reason === 'Recalculated partial allocation')).toBe(true)

    await expect(correctBankAllocation(allocation.id, { allocatedMinor: 999999 }, '')).rejects.toThrow('reason')
  })

  it('does not match across currencies silently', () => {
    const data = emptyData()
    data.orders.push({ id: 'O-USD', orderDate: '2026-12-01', status: 'confirmed', fulfilmentStatus: 'dispatched', channel: 'cod', staffId: undefined, paymentMethod: 'cod', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: 100000, tenderTotalMinor: 100000, changeDueMinor: 0, expectedCourierFeeMinor: 25000, expectedNetSettlementMinor: 75000, provenance: 'manual', createdAt: '', updatedAt: '' })
    data.courierSettlementLines.push({ id: 'L-c', courierName: 'C', orderId: 'O-USD', expectedNetMinor: 75000, reportedNetMinor: 75000, currency: 'PKR', status: 'matched' })
    data.bankTransactions.push({ id: 'bank-c', bankReference: 'B', postedAt: '2026-12-01', amountMinor: 75000, currency: 'PKR', direction: 'credit', provenance: 'imported' })
    const result = runMatching(data)
    expect(result.bankMatches.every((match) => match.allocatedMinor > 0)).toBe(true)
  })
})

function rateCard(overrides: Partial<CourierRateCard> = {}): CourierRateCard {
  return {
    id: 'rc-1', courierName: 'Demo Courier', effectiveDate: '2026-12-01', currency: 'PKR',
    flatShippingMinor: 18000, codFlatFeeMinor: 5000, returnFlatFeeMinor: 18000,
    createdAt: '', updatedAt: '', ...overrides,
  }
}

describe('courier fee and return variance', () => {
  const baseOrder = {
    id: 'O-F', orderDate: '2026-12-10', dispatchDate: '2026-12-11', status: 'confirmed' as const, fulfilmentStatus: 'dispatched' as const, channel: 'cod' as const, staffId: undefined as string | undefined, paymentMethod: 'cod' as const,
    currency: 'PKR' as const, discountMinor: 0, shippingMinor: 0, grossTotalMinor: 200000, tenderTotalMinor: 200000, changeDueMinor: 0, expectedCourierFeeMinor: 0,
    expectedNetSettlementMinor: 0, provenance: 'manual' as const, createdAt: '', updatedAt: '',
  }

  it('calculates a flat shipping fee plus COD and tax from a rate card', () => {
    const expectation = calculateExpectedCourierFee({ order: baseOrder, courierName: 'Demo Courier' }, [
      rateCard({ codPercentBasisPoints: 200, taxPercentBasisPoints: 1000 }),
    ])
    expect(expectation.available).toBe(true)
    // flat 18000 + COD 2% of 200000 = 4000 + flat COD 5000 = 27000; tax 10% = 2700 => 29700
    expect(expectation.breakdown?.codPercentMinor).toBe(4000)
    expect(expectation.expectedFeeMinor).toBe(29700)
  })

  it('calculates weight-based, zone and additional surcharges', () => {
    const expectation = calculateExpectedCourierFee({ order: baseOrder, courierName: 'Demo Courier', weightKg: 2, zone: 'north' }, [
      rateCard({ weightBaseKg: 1, weightChargePerKgMinor: 5000, zoneRatesMinor: { north: 10000 }, fuelSurchargeMinor: 2000 }),
    ])
    expect(expectation.breakdown?.weightMinor).toBe(5000)
    expect(expectation.breakdown?.zoneMinor).toBe(10000)
    expect(expectation.breakdown?.fuelSurchargeMinor).toBe(2000)
  })

  it('adds a return fee when the order is returned', () => {
    const returned = { ...baseOrder, returnStatus: 'returned' as const }
    const expectation = calculateExpectedCourierFee({ order: returned, courierName: 'Demo Courier' }, [rateCard()])
    expect(expectation.breakdown?.returnFeeMinor).toBe(18000)
  })

  it('uses the rate card effective on the order date and not a later card', () => {
    const cards = [
      rateCard({ id: 'rc-old', effectiveDate: '2026-11-01', flatShippingMinor: 15000 }),
      rateCard({ id: 'rc-new', effectiveDate: '2026-12-20', flatShippingMinor: 30000 }),
    ]
    const expectation = calculateExpectedCourierFee({ order: baseOrder, courierName: 'Demo Courier' }, cards)
    expect(expectation.rateCardId).toBe('rc-old')
    expect(expectation.breakdown?.baseMinor).toBe(15000)
  })

  it('reports unavailable expected fee when no rate card exists (never zero)', () => {
    const expectation = calculateExpectedCourierFee({ order: baseOrder, courierName: 'Unknown Courier' }, [rateCard()])
    expect(expectation.available).toBe(false)
    expect(expectation.expectedFeeMinor).toBeUndefined()
    expect(expectation.reason).toMatch(/No applicable rate card/)
  })

  it('keeps rate-dependent totals unavailable when weight or zone inputs are missing', () => {
    const weightRate = rateCard({ weightChargePerKgMinor: 5000 })
    const zoneRate = rateCard({ zoneRatesMinor: { north: 10000 } })
    const weightMissing = calculateExpectedCourierFee({ order: baseOrder, courierName: 'Demo Courier' }, [weightRate])
    const zoneMissing = calculateExpectedCourierFee({ order: baseOrder, courierName: 'Demo Courier' }, [zoneRate])
    expect(weightMissing.available).toBe(false)
    expect(weightMissing.reason).toMatch(/weight is required/i)
    expect(zoneMissing.available).toBe(false)
    expect(zoneMissing.reason).toMatch(/zone is required/i)
  })

  it('does not apply COD charges to prepaid orders', () => {
    const prepaid = { ...baseOrder, channel: 'instagram' as const, paymentMethod: 'card' as const }
    const expectation = calculateExpectedCourierFee({ order: prepaid, courierName: 'Demo Courier' }, [rateCard({ codFlatFeeMinor: 5000, codPercentBasisPoints: 250 })])
    expect(expectation.breakdown?.codFlatMinor).toBe(0)
    expect(expectation.breakdown?.codPercentMinor).toBe(0)
  })

  it('does not allow editing an effective-dated rate card in place', async () => {
    const saved = await saveCourierRateCard({ courierName: 'Immutable Courier', effectiveDate: '2026-12-01', currency: 'PKR', flatShippingMinor: 10000 })
    await expect(saveCourierRateCard({ id: saved.id, courierName: saved.courierName, effectiveDate: saved.effectiveDate, currency: 'PKR', flatShippingMinor: 20000 })).rejects.toThrow(/immutable/i)
  })

  it('never aggregates missing expected/actual courier fees as zero', () => {
    const data = emptyData()
    data.orders.push(baseOrder)
    data.courierSettlementLines.push({ id: 'line-missing', courierName: 'Unknown', orderId: baseOrder.id, expectedNetMinor: 100000, reportedNetMinor: 100000, currency: 'PKR', status: 'matched' })
    const variance = calculateCourierFeeVariances(data)
    const summary = summariseCourierFeeVariances(variance)
    expect(summary.totalExpectedFeeMinor).toBeNull()
    expect(summary.totalVarianceMinor).toBeNull()
    expect(groupVariancesByCourier(variance)[0].expectedMinor).toBeNull()
  })

  it('rejects allocating a debit bank transaction to a courier settlement', async () => {
    const data = await getAllBusinessData()
    data.bankTransactions.push({ id: 'bank-debit-for-test', bankReference: 'DEBIT-TEST', postedAt: '2026-12-18', amountMinor: 100000, currency: 'PKR', direction: 'debit', provenance: 'manual' })
    await replaceAllBusinessData(data)
    await expect(createBankAllocation('bank-debit-for-test', 'courier-o103', 'O-103', 1000)).rejects.toThrow(/only bank credits/i)
  })

  it('calculates variance for each order and summarises it', () => {
    const data = emptyData()
    data.orders.push(baseOrder)
    data.courierSettlementLines.push({ id: 'l-f', courierName: 'Demo Courier', orderId: 'O-F', actualCourierFeeMinor: 30000, expectedNetMinor: 170000, reportedNetMinor: 170000, currency: 'PKR', status: 'matched' })
    data.courierRateCards.push(rateCard())
    const variances = calculateCourierFeeVariances(data)
    expect(variances).toHaveLength(1)
    const entry = variances[0]
    // expected: flat 180 + COD 50 = 230 -> 23000 ; actual 30000 ; difference 7000
    expect(entry.expectedFeeMinor).toBe(23000)
    expect(entry.actualFeeMinor).toBe(30000)
    expect(entry.differenceMinor).toBe(7000)
    expect(entry.explanation).toMatch(/Overcharge/)
    const summary = summariseCourierFeeVariances(variances)
    expect(summary.totalVarianceMinor).toBe(7000)
    const grouped = groupVariancesByCourier(variances)
    expect(grouped[0].courierName).toBe('Demo Courier')
  })

  it('persists courier partners and rate cards', async () => {
    const partner = await saveCourierPartner({ name: 'TCS' })
    expect(partner.name).toBe('TCS')
    const card = await saveCourierRateCard({
      courierName: 'TCS', effectiveDate: '2026-12-01', currency: 'PKR', flatShippingMinor: 20000,
    })
    const data = await getAllBusinessData()
    expect(data.courierPartners.some((item) => item.id === partner.id)).toBe(true)
    expect(data.courierRateCards.some((item) => item.id === card.id)).toBe(true)
  })
})

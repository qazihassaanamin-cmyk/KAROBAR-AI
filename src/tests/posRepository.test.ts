import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  validateTenders,
  isTenderMethod,
  tenderMethodLabel,
  isImmediateTender,
} from '../domain/pos'
import type {
  OrderChannel,
  OrderPaymentMethod,
  SharedBusinessData,
  TenderMethod,
} from '../types/data'

const mockGetAllBusinessData = vi.fn()
let capturedWrittenData: SharedBusinessData | null = null

vi.mock('../services/database', () => ({
  getAllBusinessData: () => mockGetAllBusinessData(),
  replaceAllBusinessData: (data: SharedBusinessData) => {
    capturedWrittenData = data
    return Promise.resolve()
  },
  mutateBusinessDataAtomically: async <T,>(mutator: (data: SharedBusinessData) => T) => {
    const data = await mockGetAllBusinessData()
    const result = mutator(data)
    capturedWrittenData = data
    return result
  },
}))

import {
  closeCashDrawerSession,
  getOpenCashDrawerSession,
  openCashDrawerSession,
  postSaleAtomic,
  recordSaleReturn,
  searchProducts,
  updateOrderFulfilment,
} from '../services/posRepository'
import { changeOrderFulfilmentStatus, changeOrderStatus, createOrder } from '../services/salesRepository'

const emptyData = (): SharedBusinessData => ({
  businessProfiles: [],
  customers: [],
  products: [],
  productVariants: [],
  stockBalances: [],
  locations: [{ id: 'loc-1', name: 'Main Shop', kind: 'shop', isDefault: true, active: true, createdAt: '', updatedAt: '' }],
  orders: [],
  orderItems: [],
  orderTenders: [],
  invoices: [],
  invoiceLines: [],
  paymentRecords: [],
  ledgerAdjustments: [],
  stockMovements: [],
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
  suppliers: [],
  supplierBills: [],
  productCostHistory: [],
  reconciliationIssues: [],
  courierPartners: [],
  courierRateCards: [],
  profitabilityPlans: [],
  cashFlowScenarios: [],
  paymentAllocations: [],
  recurringObligations: [],
  cashDrawerSessions: [],
  saleReturns: [],
  matchAuditLog: [],
  sourceDocuments: [],
  documentBlobs: [],
})

const baseVariants: NonNullable<SharedBusinessData['productVariants']> = [
  {
    id: 'variant-shirt-m',
    productId: 'product-shirt',
    displayName: 'Black Shirt - M',
    attributes: { size: 'M', color: 'Black' },
    sku: 'SH-BLK-M',
    barcode: 'BC-SH-BLK-M',
    currency: 'PKR' as const,
    sellingPriceMinor: 250000,
    purchaseCostMinor: 120000,
    packagingCostMinor: 0,
    deliveryCostMinor: 0,
    otherVariableCostMinor: 0,
    reorderLevel: 2,
    physicalStock: 10,
    reservedStock: 0,
    active: true,
    createdAt: '2026-12-17T00:00:00.000Z',
    provenance: 'demo' as const,
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
  {
    id: 'variant-shirt-l',
    productId: 'product-shirt',
    displayName: 'Black Shirt - L',
    attributes: { size: 'L', color: 'Black' },
    sku: 'SH-BLK-L',
    currency: 'PKR' as const,
    sellingPriceMinor: 250000,
    purchaseCostMinor: 120000,
    packagingCostMinor: 0,
    deliveryCostMinor: 0,
    otherVariableCostMinor: 0,
    reorderLevel: 2,
    physicalStock: 5,
    reservedStock: 0,
    active: true,
    createdAt: '2026-12-17T00:00:00.000Z',
    provenance: 'demo' as const,
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
]

const productVariants = (data: SharedBusinessData) => data.productVariants ??= []
const stockBalances = (data: SharedBusinessData) => data.stockBalances ??= []
const cashDrawerSessions = (data: SharedBusinessData) => data.cashDrawerSessions ??= []

const baseData = (): SharedBusinessData => {
  const data = emptyData()
  data.products.push(
    { id: 'product-shirt', sku: 'SH-BLK', name: 'Black Shirt', currency: 'PKR', sellingPriceMinor: 250000, purchaseCostMinor: 120000, packagingCostMinor: 10000, deliveryCostMinor: 15000, otherVariableCostMinor: 5000, totalVariableCostMinor: 150000, openingStock: 15, physicalStock: 15, reservedStock: 0, reorderLevel: 5, active: true, provenance: 'demo', updatedAt: '' },
    { id: 'product-no-variant', sku: 'NV-001', name: 'No Variant Item', currency: 'PKR', sellingPriceMinor: 100000, purchaseCostMinor: 50000, packagingCostMinor: 0, deliveryCostMinor: 0, otherVariableCostMinor: 0, totalVariableCostMinor: 50000, openingStock: 20, physicalStock: 20, reservedStock: 0, reorderLevel: 2, active: true, provenance: 'demo', updatedAt: '' },
  )
  productVariants(data).push(...baseVariants)
  stockBalances(data).push(
    { id: 'sb-shirt-m', variantId: 'variant-shirt-m', productId: 'product-shirt', locationId: 'loc-1', onHand: 10, reserved: 0, incoming: 0, inTransit: 0, damagedQuarantined: 0, returnedAwaitingInspection: 0, updatedAt: '' },
    { id: 'sb-shirt-l', variantId: 'variant-shirt-l', productId: 'product-shirt', locationId: 'loc-1', onHand: 5, reserved: 0, incoming: 0, inTransit: 0, damagedQuarantined: 0, returnedAwaitingInspection: 0, updatedAt: '' },
    { id: 'sb-novariant', variantId: '', productId: 'product-no-variant', locationId: 'loc-1', onHand: 20, reserved: 0, incoming: 0, inTransit: 0, damagedQuarantined: 0, returnedAwaitingInspection: 0, updatedAt: '' },
  )
  return data
}

beforeEach(() => {
  vi.resetAllMocks()
  capturedWrittenData = null
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('validateTenders (domain)', () => {
  it('accepts exact single cash tender', () => {
    const result = validateTenders([{ method: 'cash', amountMinor: 50000 }], 50000)
    expect(result.totalTenderedMinor).toBe(50000)
    expect(result.changeDueMinor).toBe(0)
    expect(result.cashTenderedMinor).toBe(50000)
    expect(result.hasCredit).toBe(false)
  })

  it('accepts split tenders that sum to total', () => {
    const result = validateTenders(
      [{ method: 'cash', amountMinor: 30000 }, { method: 'card', amountMinor: 20000 }],
      50000,
    )
    expect(result.totalTenderedMinor).toBe(50000)
    expect(result.changeDueMinor).toBe(0)
    expect(result.cashTenderedMinor).toBe(30000)
  })

  it('rejects tender total below order total', () => {
    expect(() => validateTenders([{ method: 'cash', amountMinor: 40000 }], 50000)).toThrow('Tenders total')
  })

  it('rejects tender total above order total', () => {
    expect(() => validateTenders([{ method: 'cash', amountMinor: 60000 }, { method: 'card', amountMinor: 10000 }], 50000)).toThrow('Tenders total')
  })

  it('rejects invalid tender method', () => {
    expect(() => validateTenders([{ method: 'crypto' as TenderMethod, amountMinor: 50000 }], 50000)).toThrow('Invalid tender method')
  })

  it('rejects duplicate non-cash tender method', () => {
    expect(() => validateTenders([{ method: 'bank_transfer', amountMinor: 25000 }, { method: 'bank_transfer', amountMinor: 25000 }], 50000)).toThrow('Duplicate')
  })

  it('allows multiple cash tenders', () => {
    const result = validateTenders([{ method: 'cash', amountMinor: 25000 }, { method: 'cash', amountMinor: 25000 }], 50000)
    expect(result.totalTenderedMinor).toBe(50000)
  })

  it('rejects negative tender amount', () => {
    expect(() => validateTenders([{ method: 'cash', amountMinor: -100 }], 50000)).toThrow('non-negative')
  })

  it('rejects empty tenders', () => {
    expect(() => validateTenders([], 50000)).toThrow('Add at least one payment tender')
  })

  it('flags credit tender', () => {
    const result = validateTenders([{ method: 'credit', amountMinor: 50000 }], 50000)
    expect(result.hasCredit).toBe(true)
    expect(result.cashTenderedMinor).toBe(0)
    expect(result.changeDueMinor).toBe(0)
  })
})

describe('isTenderMethod', () => {
  it('returns true for valid methods', () => {
    expect(isTenderMethod('cash')).toBe(true)
    expect(isTenderMethod('card')).toBe(true)
    expect(isTenderMethod('bank_transfer')).toBe(true)
    expect(isTenderMethod('mobile_wallet')).toBe(true)
    expect(isTenderMethod('credit')).toBe(true)
  })

  it('returns false for invalid methods', () => {
    expect(isTenderMethod('crypto')).toBe(false)
    expect(isTenderMethod('')).toBe(false)
  })
})

describe('tenderMethodLabel', () => {
  it('returns display labels', () => {
    expect(tenderMethodLabel('cash')).toBe('Cash')
    expect(tenderMethodLabel('card')).toBe('Card / Terminal')
    expect(tenderMethodLabel('bank_transfer')).toBe('Bank Transfer')
    expect(tenderMethodLabel('mobile_wallet')).toBe('Mobile Wallet')
    expect(tenderMethodLabel('credit')).toBe('Credit / Unpaid')
  })
})

describe('isImmediateTender', () => {
  it('returns true for non-credit methods', () => {
    expect(isImmediateTender('cash')).toBe(true)
    expect(isImmediateTender('card')).toBe(true)
    expect(isImmediateTender('bank_transfer')).toBe(true)
    expect(isImmediateTender('mobile_wallet')).toBe(true)
  })

  it('returns false for credit', () => {
    expect(isImmediateTender('credit')).toBe(false)
  })
})

describe('cash drawer sessions', () => {
  it('opens a new cash drawer session', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const session = await openCashDrawerSession('staff-1', 50000)
    expect(session.status).toBe('open')
    expect(session.staffId).toBe('staff-1')
    expect(session.openingCashMinor).toBe(50000)
    expect(session.closedAt).toBeUndefined()
  })

  it('rejects opening a second session while one is open', async () => {
    const data = baseData()
    cashDrawerSessions(data).push({ id: 'cd-1', staffId: 'staff-1', openedAt: '2026-12-17T00:00:00.000Z', openingCashMinor: 10000, status: 'open' as const })
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(openCashDrawerSession('staff-2', 20000)).rejects.toThrow('already open')
  })

  it('closes a cash drawer session', async () => {
    const data = baseData()
    const session = { id: 'cd-1', staffId: 'staff-1', openedAt: '2026-12-17T00:00:00.000Z', openingCashMinor: 50000, status: 'open' as const }
    cashDrawerSessions(data).push(session)
    mockGetAllBusinessData.mockResolvedValue(data)

    const closed = await closeCashDrawerSession('cd-1', 52000)
    expect(closed.status).toBe('closed')
    expect(closed.closingCashMinor).toBe(52000)
    expect(closed.closedAt).toBeDefined()
  })

  it('rejects closing a non-existent session', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(closeCashDrawerSession('missing', 10000)).rejects.toThrow('not found')
  })

  it('rejects closing an already closed session', async () => {
    const data = baseData()
    cashDrawerSessions(data).push({ id: 'cd-1', staffId: 'staff-1', openedAt: '2026-12-17T00:00:00.000Z', openingCashMinor: 10000, closedAt: '2026-12-17T01:00:00.000Z', closingCashMinor: 10000, status: 'closed' as const })
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(closeCashDrawerSession('cd-1', 10000)).rejects.toThrow('already closed')
  })

  it('returns the open session', async () => {
    const data = baseData()
    const openSession = { id: 'cd-1', staffId: 'staff-1', openedAt: '2026-12-17T00:00:00.000Z', openingCashMinor: 50000, status: 'open' as const }
    cashDrawerSessions(data).push(openSession)
    cashDrawerSessions(data).push({ id: 'cd-2', staffId: 'staff-2', openedAt: '2026-12-17T00:00:00.000Z', openingCashMinor: 10000, closedAt: '2026-12-17T01:00:00.000Z', closingCashMinor: 10000, status: 'closed' as const })
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await getOpenCashDrawerSession()
    expect(result?.id).toBe('cd-1')
  })

  it('returns undefined when no session is open', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await getOpenCashDrawerSession()
    expect(result).toBeUndefined()
  })
})

describe('postSaleAtomic', () => {
  const baseInput = (overrides: Partial<Parameters<typeof postSaleAtomic>[0]> = {}) => ({
    channel: 'pos' as OrderChannel,
    staffId: 'staff-1',
    paymentMethod: 'cash' as OrderPaymentMethod,
    items: [
      { productId: 'product-shirt', variantId: 'variant-shirt-m', quantity: 1, discountMinor: 0 },
    ],
    discountMinor: 0,
    shippingMinor: 0,
    tenders: [{ method: 'cash' as TenderMethod, amountMinor: 250000 }],
    ...overrides,
  })

  it('posts a cash sale atomically', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await postSaleAtomic(baseInput())
    expect(result.order.id).toMatch(/^O-/)
    expect(result.order.status).toBe('confirmed')
    expect(result.order.fulfilmentStatus).toBe('dispatched')
    expect(result.order.channel).toBe('pos')
    expect(result.order.tenderTotalMinor).toBe(250000)
    expect(result.order.changeDueMinor).toBe(0)
    expect(result.tenders).toHaveLength(1)
    expect(result.tenders[0].method).toBe('cash')
    expect(result.invoiceId).toBeDefined()
  })

  it('creates order items and invoice lines', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await postSaleAtomic(baseInput())
    const written = capturedWrittenData!
    const orderItems = written.orderItems.filter((oi: { orderId: string }) => oi.orderId === result.order.id)
    expect(orderItems).toHaveLength(1)
    expect(orderItems[0].quantity).toBe(1)
    expect(orderItems[0].lineTotalMinor).toBe(250000)
    const invoiceLines = written.invoiceLines.filter((il: { invoiceId: string }) => il.invoiceId === result.invoiceId)
    expect(invoiceLines).toHaveLength(1)
  })

  it('dispatches stock movement', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await postSaleAtomic(baseInput())
    const written = capturedWrittenData!
    const movements = written.stockMovements.filter((m: { sourceKey: string }) => m.sourceKey?.startsWith('order:'))
    expect(movements).toHaveLength(1)
    expect(movements[0].kind).toBe('dispatch')
    expect(movements[0].quantity).toBe(1)
    expect(movements[0].variantId).toBe('variant-shirt-m')
  })

  it('reduces available stock after sale', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await postSaleAtomic(baseInput())
    const written = capturedWrittenData!
    const balance = stockBalances(written).find((b) => b.variantId === 'variant-shirt-m')
    expect(balance?.onHand).toBe(9)
  })

  it('rejects insufficient stock', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(postSaleAtomic(baseInput({ items: [{ productId: 'product-shirt', variantId: 'variant-shirt-m', quantity: 100, discountMinor: 0 }] }))).rejects.toThrow('insufficient available stock')
  })

  it('requires variant selection for multi-variant product', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(postSaleAtomic(baseInput({ items: [{ productId: 'product-shirt', quantity: 1, discountMinor: 0 }] }))).rejects.toThrow('Choose a specific variant')
  })

  it('rejects empty items', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(postSaleAtomic(baseInput({ items: [] }))).rejects.toThrow('Add at least one product')
  })

  it('supports split tender cash + card', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await postSaleAtomic(baseInput({
      items: [{ productId: 'product-shirt', variantId: 'variant-shirt-m', quantity: 1, discountMinor: 0 }],
      tenders: [
        { method: 'cash' as TenderMethod, amountMinor: 150000 },
        { method: 'card' as TenderMethod, amountMinor: 100000 },
      ],
    }))
    expect(result.tenders).toHaveLength(2)
    expect(result.order.tenderTotalMinor).toBe(250000)
    expect(result.order.changeDueMinor).toBe(0)
  })

  it('supports credit tender creating ledger entry', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await postSaleAtomic(baseInput({
      paymentMethod: 'credit' as OrderPaymentMethod,
      tenders: [{ method: 'credit' as TenderMethod, amountMinor: 250000 }],
    }))
    const written = capturedWrittenData!
    const adjustments = written.ledgerAdjustments.filter((la: { partyType: string }) => la.partyType === 'customer')
    expect(adjustments).toHaveLength(1)
    expect(adjustments[0].amountMinor).toBe(250000)
    expect(result.order.paymentMethod).toBe('credit')
  })

  it('rejects mismatched tender total', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(postSaleAtomic(baseInput({
      tenders: [{ method: 'cash' as TenderMethod, amountMinor: 200000 }],
    }))).rejects.toThrow('Tenders total')
  })

  it('works for product without variants', async () => {
    const data = baseData()
    data.productVariants = []
    data.stockBalances = []
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await postSaleAtomic(baseInput({
      items: [{ productId: 'product-no-variant', quantity: 2, discountMinor: 0 }],
      tenders: [{ method: 'cash' as TenderMethod, amountMinor: 200000 }],
    }))
    const written = capturedWrittenData!
    const orderItems = written.orderItems.filter((oi: { orderId: string }) => oi.orderId === result.order.id)
    expect(orderItems).toHaveLength(1)
    expect(orderItems[0].quantity).toBe(2)
    expect(orderItems[0].lineTotalMinor).toBe(200000)
  })

  it('prevents duplicate posting when the same checkout is retried', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)
    const input = baseInput({ idempotencyKey: 'checkout-retry-1' })

    const first = await postSaleAtomic(input)
    const retried = await postSaleAtomic(input)

    expect(retried.order.id).toBe(first.order.id)
    expect(data.orders).toHaveLength(1)
    expect(data.orderItems).toHaveLength(1)
    expect(data.orderTenders).toHaveLength(1)
    expect(data.stockMovements).toHaveLength(1)
    expect(data.invoices).toHaveLength(1)
  })

  it('records channel and staff attribution and keeps non-POS orders pending fulfilment', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await postSaleAtomic(baseInput({
      channel: 'whatsapp',
      staffId: 'staff-whatsapp',
      paymentMethod: 'cod',
      notes: 'Deliver tomorrow',
      tenders: [{ method: 'cash' as TenderMethod, amountMinor: 250000 }],
    }))

    expect(result.order.channel).toBe('whatsapp')
    expect(result.order.staffId).toBe('staff-whatsapp')
    expect(result.order.fulfilmentStatus).toBe('pending')
    expect(result.order.notes).toBe('Deliver tomorrow')
  })

  it('tracks cash drawer expected balance from cash tenders', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)
    const session = await openCashDrawerSession('staff-1', 50000)
    await postSaleAtomic(baseInput({ cashDrawerSessionId: session.id }))

    const closed = await closeCashDrawerSession(session.id, 300000)
    expect(closed.expectedCashMinor).toBe(300000)
    expect(closed.varianceMinor).toBe(0)
  })
})

describe('recordSaleReturn', () => {
  const setupOriginalSale = async (): Promise<{ orderId: string; itemId: string; variantId: string; data: SharedBusinessData }> => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await postSaleAtomic({
      channel: 'pos',
      staffId: 'staff-1',
      paymentMethod: 'cash',
      items: [{ productId: 'product-shirt', variantId: 'variant-shirt-m', quantity: 1, discountMinor: 0 }],
      discountMinor: 0,
      shippingMinor: 0,
      tenders: [{ method: 'cash', amountMinor: 250000 }],
    })

    const written = capturedWrittenData!
    const orderItem = written.orderItems.find((oi: { orderId: string }) => oi.orderId === result.order.id)
    return { orderId: result.order.id, itemId: orderItem!.id, variantId: orderItem!.variantId!, data }
  }

  it('records a sellable return and restores stock', async () => {
    const { orderId, itemId, variantId, data } = await setupOriginalSale()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await recordSaleReturn({
      originalOrderId: orderId,
      originalOrderItemId: itemId,
      variantId,
      locationId: 'loc-1',
      quantity: 1,
      inspectionResult: 'sellable',
      reason: 'Customer changed mind',
      refundAmountMinor: 250000,
      staffId: 'staff-1',
    })

    expect(result.id).toMatch(/^sale-return-/)
    expect(result.originalOrderId).toBe(orderId)
    expect(result.inspectionResult).toBe('sellable')
    expect(result.refundAmountMinor).toBe(250000)

    const written = capturedWrittenData!
    const movements = written.stockMovements.filter((m: { kind: string }) => m.kind === 'sellable_return')
    expect(movements).toHaveLength(1)
    expect(movements[0].variantId).toBe(variantId)
    expect(movements[0].quantity).toBe(1)

    const balance = stockBalances(written).find((b) => b.variantId === variantId)
    expect(balance?.onHand).toBe(10)
  })

  it('records a damaged return and quarantines stock', async () => {
    const { orderId, itemId, variantId, data } = await setupOriginalSale()
    mockGetAllBusinessData.mockResolvedValue(data)

    const result = await recordSaleReturn({
      originalOrderId: orderId,
      originalOrderItemId: itemId,
      variantId,
      locationId: 'loc-1',
      quantity: 1,
      inspectionResult: 'damaged',
      reason: 'Defective product',
      refundAmountMinor: 250000,
      staffId: 'staff-1',
    })

    expect(result.inspectionResult).toBe('damaged')

    const written = capturedWrittenData!
    const movements = written.stockMovements.filter((m: { kind: string }) => m.kind === 'damaged_return')
    expect(movements).toHaveLength(1)

    const balance = stockBalances(written).find((b) => b.variantId === variantId)
    expect(balance?.damagedQuarantined).toBe(1)
    expect(balance?.onHand).toBe(9)
  })

  it('rejects return of non-existent order', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(recordSaleReturn({
      originalOrderId: 'missing',
      originalOrderItemId: 'missing',
      variantId: 'variant-shirt-m',
      locationId: 'loc-1',
      quantity: 1,
      inspectionResult: 'sellable',
      reason: 'test',
      refundAmountMinor: 0,
      staffId: 'staff-1',
    })).rejects.toThrow('Original order not found')
  })

  it('rejects zero or negative quantity', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    await expect(recordSaleReturn({
      originalOrderId: 'O-1',
      originalOrderItemId: 'oi-1',
      variantId: 'variant-shirt-m',
      locationId: 'loc-1',
      quantity: 0,
      inspectionResult: 'sellable',
      reason: 'test',
      refundAmountMinor: 0,
      staffId: 'staff-1',
    })).rejects.toThrow('greater than zero')
  })

  it('does not duplicate stock or refund effects on retry', async () => {
    const { orderId, itemId, variantId, data } = await setupOriginalSale()
    mockGetAllBusinessData.mockResolvedValue(data)
    const input = {
      originalOrderId: orderId,
      originalOrderItemId: itemId,
      variantId,
      locationId: 'loc-1',
      quantity: 1,
      inspectionResult: 'sellable' as const,
      reason: 'Return retry',
      refundAmountMinor: 250000,
      staffId: 'staff-1',
      refundMethod: 'cash' as const,
      idempotencyKey: 'return-retry-1',
    }

    const first = await recordSaleReturn(input)
    const retry = await recordSaleReturn(input)

    expect(retry.id).toBe(first.id)
    expect(data.saleReturns).toHaveLength(1)
    expect(data.stockMovements.filter((m: { kind: string }) => m.kind === 'sellable_return')).toHaveLength(1)
    expect(data.paymentRecords.filter((p: { reversalOf?: string }) => p.reversalOf === orderId)).toHaveLength(1)
  })
})

describe('unified order fulfilment lifecycle', () => {
  it('supports pick, pack, dispatch, delivery, failure and channel attribution', async () => {
    const data = baseData()
    data.customers.push({ id: 'customer-1', displayName: 'Noor', countryCode: 'PK', provenance: 'manual', createdAt: '', updatedAt: '' })
    mockGetAllBusinessData.mockResolvedValue(data)

    const order = await createOrder({
      customerId: 'customer-1',
      channel: 'whatsapp',
      staffId: 'staff-1',
      paymentMethod: 'cod',
      items: [{ productId: 'product-shirt', variantId: 'variant-shirt-m', quantity: 1, discountMinor: 0 }],
      discountMinor: 0,
      shippingMinor: 0,
      status: 'confirmed',
      notes: 'Customer requested delivery.',
    })
    await changeOrderFulfilmentStatus(order.id, 'picking')
    await changeOrderFulfilmentStatus(order.id, 'packed')
    await changeOrderFulfilmentStatus(order.id, 'dispatched')
    await updateOrderFulfilment(order.id, 'delivered', 'staff-2')
    const delivered = data.orders.find((item) => item.id === order.id)!
    expect(delivered.fulfilmentStatus).toBe('delivered')
    expect(delivered.staffId).toBe('staff-2')
    expect(delivered.deliveryDate).toBeDefined()
    expect(data.stockMovements.filter((movement) => movement.sourceKey === `order:${order.id}:item:${data.orderItems[0].id}:dispatch`)).toHaveLength(1)

    const failed = await updateOrderFulfilment(order.id, 'failed', 'staff-3')
    expect(failed.fulfilmentStatus).toBe('failed')
    expect(failed.returnStatus).toBe('returned')
  })

  it('releases reservation when a confirmed order is cancelled', async () => {
    const data = baseData()
    data.customers.push({ id: 'customer-1', displayName: 'Noor', countryCode: 'PK', provenance: 'manual', createdAt: '', updatedAt: '' })
    mockGetAllBusinessData.mockResolvedValue(data)
    const order = await createOrder({
      customerId: 'customer-1', channel: 'website', items: [{ productId: 'product-shirt', variantId: 'variant-shirt-m', quantity: 2, discountMinor: 0 }],
      discountMinor: 0, shippingMinor: 0, status: 'confirmed',
    })
    await changeOrderStatus(order.id, 'cancelled')
    expect(stockBalances(data).find((balance) => balance.variantId === 'variant-shirt-m')?.reserved).toBe(0)
    expect(data.stockMovements.filter((movement) => movement.kind === 'release')).toHaveLength(1)
  })
})

describe('searchProducts', () => {
  it('searches by product name', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const results = await searchProducts('black shirt', 'loc-1')
    expect(results.some((r) => r.name === 'Black Shirt')).toBe(true)
  })

  it('searches by SKU', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const results = await searchProducts('SH-BLK', 'loc-1')
    expect(results.some((r) => r.sku === 'SH-BLK-M')).toBe(true)
  })

  it('searches by barcode', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const results = await searchProducts('BC-SH-BLK-M', 'loc-1')
    expect(results.some((r) => r.barcode === 'BC-SH-BLK-M')).toBe(true)
  })

  it('returns availability for variants', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const results = await searchProducts('Black Shirt', 'loc-1')
    const shirtM = results.find((r) => r.variantId === 'variant-shirt-m')
    expect(shirtM?.availableOnHand).toBe(10)
    expect(shirtM?.sellingPriceMinor).toBe(250000)
  })

  it('returns empty for no matches', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const results = await searchProducts('nonexistent', 'loc-1')
    expect(results).toHaveLength(0)
  })

  it('uses default location when not specified', async () => {
    const data = baseData()
    mockGetAllBusinessData.mockResolvedValue(data)

    const results = await searchProducts('Black Shirt')
    expect(results.length).toBeGreaterThan(0)
  })
})

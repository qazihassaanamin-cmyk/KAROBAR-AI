import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createJReferenceData } from '../data/jReferenceData'
import { calculateShopAnalytics } from '../domain/shopAnalytics'
import { buildShopOverview } from '../domain/shopOverview'
import { checkBusinessRecords } from '../domain/recordChecks'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { createEmptyBusiness, saveCustomer } from '../services/salesRepository'
import type { Order } from '../types/data'

describe('release hardening', () => {
  it('handles saved legacy channels without changing the original records', async () => {
    const data = createJReferenceData()
    for (const order of data.orders) delete (order as Partial<Order>).channel
    data.orders[0].paymentMethod = 'cash'
    await replaceAllBusinessData(data)
    const saved = await getAllBusinessData()
    const opts = { preset: 'all' as const }
    const analytics = calculateShopAnalytics(saved, opts)
    const overview = buildShopOverview(saved, opts)
    expect(analytics.totals.netSalesMinor).toBe(overview.kpis.netSalesMinor)
    expect(analytics.availableFilters.channels.map(c => c.value)).toContain('unassigned')
    expect(analytics.salesBreakdowns.byChannel.reduce((total, row) => total + row.netSalesMinor, 0)).toBe(analytics.totals.netSalesMinor)
    expect(saved.orders.every(order => order.channel === undefined)).toBe(true)
    expect(calculateShopAnalytics(saved, { ...opts, channel: 'unassigned' }).totals.netSalesMinor).toBe(buildShopOverview(saved, { ...opts, channel: 'unassigned' }).kpis.netSalesMinor)
  })
  it('finds missing links and overallocated payments without writing to the records', () => {
    const data = createJReferenceData()
    data.orderItems[0].orderId = 'missing-sale'
    const tx = data.bankTransactions[0]
    data.bankAllocations.push({ id: 'over', bankTransactionId: tx.id, allocatedMinor: Math.abs(tx.amountMinor) + 1, currency: 'PKR', allocationType: 'manual' })
    const before = JSON.stringify(data)
    const checks = checkBusinessRecords(data)
    expect(checks.some(c => c.area === 'Sales' && c.level === 'Fix')).toBe(true)
    expect(checks.some(c => c.area === 'Bank' && c.record === tx.id && c.level === 'Fix')).toBe(true)
    expect(JSON.stringify(data)).toBe(before)
  })
  it('only replaces demo explicitly; creates a completely clean business', async () => {
    await replaceAllBusinessData(createJReferenceData())
    await expect(createEmptyBusiness('New')).rejects.toThrow()
    await createEmptyBusiness('New', 'Retail', true)
    const data = await getAllBusinessData()
    expect(data.businessProfiles[0].name).toBe('New')
    expect(data.orders).toHaveLength(0)
    expect(data.products).toHaveLength(0)
    expect(data.bankTransactions).toHaveLength(0)
    await expect(createEmptyBusiness('Another', 'Retail', true)).rejects.toThrow()
    await Promise.all([saveCustomer({displayName: 'A'}), saveCustomer({displayName: 'B'})])
    expect((await getAllBusinessData()).customers.map(c => c.displayName).sort()).toEqual(['A','B'])
  })
})

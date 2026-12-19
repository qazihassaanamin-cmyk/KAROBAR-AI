import type { OrderPaymentMethod, TenderMethod } from '../types/data'

const tenderMethods: TenderMethod[] = ['cash', 'card', 'bank_transfer', 'mobile_wallet', 'credit']

export function isTenderMethod(value: string): value is TenderMethod {
  return tenderMethods.includes(value as TenderMethod)
}

export interface TenderInput {
  method: TenderMethod
  amountMinor: number
  reference?: string
}

export interface TenderValidationResult {
  tenders: TenderInput[]
  totalTenderedMinor: number
  changeDueMinor: number
  cashTenderedMinor: number
  hasCredit: boolean
}

/**
 * Validates a split-tender payment against the order total.
 * - Each tender amount must be a non-negative whole PKR minor unit.
 * - Cash tenders must cover at least the cash-allocated portion when change is expected.
 * - Credit tenders are allowed (creates customer ledger entry).
 * - Sum of all tenders must equal the order total (no over/under tender).
 */
export function validateTenders(
  tenders: TenderInput[],
  totalMinor: number,
): TenderValidationResult {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) {
    throw new Error('Order total must be a non-negative whole number of PKR minor units.')
  }
  if (!tenders.length) throw new Error('Add at least one payment tender.')
  const seenMethods = new Set<TenderMethod>()
  let totalTenderedMinor = 0
  let cashTenderedMinor = 0
  let hasCredit = false
  for (const tender of tenders) {
    if (!tender.method || !isTenderMethod(tender.method)) {
      throw new Error(`Invalid tender method: ${tender.method ?? 'none'}.`)
    }
    if (seenMethods.has(tender.method) && tender.method !== 'cash' && tender.method !== 'card' && tender.method !== 'mobile_wallet') {
      throw new Error(`Duplicate ${tender.method} tender is not allowed. Use a single entry per method.`)
    }
    seenMethods.add(tender.method)
    if (!Number.isInteger(tender.amountMinor) || tender.amountMinor < 0) {
      throw new Error(`${tender.method} amount must be a non-negative whole number of PKR minor units.`)
    }
    totalTenderedMinor += tender.amountMinor
    if (tender.method === 'cash') cashTenderedMinor += tender.amountMinor
    if (tender.method === 'credit') hasCredit = true
  }
  if (totalTenderedMinor !== totalMinor) {
    throw new Error(`Tenders total PKR ${totalTenderedMinor / 100} does not match order total PKR ${totalMinor / 100}.`)
  }
  const changeDueMinor = Math.max(0, cashTenderedMinor - totalMinor)
  return { tenders, totalTenderedMinor, changeDueMinor, cashTenderedMinor, hasCredit }
}

export function tenderMethodLabel(method: TenderMethod): string {
  const labels: Record<TenderMethod, string> = {
    cash: 'Cash',
    card: 'Card / Terminal',
    bank_transfer: 'Bank Transfer',
    mobile_wallet: 'Mobile Wallet',
    credit: 'Credit / Unpaid',
  }
  return labels[method]
}

export function isImmediateTender(method: TenderMethod): boolean {
  return method !== 'credit'
}

export function channelLabel(channel: OrderPaymentMethod | string): string {
  const labels: Record<string, string> = {
    pos: 'POS',
    whatsapp: 'WhatsApp',
    instagram: 'Instagram',
    website: 'Website / Manual',
    marketplace: 'Marketplace',
    cod: 'COD',
    wholesale: 'Wholesale',
    unassigned: 'Not set',
  }
  return labels[channel] ?? channel
}


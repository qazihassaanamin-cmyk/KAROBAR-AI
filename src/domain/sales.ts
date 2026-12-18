export type StockKind = 'reservation' | 'dispatch' | 'release' | 'sellable_return' | 'damaged_return' | 'adjustment' | 'purchase_receipt' | 'purchase_receipt_damaged' | 'purchase_return'

export function rupeesToMinor(amount: number): number {
  return Math.round(amount * 100)
}

export function centsToDisplayMinor(amountMinor: number): number {
  return amountMinor / 100
}

export function calculateLineTotal(unitPriceMinor: number, quantity: number, discountMinor = 0): number {
  return Math.max(0, unitPriceMinor * quantity - discountMinor)
}

export function calculateOrderSubtotal(items: Array<{ unitPriceMinor: number; quantity: number; discountMinor?: number }>): number {
  return items.reduce((total, item) => total + calculateLineTotal(item.unitPriceMinor, item.quantity, item.discountMinor ?? 0), 0)
}

export function calculateInvoiceStatus(totalMinor: number, paidMinor: number, currentStatus?: string): 'draft' | 'issued' | 'unpaid' | 'partly_paid' | 'paid' | 'overdue' | 'cancelled' {
  if (currentStatus === 'cancelled') return 'cancelled'
  if (currentStatus === 'draft') return paidMinor > 0 ? 'partly_paid' : 'draft'
  if (paidMinor <= 0) return 'unpaid'
  if (paidMinor < totalMinor) return 'partly_paid'
  return 'paid'
}

export function canDeleteProduct(productId: string, data: {
  orderItems: Array<{ productId: string }>
  invoiceLines: Array<{ productId?: string }>
  stockMovements: Array<{ productId: string }>
  purchaseOrderLines?: Array<{ productId: string }>
  goodsReceiptLines?: Array<{ productId: string }>
  purchaseReturns?: Array<{ productId: string }>
}): boolean {
  return !data.orderItems.some((item) => item.productId === productId)
    && !data.invoiceLines.some((line) => line.productId === productId)
    && !data.stockMovements.some((movement) => movement.productId === productId)
    && !(data.purchaseOrderLines ?? []).some((line) => line.productId === productId)
    && !(data.goodsReceiptLines ?? []).some((line) => line.productId === productId)
    && !(data.purchaseReturns ?? []).some((purchaseReturn) => purchaseReturn.productId === productId)
}

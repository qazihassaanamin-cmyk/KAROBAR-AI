import type { Order } from '../types/data'

/** Old imports may not have a sales channel. Payment alone does not identify a shop or website. */
export function orderChannel(order?: Pick<Order, 'channel' | 'paymentMethod'>): string {
  const channel = typeof order?.channel === 'string' ? order.channel.trim().toLowerCase() : ''
  return channel || (order?.paymentMethod === 'cod' ? 'cod' : 'unassigned')
}

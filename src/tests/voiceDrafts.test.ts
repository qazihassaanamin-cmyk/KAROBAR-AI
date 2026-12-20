import 'fake-indexeddb/auto'
import {beforeEach,describe,it,expect} from 'vitest'
import {createKiryanaDemo} from '../data/kiryanaDemo'
import {getAllBusinessData,replaceAllBusinessData} from '../services/database'
import {saveVoiceInvoice} from '../services/voiceDrafts'
beforeEach(async()=>{await replaceAllBusinessData(createKiryanaDemo())})
describe('voice invoice safety',()=>{
 it('writes a linked unpaid draft invoice atomically with unchanged stock, payments and journals',async()=>{
  const before=await getAllBusinessData(),v=before.productVariants![0]
  const invoice=await saveVoiceInvoice(before.customers[0].id,[{variantId:v.id,quantity:2,unitPriceMinor:v.sellingPriceMinor}],true,before.businessProfiles[0].id)
  const after=await getAllBusinessData()
  expect(invoice.status).toBe('draft')
  expect(invoice.totalMinor).toBe(v.sellingPriceMinor*2)
  expect(after.orders.find(o=>o.id===invoice.orderId)?.status).toBe('draft')
  expect(after.invoiceLines.filter(l=>l.invoiceId===invoice.id)).toHaveLength(1)
  expect(after.stockBalances).toEqual(before.stockBalances)
  expect(after.paymentRecords).toEqual(before.paymentRecords)
  expect(after.accountingEntries).toEqual(before.accountingEntries)
 })
 it('requires confirmation, saved customer, business identity, current price and whole quantities',async()=>{
  const before=await getAllBusinessData(),v=before.productVariants![0],customer=before.customers[0].id,business=before.businessProfiles[0].id
  const line={variantId:v.id,quantity:2,unitPriceMinor:v.sellingPriceMinor}
  await expect(saveVoiceInvoice(customer,[line],false,business)).rejects.toThrow()
  await expect(saveVoiceInvoice(customer,[line],true,'other')).rejects.toThrow()
  await expect(saveVoiceInvoice('missing',[line],true,business)).rejects.toThrow()
  await expect(saveVoiceInvoice(customer,[{...line,unitPriceMinor:1}],true,business)).rejects.toThrow()
  await expect(saveVoiceInvoice(customer,[{...line,quantity:1.5}],true,business)).rejects.toThrow()
  expect((await getAllBusinessData()).orders).toEqual(before.orders)
 })
})

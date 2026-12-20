const { chromium } = require('playwright')
const XLSX = require('xlsx')
const fs = require('node:fs/promises')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  const base = process.env.UI_BASE_URL || 'http://127.0.0.1:4173'
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(base)
  await page.getByRole('button', { name: /Learn with a demo/ }).click(); await page.getByRole('button',{name:/Clothing shop/}).click()
  await page.getByRole('region', { name: 'Shop tutorial' }).waitFor()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('link', { name: 'Open page' }).click()
  await page.waitForURL('**/catalogue')
  await page.getByRole('button', { name: 'Close tutorial' }).click()
  // Reproduce an older persisted workspace without order channels.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('karobar-iq')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('orders', 'readwrite')
      const store = tx.objectStore('orders')
      const read = store.getAll()
      read.onsuccess = () => read.result.forEach((order, i) => { delete order.channel; if (!i) order.paymentMethod = 'cash'; store.put(order) })
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => { db.close(); reject(tx.error) }
    }
  }))
  await page.goto(base + '/analytics')
  await page.getByRole('heading', {name:'Analytics & Segmentation'}).waitFor()
  await page.getByLabel('Period', {exact:true}).selectOption('all')
  await page.locator('.sales-donut').waitFor()
  assert.equal(await page.getByText('Analytics unavailable').count(), 0)
  await page.goto(base)
  await page.locator('.sales-donut').waitFor()
  await page.goto(base + '/settlements')
  await page.getByRole('button', {name: 'Bank transactions', exact:true}).click()
  const csv = Buffer.from('bank_reference,posted_date,amount,currency,direction,settlement_reference\nTEST-BANK-RELEASE,2026-12-18,1000,PKR,credit,RELEASE-REF\n')
  await page.locator('input[type=file]').setInputFiles({name:'bank.csv',mimeType:'text/csv',buffer:csv})
  await page.getByRole('button', {name:'Confirm import'}).click()
  await page.locator('button:disabled').filter({hasText:'Confirm import'}).waitFor()
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['bank_reference','posted_date','amount','currency','direction','settlement_reference'],['TEST-BANK-XLSX','2026-12-19',500,'PKR','credit','XLSX-REF']]), 'Bank')
  await page.locator('input[type=file]').setInputFiles({name:'bank.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(workbook,{type:'buffer',bookType:'xlsx'})})
  await page.getByRole('button', {name:'Confirm import'}).click()
  await page.locator('button:disabled').filter({hasText:'Confirm import'}).waitFor()
  await page.goto(base + '/reconciliation')
  await page.getByRole('heading', { name:'Check your records' }).waitFor()
  await page.getByText('TEST-BANK-RELEASE', {exact:false}).count() // IDs may be generated; verify persisted bank record below.
  const found = await page.evaluate(() => new Promise(resolve => {
    const req = indexedDB.open('karobar-iq'); req.onsuccess = () => { const db = req.result; const r = db.transaction('bankTransactions').objectStore('bankTransactions').getAll(); r.onsuccess = () => { resolve(['TEST-BANK-RELEASE','TEST-BANK-XLSX'].every(ref => r.result.some(t => t.bankReference === ref))); db.close() } }
  }))
  assert(found, 'CSV or XLSX bank record did not persist')
  for (const format of ['CSV','Excel']) {
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', {name:format,exact:true}).click()
    const file = await downloadPromise
    const bytes = await fs.readFile(await file.path())
    assert(bytes.length > 20)
    if (format === 'Excel') { const wb = XLSX.read(bytes, {type:'buffer'}); assert(wb.SheetNames.length); }
    else assert(bytes.toString().startsWith('Status,Area,Record,Problem'))
  }
  const pdf = await page.pdf({format:'A4'})
  assert(pdf.subarray(0,4).toString() === '%PDF')
  await page.goto(base + '/marketing')
  await page.getByRole('heading',{name:'Customer outreach'}).waitFor()
  await page.getByRole('button',{name:'Write message'}).first().click()
  assert((await page.locator('textarea').inputValue()).startsWith('Hello'))
  await page.getByRole('textbox',{name:'Find buyer'}).fill('nonexistent-buyer')
  await page.getByText('No buyers found.').waitFor()
  await page.goto(base)
  await page.getByRole('button',{name:'Start my business'}).click()
  await page.getByLabel('Business name',{exact:true}).fill('My New Shop')
  page.once('dialog', d => d.accept())
  await page.getByRole('button',{name:'Create business'}).click()
  await page.getByRole('heading',{name:'My New Shop',exact:true}).waitFor()
  assert.equal(errors.length, 0, errors.join('\n'))
  console.log('Onboarding, tutorial, legacy IndexedDB analytics, donut, CSV/XLSX bank import, CSV/XLSX downloads, PDF rendering, customer outreach, demo-to-empty setup passed.')
  await browser.close()
})().catch(e => { console.error(e); process.exit(1) })

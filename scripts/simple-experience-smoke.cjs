// A focused browser check for the plain-language experience. Uses fictional demo data.
const { chromium } = require('playwright')
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  const base = process.env.UI_BASE_URL || 'http://127.0.0.1:4173'
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []; page.on('pageerror', e => errors.push(e.message))
    let lastRequest, failFirst = true
    await page.route('**/api/copilot', async route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } })
      lastRequest = route.request().postDataJSON()
      if (failFirst) { failFirst = false; return route.fulfill({ status: 503, json: { error: 'AI is busy. Try again.' } }) }
      return route.fulfill({ json: { reply: 'Check your stock and upcoming bills first.' } })
    })
    await page.goto(base)
    await page.getByRole('button', { name: /Learn with a demo shop/ }).click()
    await page.getByRole('button', { name: /Clothing shop/ }).click()
    await page.getByRole('button', { name: 'Close tutorial' }).click()
    await page.getByRole('heading', { name: 'Demo clothing shop', exact: true }).waitFor()
    await page.getByRole('textbox', { name: 'Find a tool' }).fill('settlement detective')
    await page.getByRole('link', { name: 'Courier & bank payments', exact: true }).waitFor()
    await page.getByRole('textbox', { name: 'Find a tool' }).fill('not-a-tool')
    await page.getByText('No tools found. Try sales, stock or payments.').waitFor()
    await page.getByRole('textbox', { name: 'Find a tool' }).clear()
    await page.getByRole('link', { name: 'Sales insights', exact: true }).click()
    await page.getByRole('tab', { name: 'Customer groups' }).click()
    const methods = page.locator('details.calculation-details').first()
    assert.equal(await methods.evaluate(el => el.open), false)
    await methods.locator('summary').click()
    assert.equal(await methods.evaluate(el => el.open), true)
    await methods.locator('summary').click()
    await page.getByRole('button', { name: 'Ask KAROBAR' }).first().click()
    const input = page.getByRole('textbox', { name: 'Ask KAROBAR a question' })
    const question = 'What are my three most urgent actions today?'
    await input.fill(question)
    await page.getByRole('button', { name: 'Send question' }).click()
    await page.getByText('AI is busy. Try again.').waitFor()
    assert.equal(await input.inputValue(), question)
    await page.getByRole('button', { name: 'Send question' }).click()
    await page.getByText('Check your stock and upcoming bills first.').waitFor()
    assert(lastRequest.facts.length > 0 && lastRequest.facts.length <= 40)
    assert(lastRequest.sources.some(s => s.path === '/cash-flow'))
    assert(lastRequest.sources.some(s => s.path === '/settlements'))
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), true)
    if (process.env.AUDIT_SCREENSHOTS) {
      await page.screenshot({ path: process.env.AUDIT_SCREENSHOTS + '/assistant-mobile.png' })
      await page.getByRole('button', { name: 'Close assistant' }).click()
      await page.screenshot({ path: process.env.AUDIT_SCREENSHOTS + '/analytics-mobile.png' })
    }
    assert.deepEqual(errors, [])
    console.log('Plain menu labels, legacy search terms, empty search feedback, collapsed calculation details, AI retry, cross-tool facts, and mobile overflow passed (mocked AI).')
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })

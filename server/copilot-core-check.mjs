import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { createCopilotHandler } from './copilot-core.mjs'

async function startTestServer(handler, t) {
  const server = createServer((request, response) => { void handler(request, response) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())))
  const address = server.address()
  return `http://127.0.0.1:${address.port}`
}

const baseConfig = { apiKey: 'test-only-key', model: 'test-model', allowedOrigins: ['http://localhost:5173'] }
const origin = 'http://localhost:5173'
const modelsOk = async () => new Response(JSON.stringify({ data: [{ id: 'test-model' }, { id: 'other-model' }] }), { status: 200, headers: { 'content-type': 'application/json' } })

test('Copilot health reports configuration and provider reachability without disclosing credentials', async (t) => {
  let healthUrl
  const handler = createCopilotHandler(baseConfig, async (url) => { healthUrl = url; return modelsOk() })
  const response = await fetch(await startTestServer(handler, t), { method: 'GET' })
  const body = await response.text()
  const parsed = JSON.parse(body)

  assert.equal(response.status, 200)
  assert.equal(parsed.available, true)
  assert.equal(parsed.provider, 'groq')
  assert.equal(parsed.routeDeployed, true)
  assert.equal(parsed.keyConfigured, true)
  assert.equal(parsed.modelConfigured, true)
  assert.equal(parsed.model, 'test-model')
  assert.equal(parsed.providerReachable, true)
  assert.equal(parsed.modelAvailable, true)
  assert.equal(healthUrl, 'https://api.groq.com/openai/v1/models')
  assert.equal(body.includes('test-only-key'), false)
})

test('Copilot health reports missing key or model clearly and a failed provider check', async (t) => {
  const missingKey = createCopilotHandler({ apiKey: '', model: 'test-model', allowedOrigins: [origin] })
  const keyBody = await (await fetch(await startTestServer(missingKey, t), { method: 'GET' })).json()
  assert.equal(keyBody.available, false)
  assert.equal(keyBody.keyConfigured, false)
  assert.equal(keyBody.modelConfigured, true)
  assert.equal(keyBody.providerReachable, null)

  const missingModel = createCopilotHandler({ apiKey: 'test-only-key', model: '', allowedOrigins: [origin] }, modelsOk)
  const modelBody = await (await fetch(await startTestServer(missingModel, t), { method: 'GET' })).json()
  assert.equal(modelBody.available, false)
  assert.equal(modelBody.modelConfigured, false)
  assert.equal(modelBody.model, null)

  const providerDown = createCopilotHandler(baseConfig, async () => { throw new Error('offline') })
  const downBody = await (await fetch(await startTestServer(providerDown, t), { method: 'GET' })).json()
  assert.equal(downBody.available, true)
  assert.equal(downBody.providerReachable, false)
})

test('Copilot rejects cross-origin requests before calling the provider', async (t) => {
  let providerCalled = false
  const handler = createCopilotHandler(baseConfig, async () => {
    providerCalled = true
    return new Response('{}')
  })
  const response = await fetch(await startTestServer(handler, t), {
    method: 'POST',
    headers: { origin: 'https://unapproved.example', 'content-type': 'application/json' },
    body: JSON.stringify({ topic: 'settlement', summary: {} }),
  })

  assert.equal(response.status, 403)
  assert.equal(providerCalled, false)
})

test('Copilot allows a same-origin request without a configured allow-list', async (t) => {
  let providerPayload
  const handler = createCopilotHandler({ apiKey: 'test-only-key', model: 'test-model', allowedOrigins: [] }, async (_url, options) => {
    providerPayload = JSON.parse(options.body)
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Same-origin answer.' } }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  })
  const baseUrl = await startTestServer(handler, t)
  const response = await fetch(baseUrl, {
    method: 'POST',
    headers: { origin: baseUrl, 'content-type': 'application/json' },
    body: JSON.stringify({
      topic: 'settlement',
      summary: { expectedMinor: 100, courierReportedMinor: 100, bankReceivedMinor: 100, unexpectedCourierDeductionMinor: 0, bankOutstandingMinor: 0, openIssueCount: 0 },
    }),
  })
  assert.equal(response.status, 200)
  assert.equal(providerPayload.model, 'test-model')
})

test('Copilot sends only normalized aggregate fields to Groq and returns an explanation with a request id', async (t) => {
  let providerUrl
  let providerPayload
  const handler = createCopilotHandler(baseConfig, async (url, options) => {
    providerUrl = url
    providerPayload = { headers: options.headers, body: JSON.parse(options.body) }
    return new Response(JSON.stringify({
      choices: [{ message: { content: 'Recorded bank allocations are below expected settlements.' } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  })
  const response = await fetch(await startTestServer(handler, t), {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({
      topic: 'settlement',
      summary: {
        expectedMinor: 1475000,
        courierReportedMinor: 1425000,
        bankReceivedMinor: 1400000,
        unexpectedCourierDeductionMinor: 50000,
        bankOutstandingMinor: 25000,
        openIssueCount: 2,
        customerEmail: 'private@example.test',
      },
    }),
  })
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(providerUrl, 'https://api.groq.com/openai/v1/chat/completions')
  assert.equal(providerPayload.headers.authorization, 'Bearer test-only-key')
  assert.equal(providerPayload.body.model, 'test-model')
  assert.equal(providerPayload.body.messages[1].content.includes('private@example.test'), false)
  assert.equal(providerPayload.body.messages[1].content.includes('customerEmail'), false)
  assert.equal(body.explanation, 'Recorded bank allocations are below expected settlements.')
  assert.equal(typeof body.requestId, 'string')
})

test('Copilot grounded-ask sends the question and supplied facts and cannot mutate records', async (t) => {
  let providerPayload
  const handler = createCopilotHandler(baseConfig, async (_url, options) => {
    providerPayload = JSON.parse(options.body)
    return new Response(JSON.stringify({ choices: [{ message: { content: 'PKR 250 remains unpaid for O-103.' } }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  })
  const response = await fetch(await startTestServer(handler, t), {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({
      mode: 'ask',
      question: 'How many courier settlement amounts remain unpaid?',
      topic: 'settlement',
      facts: [
        { label: 'Bank outstanding', value: 'PKR 250.00' },
        { label: 'Open settlement issues', value: '2' },
      ],
      sources: [{ label: 'Settlement Detective', path: '/settlements' }],
    }),
  })
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.explanation, 'PKR 250 remains unpaid for O-103.')
  assert.equal(providerPayload.model, 'test-model')
  const userContent = providerPayload.messages[1].content
  assert.equal(userContent.includes('How many courier settlement amounts remain unpaid?'), true)
  assert.equal(userContent.includes('PKR 250.00'), true)
  assert.equal(userContent.includes('Settlement Detective'), true)
  assert.equal(providerPayload.messages[0].content.includes('read-only'), true)
})

  test('Copilot handles general conversation and preserves bounded follow-up history without claiming web search', async (t) => {
    let providerPayload
    const handler = createCopilotHandler(baseConfig, async (_url, options) => {
      providerPayload = JSON.parse(options.body)
      return new Response(JSON.stringify({ choices: [{ message: { content: 'Compound interest earns interest on both the original amount and accumulated interest.' } }] }), { status: 200 })
    })
    const response = await fetch(await startTestServer(handler, t), {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'chat', context: '/cash-flow', messages: [
        { role: 'user', content: 'Explain compound interest simply.' },
        { role: 'assistant', content: 'It is interest earned on prior interest too.' },
        { role: 'user', content: 'Can you give a short example?' },
      ], facts: [], sources: [] }),
    })
    const body = await response.json()
    const system = providerPayload.messages[0].content
    const conversation = providerPayload.messages[1].content
    assert.equal(response.status, 200)
    assert.equal(body.reply.includes('Compound interest'), true)
    assert.equal(conversation.includes('Explain compound interest simply.'), true)
    assert.equal(conversation.includes('Can you give a short example?'), true)
    assert.equal(system.includes('Do not claim live web access'), true)
    assert.equal(system.includes('cash-flow'), true)
  })

  test('Copilot returns structured draft generation separately and does not execute actions', async (t) => {
    let providerPayload
    const generated = '{"title":"Starter product","sku":"CAP-01","name":"Cotton cap","sellingPriceMinor":120000,"purchaseCostMinor":60000,"reorderLevel":5}'
    const handler = createCopilotHandler(baseConfig, async (_url, options) => {
      providerPayload = JSON.parse(options.body)
      return new Response(JSON.stringify({ choices: [{ message: { content: generated } }] }), { status: 200 })
    })
    const response = await fetch(await startTestServer(handler, t), {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'draft', draftType: 'product_setup', request: 'Set up a cotton cap', facts: [{ label: 'Existing SKUs', value: 'none' }] }),
    })
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.equal(body.draft, generated)
    assert.equal(providerPayload.model, 'test-model')
    assert.equal(providerPayload.messages[0].content.includes('client will validate every field'), true)
    assert.equal(providerPayload.messages[0].content.includes('never claim it was saved'), true)
  })

  test('Copilot supports customer and supplier-bill draft schemas', async (t) => {
    const schemaPrompts = []
    const handler = createCopilotHandler(baseConfig, async (_url, options) => {
      const request = JSON.parse(options.body)
      schemaPrompts.push(request.messages[0].content)
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"title":"Proposal"}' } }] }), { status: 200 })
    })
    const baseUrl = await startTestServer(handler, t)
    for (const draftType of ['customer_setup', 'supplier_bill']) {
      const response = await fetch(baseUrl, {
        method: 'POST', headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'draft', draftType, request: 'Prepare a proposal', facts: [] }),
      })
      assert.equal(response.status, 200)
      assert.equal((await response.json()).draft, '{"title":"Proposal"}')
    }
    assert.equal(schemaPrompts.some((prompt) => prompt.includes('customer_setup')) , true)
    assert.equal(schemaPrompts.some((prompt) => prompt.includes('supplier_bill')) , true)
  })

test('Copilot rejects invalid topics, invalid ask payloads and missing server configuration', async (t) => {
  const invalidHandler = createCopilotHandler(baseConfig)
  const invalidResponse = await fetch(await startTestServer(invalidHandler, t), {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ topic: 'private-data', summary: { notes: 'do not send' } }),
  })
  assert.equal(invalidResponse.status, 400)

  const emptyAsk = await fetch(await startTestServer(invalidHandler, t), {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'ask', question: '', facts: [] }),
  })
  assert.equal(emptyAsk.status, 400)

  const missingKeyHandler = createCopilotHandler({ apiKey: '', model: 'test-model', allowedOrigins: [origin] })
  const missingKeyResponse = await fetch(await startTestServer(missingKeyHandler, t), {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ topic: 'settlement', summary: {} }),
  })
  assert.equal(missingKeyResponse.status, 503)
  const missingKeyBody = await missingKeyResponse.json()
  assert.match(missingKeyBody.error, /GROQ_API_KEY and GROQ_MODEL/)
})

test('Copilot maps provider errors (rate limit, key, model, outage) without exposing details or the key', async (t) => {
  const settlementBody = JSON.stringify({
    topic: 'settlement',
    summary: { expectedMinor: 100, courierReportedMinor: 100, bankReceivedMinor: 100, unexpectedCourierDeductionMinor: 0, bankOutstandingMinor: 0, openIssueCount: 0 },
  })

  const rateLimited = createCopilotHandler(baseConfig, async () => new Response('{"error":{"code":"rate_limit_exceeded"}}', { status: 429 }))
  const rateBody = await (await fetch(await startTestServer(rateLimited, t), { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: settlementBody })).text()
  assert.equal(rateBody.includes('rate limit'), true)
  assert.equal(rateBody.includes('test-only-key'), false)

  const badKey = createCopilotHandler(baseConfig, async () => new Response('{"error":{"code":"invalid_api_key"}}', { status: 401 }))
  const badKeyBody = await (await fetch(await startTestServer(badKey, t), { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: settlementBody })).text()
  assert.equal(badKeyBody.includes('rejected the server API key'), true)
  assert.equal(badKeyBody.includes('test-only-key'), false)

  const badModel = createCopilotHandler(baseConfig, async () => new Response('{"error":{"code":"model_not_found"}}', { status: 404 }))
  const badModelBody = await (await fetch(await startTestServer(badModel, t), { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: settlementBody })).text()
  assert.equal(badModelBody.includes('model is unavailable'), true)

  const emptyResponse = createCopilotHandler(baseConfig, async () => new Response('{"choices":[]}', { status: 200 }))
  const emptyBody = await (await fetch(await startTestServer(emptyResponse, t), { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: settlementBody })).text()
  assert.equal(emptyBody.includes('no usable explanation'), true)

  const throwing = createCopilotHandler(baseConfig, async () => { throw new Error('network down') })
  const throwBody = await (await fetch(await startTestServer(throwing, t), { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: settlementBody })).text()
  assert.equal(throwBody.includes('could not be reached'), true)
  assert.equal(throwBody.includes('network down'), false)

  const chatFailure = createCopilotHandler(baseConfig, async () => { throw new Error('private provider diagnostic') })
  const chatResponse = await fetch(await startTestServer(chatFailure, t), {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'chat', messages: [{ role: 'user', content: 'Explain photosynthesis.' }], facts: [], sources: [] }),
  })
  const chatError = await chatResponse.text()
  assert.equal(chatResponse.status, 502)
  assert.match(chatError, /could not be reached/)
  assert.equal(chatError.includes('private provider diagnostic'), false)
})


// Chat mode is available without workspace context, and malformed context is a client error.
test('Copilot accepts context-free general chat and rejects malformed chat facts', async (t) => {
  let calls = 0
  const handler = createCopilotHandler(baseConfig, async () => {
    calls++
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Hello!' } }] }), {status: 200})
  })
  const url = await startTestServer(handler, t)
  const body = {mode:'chat', context:'general', messages:[{role:'user', content:'Hello'}]}
  const ask = (payload) => fetch(url, {method:'POST', headers:{origin, 'content-type':'application/json'}, body:JSON.stringify(payload)})
  assert.equal((await ask(body)).status, 200)
  assert.equal((await ask({...body, facts:'invalid'})).status, 400)
  assert.equal((await ask({...body, sources:'invalid'})).status, 400)
  assert.equal(calls, 1)
})

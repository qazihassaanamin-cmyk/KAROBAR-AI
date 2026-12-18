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

test('Copilot status never discloses server credentials', async (t) => {
  const handler = createCopilotHandler({ apiKey: 'test-only-key', model: 'test-model', allowedOrigins: ['http://localhost:5173'] })
  const response = await fetch(await startTestServer(handler, t), { method: 'GET' })
  const body = await response.text()

  assert.equal(response.status, 200)
  assert.deepEqual(JSON.parse(body), { available: true })
  assert.equal(body.includes('test-only-key'), false)
})

test('Copilot rejects cross-origin requests before calling the provider', async (t) => {
  let providerCalled = false
  const handler = createCopilotHandler({
    apiKey: 'test-only-key',
    model: 'test-model',
    allowedOrigins: ['http://localhost:5173'],
  }, async () => {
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

test('Copilot sends only normalized aggregate fields and returns an explanation', async (t) => {
  let providerPayload
  const handler = createCopilotHandler({
    apiKey: 'test-only-key',
    model: 'test-model',
    allowedOrigins: ['http://localhost:5173'],
  }, async (_url, options) => {
    providerPayload = { headers: options.headers, body: JSON.parse(options.body) }
    return new Response(JSON.stringify({
      choices: [{ message: { content: 'Recorded bank allocations are below expected settlements.' } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  })
  const response = await fetch(await startTestServer(handler, t), {
    method: 'POST',
    headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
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
  assert.equal(body.explanation, 'Recorded bank allocations are below expected settlements.')
  assert.equal(providerPayload.headers.authorization, 'Bearer test-only-key')
  assert.equal(providerPayload.body.messages[1].content.includes('private@example.test'), false)
  assert.equal(providerPayload.body.messages[1].content.includes('customerEmail'), false)
  assert.equal(providerPayload.body.max_tokens, 350)
})

test('Copilot rejects invalid topics and missing server configuration', async (t) => {
  const invalidHandler = createCopilotHandler({ apiKey: 'test-only-key', model: 'test-model', allowedOrigins: ['http://localhost:5173'] })
  const origin = 'http://localhost:5173'
  const invalidResponse = await fetch(await startTestServer(invalidHandler, t), {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ topic: 'private-data', summary: { notes: 'do not send' } }),
  })
  assert.equal(invalidResponse.status, 400)

  const missingKeyHandler = createCopilotHandler({ apiKey: '', model: 'test-model', allowedOrigins: ['http://localhost:5173'] })
  const missingKeyResponse = await fetch(await startTestServer(missingKeyHandler, t), {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ topic: 'settlement', summary: {} }),
  })
  assert.equal(missingKeyResponse.status, 503)
})

test('Copilot returns an explicit provider error without exposing provider details', async (t) => {
  const handler = createCopilotHandler({
    apiKey: 'test-only-key',
    model: 'test-model',
    allowedOrigins: ['http://localhost:5173'],
  }, async () => new Response('provider details should not be returned', { status: 429 }))
  const response = await fetch(await startTestServer(handler, t), {
    method: 'POST',
    headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
    body: JSON.stringify({
      topic: 'settlement',
      summary: {
        expectedMinor: 100,
        courierReportedMinor: 100,
        bankReceivedMinor: 100,
        unexpectedCourierDeductionMinor: 0,
        bankOutstandingMinor: 0,
        openIssueCount: 0,
      },
    }),
  })
  const body = await response.text()

  assert.equal(response.status, 502)
  assert.equal(body.includes('HTTP 429'), true)
  assert.equal(body.includes('provider details'), false)
  assert.equal(body.includes('test-only-key'), false)
})

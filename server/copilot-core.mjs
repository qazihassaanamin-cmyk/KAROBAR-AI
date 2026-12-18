const allowedTopics = new Set(['settlement', 'cashflow', 'profitability', 'readiness'])
const readinessCategories = new Set(['settlement', 'cashReserve', 'profitability', 'receivables', 'recordCompleteness'])
const readinessStatuses = new Set(['strong', 'developing', 'needs_attention', 'unavailable'])
const BODY_LIMIT_BYTES = 8 * 1024
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
const RATE_LIMIT_REQUESTS = 12

function isSafeNumber(value, { integer = true, min = -1e15, max = 1e15 } = {}) {
  return typeof value === 'number' && Number.isFinite(value) &&
    (!integer || Number.isSafeInteger(value)) && value >= min && value <= max
}

function isIsoDate(value) {
  return value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
}

function normalizeContext(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !allowedTopics.has(body.topic)) return null
  const summary = body.summary
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return null

  if (body.topic === 'settlement') {
    const keys = ['expectedMinor', 'courierReportedMinor', 'bankReceivedMinor', 'unexpectedCourierDeductionMinor', 'bankOutstandingMinor']
    if (!keys.every((key) => isSafeNumber(summary[key], { min: 0 })) ||
        !isSafeNumber(summary.openIssueCount, { min: 0, max: 100000 })) return null
    return { topic: body.topic, summary: Object.fromEntries([...keys, 'openIssueCount'].map((key) => [key, summary[key]])) }
  }

  if (body.topic === 'cashflow') {
    const amountKeys = ['openingMinor', 'incomingMinor', 'outgoingMinor', 'closingMinor']
    if (!amountKeys.every((key) => isSafeNumber(summary[key])) ||
        !isSafeNumber(summary.eventCount, { min: 0, max: 100000 }) ||
        !isIsoDate(summary.firstLowBalanceDate) || !isIsoDate(summary.firstNegativeDate)) return null
    return {
      topic: body.topic,
      summary: Object.fromEntries([...amountKeys, 'firstLowBalanceDate', 'firstNegativeDate', 'eventCount'].map((key) => [key, summary[key]])),
    }
  }

  if (body.topic === 'profitability') {
    const amountKeys = ['weightedSellingPriceMinor', 'weightedVariableCostMinor', 'weightedContributionMinor']
    const optionalUnitNumbers = ['breakEvenEquivalentUnits', 'targetProfitWholeUnits']
    if (!amountKeys.every((key) => isSafeNumber(summary[key])) ||
        !(summary.contributionMarginPercent === null || isSafeNumber(summary.contributionMarginPercent, { integer: false })) ||
        !optionalUnitNumbers.every((key) => summary[key] === null || isSafeNumber(summary[key], { integer: false, min: 0 })) ||
        !isSafeNumber(summary.issueCount, { min: 0, max: 100000 })) return null
    return {
      topic: body.topic,
      summary: Object.fromEntries([...amountKeys, 'contributionMarginPercent', ...optionalUnitNumbers, 'issueCount'].map((key) => [key, summary[key]])),
    }
  }

  if (!(summary.score === null || isSafeNumber(summary.score, { min: 0, max: 100 })) ||
      !Array.isArray(summary.components) || summary.components.length > 5) return null
  const components = summary.components.map((item) => {
    if (!item || typeof item !== 'object' || !readinessCategories.has(item.id) ||
        !(item.score === null || isSafeNumber(item.score, { min: 0, max: 100 })) ||
        !readinessStatuses.has(item.status)) return null
    return { id: item.id, score: item.score, status: item.status }
  })
  if (components.some((item) => item === null)) return null
  return { topic: body.topic, summary: { score: summary.score, components } }
}

async function readRequestBody(request) {
  const contentLength = Number(request.headers['content-length'])
  if (Number.isFinite(contentLength) && contentLength > BODY_LIMIT_BYTES) throw new Error('request-too-large')
  if (request.body && typeof request.body === 'object') {
    if (Buffer.byteLength(JSON.stringify(request.body)) > BODY_LIMIT_BYTES) throw new Error('request-too-large')
    return request.body
  }
  const chunks = []
  let total = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > BODY_LIMIT_BYTES) throw new Error('request-too-large')
    chunks.push(buffer)
  }
  if (!total) return null
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function sendJson(response, status, body) {
  if (typeof response.status === 'function') {
    response.status(status).json(body)
    return
  }
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

function systemPrompt(topic) {
  return [
    'You are KAROBAR IQ Business Copilot. Explain the supplied verified application summary in plain, concise language.',
    'Monetary values are preformatted PKR amounts. Quote supplied figures as written; do not recalculate, add, infer, or invent any financial figure.',
    'If a value or component is unavailable, state that it is unavailable; never treat missing data as zero.',
    'Offer practical next steps grounded only in supplied facts. Do not claim bank verification, loan eligibility, lending approval, credit rating, or official integrations.',
    'This is an explanation only. Never suggest that you changed or can change records.',
    `The requested topic is ${topic}. Keep the response under 120 words.`,
  ].join(' ')
}

function formatPkr(minor) {
  return `PKR ${new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100)}`
}

function providerContext(context) {
  const { topic, summary } = context
  if (topic === 'settlement') {
    return {
      topic,
      summary: {
        expectedSettlement: formatPkr(summary.expectedMinor),
        courierReported: formatPkr(summary.courierReportedMinor),
        bankReceived: formatPkr(summary.bankReceivedMinor),
        unexpectedCourierDeduction: formatPkr(summary.unexpectedCourierDeductionMinor),
        bankOutstanding: formatPkr(summary.bankOutstandingMinor),
        openIssueCount: summary.openIssueCount,
      },
    }
  }
  if (topic === 'cashflow') {
    return {
      topic,
      summary: {
        openingCash: formatPkr(summary.openingMinor),
        expectedIncoming: formatPkr(summary.incomingMinor),
        plannedOutgoing: formatPkr(summary.outgoingMinor),
        forecastClosingCash: formatPkr(summary.closingMinor),
        firstLowBalanceDate: summary.firstLowBalanceDate,
        firstNegativeDate: summary.firstNegativeDate,
        eventCount: summary.eventCount,
      },
    }
  }
  if (topic === 'profitability') {
    return {
      topic,
      summary: {
        weightedSellingPricePerUnit: formatPkr(summary.weightedSellingPriceMinor),
        weightedVariableCostPerUnit: formatPkr(summary.weightedVariableCostMinor),
        weightedContributionPerUnit: formatPkr(summary.weightedContributionMinor),
        contributionMarginPercent: summary.contributionMarginPercent,
        breakEvenEquivalentUnits: summary.breakEvenEquivalentUnits,
        targetProfitWholeUnits: summary.targetProfitWholeUnits,
        issueCount: summary.issueCount,
      },
    }
  }
  return context
}

function requestIp(request) {
  const forwarded = request.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.length < 200) return forwarded.split(',')[0].trim()
  return request.socket?.remoteAddress ?? 'unknown'
}

export function createCopilotHandler(getConfig, fetchImpl = globalThis.fetch) {
  const requestsByIp = new Map()

  return async function copilotHandler(request, response) {
    const config = typeof getConfig === 'function' ? getConfig() : getConfig
    const allowedOrigins = config.allowedOrigins ?? [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:4173',
      'http://127.0.0.1:4173',
    ]

    if (request.method === 'GET') {
      sendJson(response, 200, { available: Boolean(config.apiKey && config.model && allowedOrigins.length) })
      return
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'Use GET to check availability or POST to request an explanation.' })
      return
    }

    const origin = request.headers.origin
    if (!origin || !allowedOrigins.includes(origin)) {
      sendJson(response, 403, { error: 'This origin is not allowed to use the Copilot endpoint.' })
      return
    }
    if (!config.apiKey || !config.model) {
      sendJson(response, 503, { error: 'Copilot is not configured on the server.' })
      return
    }

    const now = Date.now()
    const ip = requestIp(request)
    for (const [knownIp, timestamps] of requestsByIp) {
      const activeRequests = timestamps.filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS)
      if (activeRequests.length) requestsByIp.set(knownIp, activeRequests)
      else requestsByIp.delete(knownIp)
    }
    const recent = requestsByIp.get(ip) ?? []
    if (recent.length >= RATE_LIMIT_REQUESTS) {
      sendJson(response, 429, { error: 'Copilot request limit reached. Try again later.' })
      return
    }
    recent.push(now)
    requestsByIp.set(ip, recent)

    let context
    try {
      const body = await readRequestBody(request)
      context = normalizeContext(body)
    } catch (error) {
      if (error instanceof Error && error.message === 'request-too-large') {
        sendJson(response, 413, { error: 'The Copilot summary is too large.' })
        return
      }
      sendJson(response, 400, { error: 'The Copilot request must be valid JSON.' })
      return
    }
    if (!context) {
      sendJson(response, 400, { error: 'The Copilot request contains an unsupported topic or invalid summary.' })
      return
    }

    try {
      const providerResponse = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: config.model,
          messages: [
            { role: 'system', content: systemPrompt(context.topic) },
            { role: 'user', content: JSON.stringify(providerContext(context)) },
          ],
          max_tokens: 350,
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(20000),
      })
      if (!providerResponse.ok) {
        sendJson(response, 502, { error: `The configured AI provider returned HTTP ${providerResponse.status}.` })
        return
      }
      const result = await providerResponse.json()
      const explanation = result?.choices?.[0]?.message?.content
      if (typeof explanation !== 'string' || !explanation.trim()) {
        sendJson(response, 502, { error: 'The AI provider returned no usable explanation.' })
        return
      }
      sendJson(response, 200, { explanation: explanation.trim().slice(0, 4000) })
    } catch (error) {
      const message = error instanceof Error && error.name === 'TimeoutError'
        ? 'The Copilot request timed out. Try again shortly.'
        : 'The AI provider could not be reached. The rest of KAROBAR IQ is still available.'
      sendJson(response, 502, { error: message })
    }
  }
}

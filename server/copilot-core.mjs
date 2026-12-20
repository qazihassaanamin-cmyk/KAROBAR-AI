const allowedTopics = new Set(['settlement', 'cashflow', 'profitability', 'readiness'])
const readinessCategories = new Set(['settlement', 'cashReserve', 'profitability', 'receivables', 'recordCompleteness'])
const readinessStatuses = new Set(['strong', 'developing', 'needs_attention', 'unavailable'])
const BODY_LIMIT_BYTES = 16 * 1024
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
const RATE_LIMIT_REQUESTS = 20
const MAX_RESPONSE_CHARS = 4000
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models'
const REQUEST_TIMEOUT_MS = 20000

function isSafeNumber(value, { integer = true, min = -1e15, max = 1e15 } = {}) {
  return typeof value === 'number' && Number.isFinite(value) &&
    (!integer || Number.isSafeInteger(value)) && value >= min && value <= max
}

function isIsoDate(value) {
  return value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
}

function normalizeContext(body) {
  if (body?.mode === 'chat') return normalizeChatBody(body)
  if (body?.mode === 'draft') return normalizeDraftBody(body)
  if (body?.mode === 'ask') return normalizeAskBody(body)
  if (!body || typeof body !== 'object' || Array.isArray(body) || !allowedTopics.has(body.topic)) return null
  const summary = body.summary
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return null

  if (body.topic === 'settlement') {
    const keys = ['expectedMinor', 'courierReportedMinor', 'bankReceivedMinor', 'unexpectedCourierDeductionMinor', 'bankOutstandingMinor']
    if (!keys.every((key) => isSafeNumber(summary[key], { min: 0 })) ||
      !isSafeNumber(summary.openIssueCount, { min: 0, max: 100000 })) return null
    return { mode: 'topic', topic: body.topic, summary: Object.fromEntries([...keys, 'openIssueCount'].map((key) => [key, summary[key]])) }
  }

  if (body.topic === 'cashflow') {
    const amountKeys = ['openingMinor', 'incomingMinor', 'outgoingMinor', 'closingMinor']
    if (!amountKeys.every((key) => isSafeNumber(summary[key])) ||
      !isSafeNumber(summary.eventCount, { min: 0, max: 100000 }) ||
      !isIsoDate(summary.firstLowBalanceDate) || !isIsoDate(summary.firstNegativeDate)) return null
    return {
      mode: 'topic',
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
      mode: 'topic',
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
  return { mode: 'topic', topic: body.topic, summary: { score: summary.score, components } }
}

const draftTypes = new Set(['product_setup', 'customer_setup', 'purchase_order', 'supplier_bill', 'reorder_list', 'customer_reminder', 'cash_flow_scenario', 'report_definition'])

function normalizeChatBody(body) {
  const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : []
  if (!messages.length || messages.length > 12) return null
  const cleanMessages = []
  for (const message of messages) {
    if (!message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string' || !message.content.trim() || message.content.length > 1200) return null
    cleanMessages.push({ role: message.role, content: message.content.trim() })
  }
  const facts = normalizeFacts(body.facts ?? [], true)
  const sources = normalizeSources(body.sources)
  if (!facts || !sources) return null
  return {
    mode: 'chat',
    messages: cleanMessages,
    context: typeof body.context === 'string' ? body.context.slice(0, 80) : 'workspace',
    facts,
    sources,
  }
}

function normalizeFacts(input, allowEmpty = false) {
  if (!Array.isArray(input) || input.length > 40 || (!allowEmpty && input.length === 0)) return null
  const facts = []
  for (const fact of input) {
    if (!fact || typeof fact !== 'object' || Array.isArray(fact) || typeof fact.label !== 'string' || typeof fact.value !== 'string' || fact.label.length > 120 || fact.value.length > 600) return null
    facts.push({ label: fact.label, value: fact.value })
  }
  return facts
}

function normalizeSources(input) {
  if (input !== undefined && !Array.isArray(input)) return null
  return (input ?? []).slice(0, 20).flatMap((source) => {
    if (!source || typeof source !== 'object') return []
    const label = typeof source.label === 'string' ? source.label.slice(0, 120) : ''
    const path = typeof source.path === 'string' ? source.path.slice(0, 200) : ''
    return label ? [{ label, path }] : []
  })
}

function normalizeDraftBody(body) {
  if (!draftTypes.has(body.draftType) || typeof body.request !== 'string' || !body.request.trim() || body.request.length > 600) return null
  const facts = normalizeFacts(body.facts ?? [], true)
  if (!facts) return null
  return { mode: 'draft', draftType: body.draftType, request: body.request.trim(), facts }
}

// Grounded Q&A: the client sends a natural-language question plus a minimal,
// privacy-conscious, deterministic business summary (already calculated on the
// client). The server never reads user storage and cannot mutate records.
function normalizeAskBody(body) {
  const question = typeof body.question === 'string' ? body.question.trim() : ''
  if (!question || question.length > 500) return null
  if (!Array.isArray(body.facts) || body.facts.length === 0 || body.facts.length > 40) return null
  const facts = []
  for (const fact of body.facts) {
    if (!fact || typeof fact !== 'object' || Array.isArray(fact)) return null
    if (typeof fact.label !== 'string' || typeof fact.value !== 'string') return null
    if (fact.label.length > 120 || fact.value.length > 600) return null
    facts.push({ label: fact.label, value: fact.value })
  }
  const sources = Array.isArray(body.sources) ? body.sources.slice(0, 20) : []
  const cleanSources = sources.flatMap((source) => {
    if (!source || typeof source !== 'object') return []
    const label = typeof source.label === 'string' ? source.label.slice(0, 120) : ''
    const path = typeof source.path === 'string' ? source.path.slice(0, 200) : ''
    if (!label) return []
    return [{ label, path }]
  })
  const topic = typeof body.topic === 'string' && body.topic.length <= 40 ? body.topic : 'general'
  return { mode: 'ask', question, facts, sources: cleanSources, topic }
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

function askSystemPrompt() {
  return [
    'You are KAROBAR IQ Business Copilot, a read-only assistant for a business finance workspace.',
    'You MUST answer using ONLY the supplied computed facts. The amounts and figures were calculated by the application; do not recalculate, add, or invent any number.',
    'Quote supplied money amounts exactly as given. If the supplied facts do not contain enough information to answer, say clearly that the workspace data is insufficient and name what is missing.',
    'You cannot create, edit, delete, verify or approve any record. Never claim you changed anything.',
    'Keep the answer concise (under 110 words), direct and in plain business language. Reference the relevant source labels or record IDs when helpful.',
    'Never claim bank verification, credit ratings, loan eligibility, or official government/regulatory documents.',
  ].join(' ')
}

function chatSystemPrompt(context) {
  return [
    'You are KAROBAR IQ, a friendly, capable general conversational assistant embedded in a retail business workspace.',
    'Answer general questions naturally, including explanations, writing, planning, learning, arithmetic and brainstorming. Maintain context from the supplied recent conversation.',
    'Answer in the same simple language style as the user when practical: support clear English, Urdu and Roman Urdu.',
    'For business questions, separate facts, calculations, predictions and recommendations. Keep recommendations actionable and cite supplied source labels or record IDs.',
    'When trends or causes are uncertain, say that records do not prove a cause. Suggest focused checks rather than guessing.',
    'Do not claim live web access, current external knowledge, or that you searched the internet. Be transparent when a question needs current information you do not have.',
    'When application facts are supplied, treat them as authoritative and do not invent workspace records, IDs, money values or calculations. If facts are missing, say so and ask a focused follow-up.',
    'Use the provided source paths and record IDs when answering workspace questions. Keep personal data minimal and do not infer sensitive traits.',
    'You are not able to change records. Never claim an action was completed or approved.',
    `Current workspace section: ${context}. Be concise, warm, and useful.`,
  ].join(' ')
}

function draftSystemPrompt(draftType) {
  const schemas = {
    product_setup: '{"title":"...","sku":"...","name":"...","sellingPriceMinor":number,"purchaseCostMinor":number,"packagingCostMinor":number,"deliveryCostMinor":number,"otherVariableCostMinor":number,"reorderLevel":integer}',
    customer_setup: '{"title":"...","displayName":"..."}',
    purchase_order: '{"title":"...","supplierId":"existing ID","locationId":"existing ID","orderDate":"YYYY-MM-DD","lines":[{"variantId":"existing ID","orderedQty":integer,"unitCostMinor":integer,"discountMinor":integer}]}',
    supplier_bill: '{"title":"...","supplierId":"existing ID","billNumber":"...","issueDate":"YYYY-MM-DD","dueDate":"YYYY-MM-DD or null","amountMinor":positive integer,"currency":"PKR, USD, EUR, GBP or AED","note":"optional"}',
    reorder_list: '{"title":"...","supplierId":"existing ID","locationId":"existing ID","orderDate":"YYYY-MM-DD","lines":[{"variantId":"existing ID","orderedQty":integer,"unitCostMinor":integer,"discountMinor":integer}]}',
    customer_reminder: '{"title":"...","customerId":"existing ID","message":"...","dueDate":"YYYY-MM-DD or null","invoiceIds":["existing invoice IDs"]}',
    cash_flow_scenario: '{"title":"...","snapshotDate":"YYYY-MM-DD","openingCashMinor":integer,"horizonDays":integer,"kind":"base or stress","changes":[{"kind":"delay_inflow or add_expense","obligationId":"existing ID or null","date":"YYYY-MM-DD","amountMinor":integer}]}',
    report_definition: '{"title":"...","reportId":"supported report ID","filters":{"fromDate":"YYYY-MM-DD or null","toDate":"YYYY-MM-DD or null","channel":"string or null","locationId":"existing ID or null","customerId":"existing ID or null","supplierId":"existing ID or null","productId":"existing ID or null"}}',
  }
  return [
    'Create only a proposed KAROBAR IQ draft object; never claim it was saved or executed.',
    'Return exactly one JSON object and no markdown fences or commentary. The client will validate every field and the user must approve before saving.',
    'Use only the supplied IDs. Never invent record IDs. If essential information is absent, use null or an empty array as allowed by the requested draft shape.',
    'Do not include personal data unless the user explicitly supplied it. Do not prepare postings, refunds, stock changes, settlement allocations, or other executable actions.',
    `Draft type: ${draftType}. Required JSON shape: ${schemas[draftType]}.`,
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

function askUserContent(context) {
  const facts = context.facts.map((fact) => `- ${fact.label}: ${fact.value}`).join('\n')
  const sources = context.sources.length
    ? context.sources.map((source) => `- ${source.label}${source.path ? ` (${source.path})` : ''}`).join('\n')
    : '- (none)'
  return [
    `Question: ${context.question}`,
    `Focus area: ${context.topic}`,
    '',
    'Computed facts (authoritative — do not recalculate or invent):',
    facts,
    '',
    'Source references available in the app (mention, do not invent):',
    sources,
  ].join('\n')
}

function chatUserContent(context) {
  const facts = context.facts.length ? context.facts.map((fact) => `- ${fact.label}: ${fact.value}`).join('\n') : '(no workspace data was supplied; answer generally or ask what is needed)'
  const sources = context.sources.length ? context.sources.map((source) => `- ${source.label}${source.path ? ` (${source.path})` : ''}`).join('\n') : '- (none)'
  return [
    'Recent conversation (oldest first):',
    ...context.messages.map((message) => `${message.role}: ${message.content}`),
    '',
    'Read-only workspace facts calculated by the application:', facts,
    '', 'Available app sources:', sources,
  ].join('\n')
}

function requestIp(request) {
  const forwarded = request.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.length < 200) return forwarded.split(',')[0].trim()
  return request.socket?.remoteAddress ?? 'unknown'
}

// Reconstructs the origin (protocol://host) of the incoming request so a
// same-origin browser call is recognised even when the Origin header is absent.
function requestOriginOf(request) {
  const host = request.headers['x-forwarded-host'] || request.headers.host
  if (!host || typeof host !== 'string') return null
  const forwardedProto = (request.headers['x-forwarded-proto'] || '').split(',')[0].trim()
  const proto = forwardedProto || (request.socket?.encrypted ? 'https' : 'http')
  return `${proto}://${host}`
}

function buildProviderRequest(context, config) {
  const userContent = context.mode === 'chat' ? chatUserContent(context)
    : context.mode === 'draft' ? JSON.stringify({ request: context.request, facts: context.facts })
      : context.mode === 'ask' ? askUserContent(context) : JSON.stringify(providerContext(context))
  const system = context.mode === 'chat' ? chatSystemPrompt(context.context)
    : context.mode === 'draft' ? draftSystemPrompt(context.draftType)
      : context.mode === 'ask' ? askSystemPrompt() : systemPrompt(context.topic)
  return {
    model: config.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
    max_tokens: context.mode === 'draft' ? 700 : 800,
    temperature: context.mode === 'draft' ? 0.1 : 0.3,
    reasoning_effort: 'low',
  }
}

function classifyProviderError(providerResponse, payload) {
  const status = providerResponse.status
  const code = payload?.error?.code ?? ''
  if (status === 401 || code === 'invalid_api_key') return { status: 502, message: 'The configured AI provider rejected the server API key.' }
  if (code === 'model_not_found' || status === 404) return { status: 502, message: 'The configured AI model is unavailable for this account.' }
  if (status === 429) return { status: 429, message: 'The AI provider rate limit was reached. Try again shortly.' }
  return { status: 502, message: `The configured AI provider returned HTTP ${status}.` }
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
    const keyConfigured = Boolean(config.apiKey)
    const modelConfigured = Boolean(config.model)
    const providerAvailable = keyConfigured && modelConfigured

    if (request.method === 'GET') {
      // A safe, non-secret provider reachability check: call the Groq models
      // endpoint with the configured key/model. Never returns credentials.
      let providerReachable = null
      let modelAvailable = null
      if (keyConfigured) {
        try {
          const modelsResponse = await fetchImpl(GROQ_MODELS_URL, {
            method: 'GET',
            headers: { authorization: `Bearer ${config.apiKey}` },
            signal: AbortSignal.timeout(8000),
          })
          providerReachable = modelsResponse.ok
          if (modelsResponse.ok && modelConfigured) {
            try {
              const models = await modelsResponse.json()
              const ids = Array.isArray(models?.data) ? models.data.map((m) => m?.id).filter(Boolean) : []
              modelAvailable = ids.includes(config.model)
            } catch { modelAvailable = null }
          }
        } catch {
          providerReachable = false
        }
      }
      sendJson(response, 200, {
        available: providerAvailable,
        provider: 'groq',
        routeDeployed: true,
        keyConfigured,
        modelConfigured,
        model: modelConfigured ? config.model : null,
        originAllowListConfigured: allowedOrigins.length > 0,
        originAllowListSize: allowedOrigins.length,
        sameOriginAllowed: true,
        providerReachable,
        modelAvailable,
      })
      return
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'Use GET to check availability or POST to request an explanation.' })
      return
    }

    // Prefer same-origin requests (frontend and API on the same domain, as on
    // Vercel). Allow the configured exact origins plus local development origins.
    // Browser requests always carry an Origin header; if one is present it must
    // be allow-listed. Same-origin calls are allowed even without an Origin header.
    const origin = request.headers.origin
    const requestOrigin = requestOriginOf(request)
    const originAllowed = (candidate) => allowedOrigins.includes(candidate)
    if (origin) {
      if (!originAllowed(origin) && origin !== requestOrigin) {
        sendJson(response, 403, { error: 'This origin is not allowed to use the Copilot endpoint.' })
        return
      }
    } else if (!requestOrigin) {
      sendJson(response, 403, { error: 'This origin is not allowed to use the Copilot endpoint.' })
      return
    }
    if (!providerAvailable) {
      sendJson(response, 503, { error: 'Copilot is not configured on the server. Set GROQ_API_KEY and GROQ_MODEL in the server environment.' })
      return
    }

    const requestId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)

    const now = Date.now()
    const ip = requestIp(request)
    for (const [knownIp, timestamps] of requestsByIp) {
      const activeRequests = timestamps.filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS)
      if (activeRequests.length) requestsByIp.set(knownIp, activeRequests)
      else requestsByIp.delete(knownIp)
    }
    const recent = requestsByIp.get(ip) ?? []
    if (recent.length >= RATE_LIMIT_REQUESTS) {
      sendJson(response, 429, { error: 'Copilot request limit reached. Try again later.', requestId })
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
        sendJson(response, 413, { error: 'The Copilot request is too large.', requestId })
        return
      }
      sendJson(response, 400, { error: 'The Copilot request must be valid JSON.', requestId })
      return
    }
    if (!context) {
      sendJson(response, 400, { error: 'The Copilot request contains invalid conversation, draft, topic, or workspace context.', requestId })
      return
    }

    try {
      const providerRequestBody = buildProviderRequest(context, config)
      const providerResponse = await fetchImpl(GROQ_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(providerRequestBody),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!providerResponse.ok) {
        let payload = null
        try { payload = await providerResponse.json() } catch { payload = null }
        const mapped = classifyProviderError(providerResponse, payload)
        // Sanitised diagnostic log: never includes the API key or provider payload.
        console.error(JSON.stringify({ event: 'copilot_provider_error', requestId, status: providerResponse.status, code: payload?.error?.code ?? null }))
        sendJson(response, mapped.status, { error: mapped.message, requestId })
        return
      }
      const result = await providerResponse.json()
      const explanation = result?.choices?.[0]?.message?.content
      if (typeof explanation !== 'string' || !explanation.trim()) {
        sendJson(response, 502, { error: 'The AI provider returned no usable explanation.', requestId })
        return
      }
      const field = context.mode === 'chat' ? 'reply' : context.mode === 'draft' ? 'draft' : 'explanation'
      sendJson(response, 200, { [field]: explanation.trim().slice(0, MAX_RESPONSE_CHARS), requestId })
    } catch (error) {
      const message = error instanceof Error && error.name === 'TimeoutError'
        ? 'The Copilot request timed out. Try again shortly.'
        : 'The AI provider could not be reached. The rest of KAROBAR IQ is still available.'
      console.error(JSON.stringify({ event: 'copilot_provider_exception', requestId, reason: error instanceof Error ? error.name : 'unknown' }))
      sendJson(response, 502, { error: message, requestId })
    }
  }
}

export const COPILOT_PROVIDER = 'groq'
export { GROQ_URL }


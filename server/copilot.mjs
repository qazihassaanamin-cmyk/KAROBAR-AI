import { createServer } from 'node:http'
import dotenv from 'dotenv'
import { createCopilotHandler } from './copilot-core.mjs'

dotenv.config({ path: '.env.local' })

const allowedOrigins = (process.env.COPILOT_ALLOWED_ORIGINS ??
  'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const handler = createCopilotHandler(() => ({
  apiKey: process.env.OPENROUTER_API_KEY,
  model: process.env.OPENROUTER_MODEL ?? 'openai/gpt-4o-mini',
  allowedOrigins,
}))

const server = createServer((request, response) => {
  if (request.url?.split('?')[0] !== '/api/copilot') {
    response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
    response.end(JSON.stringify({ error: 'Endpoint not found.' }))
    return
  }
  void handler(request, response)
})

server.listen(3001, '127.0.0.1', () => {
  console.log('KAROBAR IQ Copilot API listening on http://127.0.0.1:3001')
})

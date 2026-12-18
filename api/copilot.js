import { createCopilotHandler } from '../server/copilot-core.mjs'

const allowedOrigins = (process.env.COPILOT_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const handler = createCopilotHandler(() => ({
  apiKey: process.env.OPENROUTER_API_KEY,
  model: process.env.OPENROUTER_MODEL ?? 'openai/gpt-4o-mini',
  allowedOrigins,
}))

export default handler

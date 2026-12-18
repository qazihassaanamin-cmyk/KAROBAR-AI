import { createCopilotHandler } from '../server/copilot-core.mjs'

const allowedOrigins = (process.env.COPILOT_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

// Server-only configuration. Never expose GROQ_API_KEY via a VITE_ variable.
const handler = createCopilotHandler(() => ({
  apiKey: process.env.GROQ_API_KEY,
  model: process.env.GROQ_MODEL,
  allowedOrigins,
}))

export default handler

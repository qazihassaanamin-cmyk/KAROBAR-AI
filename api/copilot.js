import { createCopilotHandler } from '../server/copilot-core.mjs'
import { getGroqCopilotConfig } from '../server/groq-config.mjs'

const allowedOrigins = (process.env.COPILOT_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

export default createCopilotHandler(() => getGroqCopilotConfig(process.env, allowedOrigins))

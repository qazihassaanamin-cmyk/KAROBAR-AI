import { createVoiceHandler } from '../server/voice-core.mjs'
import { getGroqVoiceConfig } from '../server/groq-config.mjs'

const allowedOrigins = (process.env.COPILOT_ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean)
export default createVoiceHandler(() => getGroqVoiceConfig(process.env, allowedOrigins))

// Server-only configuration. Never export API keys to the frontend.
const configured = (...values) => values.find(value => typeof value === 'string' && value.trim())?.trim()

export function getGroqCopilotConfig(env, allowedOrigins = []) {
  return {
    apiKey: configured(env.GROQ_API_KEY, env.GROQ_CRM_API_KEY),
    model: configured(env.GROQ_MODEL),
    allowedOrigins,
  }
}

export function getGroqVoiceConfig(env, allowedOrigins = []) {
  const chat = getGroqCopilotConfig(env, allowedOrigins)
  return {
    key: configured(env.GROQ_CRM_API_KEY, env.GROQ_VOICE_API_KEY, env.GROQ_API_KEY),
    model: configured(env.GROQ_WHISPER_MODEL, env.GROQ_VOICE_MODEL) ?? 'whisper-large-v3-turbo',
    chatKey: chat.apiKey,
    chatModel: chat.model,
    allowedOrigins,
  }
}

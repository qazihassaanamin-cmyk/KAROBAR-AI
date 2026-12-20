import { createVoiceHandler } from '../server/voice-core.mjs'
export default createVoiceHandler(()=>({
 key:process.env.GROQ_VOICE_API_KEY||process.env.GROQ_API_KEY,
 model:process.env.GROQ_VOICE_MODEL||'whisper-large-v3-turbo',
 chatKey:process.env.GROQ_API_KEY,
 chatModel:process.env.GROQ_MODEL,
 allowedOrigins:(process.env.COPILOT_ALLOWED_ORIGINS??'').split(',').map(s=>s.trim()).filter(Boolean),
}))

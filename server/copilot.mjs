import { createServer } from 'node:http'
import dotenv from 'dotenv'
import { createCopilotHandler } from './copilot-core.mjs'
import { createVoiceHandler } from './voice-core.mjs'
import { getGroqCopilotConfig, getGroqVoiceConfig } from './groq-config.mjs'

dotenv.config({ path: '.env.local' })
const allowedOrigins=(process.env.COPILOT_ALLOWED_ORIGINS??'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173').split(',').map(s=>s.trim()).filter(Boolean)
const handler=createCopilotHandler(()=>getGroqCopilotConfig(process.env,allowedOrigins))
const voice=createVoiceHandler(()=>getGroqVoiceConfig(process.env,allowedOrigins))
const server=createServer((request,response)=>{
  const path=request.url?.split('?')[0]
  if(path==='/api/copilot')return void handler(request,response)
  if(path==='/api/voice')return void voice(request,response)
  response.writeHead(404,{'content-type':'application/json; charset=utf-8'})
  response.end(JSON.stringify({error:'Endpoint not found.'}))
})
server.listen(3001,'127.0.0.1',()=>console.log('KAROBAR IQ AI API listening on http://127.0.0.1:3001'))

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createVoiceHandler} from './voice-core.mjs'
const config=()=>({key:'test',model:'whisper-large-v3-turbo',chatKey:'test-chat',chatModel:'test-model',allowedOrigins:['https://example.test']})
const call=async(handler,body,origin='https://example.test')=>{
 let result
 const req={method:'POST',headers:{origin,host:'example.test','x-forwarded-proto':'https'},body,socket:{remoteAddress:'test'}}
 const res={status(code){return {json(json){result={code,json}}}}}
 await handler(req,res);return result
}
test('voice transcription uses the requested model and multipart without exposing credentials',async()=>{
 const handler=createVoiceHandler(config,async(url,init)=>{
   assert.equal(url,'https://api.groq.com/openai/v1/audio/transcriptions')
   assert.equal(init.body.get('model'),'whisper-large-v3-turbo')
   assert.equal(init.body.get('language'),'ur')
   assert.equal(init.body.get('file').size,3)
   return new Response(JSON.stringify({text:'دو کلو آٹا'}))
 })
 assert.deepEqual(await call(handler,{mode:'transcribe',mime:'audio/webm',audio:'YWJj',language:'ur'}),{code:200,json:{text:'دو کلو آٹا'}})
})
test('voice rejects malformed input, cross-origin calls, and missing keys',async()=>{
 const never=async()=>{throw Error('provider called')}
 const service=createVoiceHandler(config,never)
 assert.equal((await call(service,{mode:'transcribe',mime:'image/png',audio:'YWJj'})).code,400)
 assert.equal((await call(service,{mode:'interpret'},'https://evil.test')).code,403)
 assert.equal((await call(createVoiceHandler(()=>({...config(),key:''}),never),{mode:'transcribe'})).code,503)
})
test('voice interpretation only returns a draft and gracefully handles upstream failure',async()=>{
 const service=createVoiceHandler(config,async(url,init)=>{
   assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(init.headers.Authorization,'Bearer test-chat')
   assert.equal(JSON.parse(init.body).response_format.type,'json_object')
   return new Response(JSON.stringify({choices:[{message:{content:'{"items":[{"sku":"KIR-ATTA","quantity":2}]}'}}]}))
 })
 const body={mode:'interpret',kind:'invoice',text:'two atta',catalogue:[{sku:'KIR-ATTA',name:'Atta'}]}
 assert.deepEqual(await call(service,body),{code:200,json:{draft:{items:[{sku:'KIR-ATTA',quantity:2}]}}})
 assert.equal((await call(createVoiceHandler(config,async()=>new Response('',{status:429})),body)).code,429)
})

import { getGroqVoiceConfig, getGroqCopilotConfig } from './groq-config.mjs'
test('configured CRM and Whisper names take precedence; legacy names stay compatible',()=>{
 const env={GROQ_CRM_API_KEY:'crm-test',GROQ_WHISPER_MODEL:'whisper-large-v3-turbo',GROQ_VOICE_API_KEY:'legacy',GROQ_VOICE_MODEL:'whisper-large-v3',GROQ_API_KEY:'chat-test',GROQ_MODEL:'chat-model'}
 assert.deepEqual(getGroqVoiceConfig(env),{key:'crm-test',model:'whisper-large-v3-turbo',chatKey:'chat-test',chatModel:'chat-model',allowedOrigins:[]})
 assert.equal(getGroqCopilotConfig(env).apiKey,'chat-test')
 assert.equal(getGroqCopilotConfig({GROQ_CRM_API_KEY:'crm-test'}).apiKey,'crm-test')
 assert.equal(getGroqVoiceConfig({GROQ_VOICE_API_KEY:'legacy',GROQ_VOICE_MODEL:'whisper-large-v3'}).key,'legacy')
 assert.equal(getGroqVoiceConfig({GROQ_VOICE_MODEL:'whisper-large-v3'}).model,'whisper-large-v3')
 assert.equal(getGroqVoiceConfig({GROQ_API_KEY:'old'}).key,'old')
 assert.equal(getGroqVoiceConfig({GROQ_CRM_API_KEY:'  '}).model,'whisper-large-v3-turbo')
})

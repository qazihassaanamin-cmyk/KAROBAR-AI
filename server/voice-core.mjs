// Server-only, bounded voice requests; no audio or transcript is logged.
const MAX_JSON=3_000_000
const TYPES={'audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a','audio/mpeg':'mp3','audio/wav':'wav','audio/x-wav':'wav','audio/flac':'flac'}
const MODELS=new Set(['whisper-large-v3-turbo','whisper-large-v3'])
const rates=new Map()
function send(res,status,body){res.setHeader?.('Cache-Control','no-store');if(typeof res.status==='function')return res.status(status).json(body);res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(body))}
async function read(req){
  if(Number(req.headers['content-length'])>MAX_JSON)throw Error('too_large')
  if(req.body&&typeof req.body==='object'){if(Buffer.byteLength(JSON.stringify(req.body))>MAX_JSON)throw Error('too_large');return req.body}
  let total=0;const chunks=[];for await(const chunk of req){const b=Buffer.from(chunk);total+=b.length;if(total>MAX_JSON)throw Error('too_large');chunks.push(b)}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
export function createVoiceHandler(config,fetcher=globalThis.fetch){
  return async(req,res)=>{
    if(req.method!=='POST')return send(res,405,{error:'Use POST.'})
    const c=config(),origin=req.headers.origin,host=req.headers['x-forwarded-host']??req.headers.host,proto=req.headers['x-forwarded-proto']??'http'
    if(!origin||(!c.allowedOrigins.includes(origin)&&origin!==proto+'://'+host))return send(res,403,{error:'Origin not allowed.'})
    if(!c.key)return send(res,503,{error:'Voice AI is not configured. You can enter the details manually.'})
    const ip=String(req.socket?.remoteAddress??'anonymous'),now=Date.now()
    for(const [key,value] of rates)if(value.until<now)rates.delete(key)
    const rate=rates.get(ip)??{until:now+600000,count:0};if(rate.count>=30)return send(res,429,{error:'Too many voice requests. Try again later.'});rate.count++;rates.set(ip,rate)
    let body;try{body=await read(req)}catch(e){return send(res,e.message==='too_large'?413:400,{error:'Invalid or oversized voice request.'})}
    try{
      if(body?.mode==='transcribe'){
        const type=String(body.mime??'').split(';')[0],extension=TYPES[type]
        if(!extension||typeof body.audio!=='string'||body.audio.length>2_800_000||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.audio))return send(res,400,{error:'Choose a recording under 2 MB.'})
        const bytes=Buffer.from(body.audio,'base64');if(!bytes.length||bytes.length>2_000_000)return send(res,400,{error:'Recording is empty or too large.'})
        const form=new FormData();form.append('file',new Blob([bytes],{type}), 'voice.'+extension);form.append('model',MODELS.has(c.model)?c.model:'whisper-large-v3-turbo');form.append('response_format','json')
        if(['ur','en','pa'].includes(body.language))form.append('language',body.language)
        const result=await fetcher('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+c.key},body:form,signal:AbortSignal.timeout(25000)})
        if(!result.ok)return send(res,result.status===429?429:502,{error:'Transcription unavailable. Retry or type the request.'})
        const json=await result.json();if(typeof json.text!=='string'||!json.text.trim())return send(res,422,{error:'No speech was understood. Try again.'})
        return send(res,200,{text:json.text.slice(0,1000)})
      }
      if(body?.mode!=='interpret'||!['product','invoice'].includes(body.kind)||typeof body.text!=='string'||!body.text.trim()||body.text.length>1000||!Array.isArray(body.catalogue)||body.catalogue.length>150)return send(res,400,{error:'Invalid draft request.'})
      const catalogue=body.catalogue.filter(x=>x&&typeof x.sku==='string'&&typeof x.name==='string').map(x=>({sku:x.sku.slice(0,80),name:x.name.slice(0,120)}))
      const schema=body.kind==='product'?'{"name":"","sku":"","sellingPrice":null,"purchaseCost":null,"stock":null}':'{"items":[{"sku":"","quantity":null}]}'
      const get=await fetcher('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+(c.chatKey||c.key),'Content-Type':'application/json'},body:JSON.stringify({model:c.chatModel||'llama-3.3-70b-versatile',temperature:0,max_tokens:350,response_format:{type:'json_object'},messages:[{role:'system',content:'Extract only explicit facts from this Urdu, Punjabi, Roman Urdu or English shop request. Never invent quantities, costs, price or SKUs. For invoices use exact SKU from catalogue only; unmatched items use empty SKU. Return JSON matching '+schema+'. Prices are rupees, quantities whole units. Use null for missing numbers. No actions.'},{role:'user',content:JSON.stringify({request:body.text,catalogue})}]}),signal:AbortSignal.timeout(25000)})
      if(!get.ok)return send(res,get.status===429?429:502,{error:'AI draft unavailable. Fill in the form manually.'})
      const json=await get.json(),draft=JSON.parse(json.choices?.[0]?.message?.content??'null');if(!draft||typeof draft!=='object')return send(res,422,{error:'Could not understand the request.'})
      return send(res,200,{draft})
    }catch{return send(res,502,{error:'Voice service unavailable. You can continue manually.'})}
  }
}

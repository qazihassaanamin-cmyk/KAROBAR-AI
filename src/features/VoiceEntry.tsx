import {useEffect,useRef,useState} from 'react'
import {Mic,Square} from 'lucide-react'
import {Link} from 'react-router-dom'
import {getAllBusinessData} from '../services/database'
import {saveProductFamily} from '../services/catalogueRepository'
import {saveVoiceInvoice} from '../services/voiceDrafts'
import type {SharedBusinessData} from '../types/data'

const request=async(body:unknown)=>{
  const res=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const json=await res.json().catch(()=>null)
  if(!res.ok)throw Error(json?.error??'Voice service unavailable.')
  return json
}
const asText=(v:unknown)=>typeof v==='string'?v.slice(0,180):typeof v==='number'&&Number.isFinite(v)?String(v):''
const rupees=(v:string)=>{if(!v.trim()||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>10000000)throw Error('Enter a valid price.');return Math.round(Number(v)*100)}
export type VoiceCartLine = {variantId:string; quantity:number}
export default function VoiceEntry({fixedKind,onCart,onSaved}: {fixedKind?:'product'|'invoice';onCart?:(lines:VoiceCartLine[],businessId:string)=>Promise<void>;onSaved?:()=>void} = {}){
  const [kind,setKind]=useState<'product'|'invoice'>(fixedKind??'product'),[text,setText]=useState(''),[language,setLanguage]=useState('auto'),[busy,setBusy]=useState(false),[recording,setRecording]=useState(false),[status,setStatus]=useState(''),[data,setData]=useState<SharedBusinessData|null>(null),[saved,setSaved]=useState('')
  const [product,setProduct]=useState({name:'',sku:'',sellingPrice:'',purchaseCost:'',stock:''})
  const [customer,setCustomer]=useState(''),[lines,setLines]=useState([{variantId:'',quantity:'1'}])
  const recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<number|undefined>(undefined),active=useRef(false)
  useEffect(()=>{active.current=true;void getAllBusinessData().then(d=>{if(active.current)setData(d)});return()=>{active.current=false;window.clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop());if(recorder.current?.state==='recording')recorder.current.stop()}},[])
  const transcribe=async(blob:Blob)=>{
    if(!active.current)return;setBusy(true);setStatus('')
    try{
      if(!blob.size||blob.size>2_000_000)throw Error('Record a shorter message, under 2 MB.')
      const encoded=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob)})
      const json=await request({mode:'transcribe',mime:blob.type,audio:encoded,language})
      if(active.current&&typeof json.text==='string')setText(json.text.slice(0,1000))
    }catch(e){if(active.current)setStatus(e instanceof Error?e.message:'Could not transcribe.')}finally{if(active.current)setBusy(false)}
  }
  const stop=()=>{window.clearTimeout(timer.current);if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop());setRecording(false)}
  const start=async()=>{
    setBusy(true);setStatus('')
    try{
      if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error('Microphone not supported. Type the request instead.')
      const mic=await navigator.mediaDevices.getUserMedia({audio:true});if(!active.current){mic.getTracks().forEach(t=>t.stop());return}
      stream.current=mic;const r=new MediaRecorder(mic),chunks:Blob[]=[];recorder.current=r
      r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      r.onstop=()=>{mic.getTracks().forEach(t=>t.stop());if(active.current){setRecording(false);void transcribe(new Blob(chunks,{type:r.mimeType}))}}
      r.start();setRecording(true);timer.current=window.setTimeout(stop,30000)
    }catch(e){stream.current?.getTracks().forEach(t=>t.stop());setStatus(e instanceof Error?e.message:'Microphone unavailable.')}finally{setBusy(false)}
  }
  const interpret=async()=>{
    setBusy(true);setStatus('');setSaved('')
    try{
      const d=await getAllBusinessData();setData(d)
      const catalogue=(d.productVariants??[]).filter(v=>v.active).slice(0,150).map(v=>({sku:v.sku,name:d.products.find(p=>p.id===v.productId)?.name+' '+v.displayName}))
      const {draft}=await request({mode:'interpret',kind,text,catalogue:kind==='invoice'?catalogue:[]})
      if(kind==='product')setProduct({name:asText(draft.name),sku:asText(draft.sku),sellingPrice:asText(draft.sellingPrice),purchaseCost:asText(draft.purchaseCost),stock:asText(draft.stock)})
      else setLines(Array.isArray(draft.items)&&draft.items.length?draft.items.slice(0,30).map((l: {sku?:unknown;quantity?:unknown})=>({variantId:d.productVariants?.find(v=>v.sku===l.sku)?.id??'',quantity:asText(l.quantity)})):[{variantId:'',quantity:''}])
      setStatus('Check every field before saving.')
    }catch(e){setStatus(e instanceof Error?e.message:'Could not prepare draft.')}finally{setBusy(false)}
  }
  const variants=data?.productVariants?.filter(v=>v.active)??[]
  const save=async()=>{
    if(!data||busy)return;setBusy(true);setStatus('');setSaved('')
    try{
      if(onCart){await onCart(lines.map(l=>({variantId:l.variantId,quantity:Number(l.quantity)})),data.businessProfiles[0].id);return}
      if(!window.confirm(kind==='product'?'Save this product and opening stock?':'Save this unpaid draft invoice? Stock and money will not change.'))return
      if(kind==='product'){
        const current=await getAllBusinessData();if(current.businessProfiles[0]?.id!==data.businessProfiles[0]?.id)throw Error('The business changed. Start again.')
        if(!product.name.trim()||!product.sku.trim()||!product.stock.trim()||!Number.isSafeInteger(Number(product.stock))||Number(product.stock)<0||Number(product.stock)>1000000)throw Error('Enter a name, SKU and whole opening stock.')
        const p=await saveProductFamily({name:product.name,variants:[{displayName:'Default',attributes:{},sku:product.sku,sellingPriceMinor:rupees(product.sellingPrice),purchaseCostMinor:rupees(product.purchaseCost),initialStock:Number(product.stock),packagingCostMinor:0,deliveryCostMinor:0,otherVariableCostMinor:0,reorderLevel:0}]})
        setSaved('/catalogue?q='+encodeURIComponent(p.sku));setStatus('Product saved.');setProduct({name:'',sku:'',sellingPrice:'',purchaseCost:'',stock:''})
      }else{
        const invoice=await saveVoiceInvoice(customer,lines.map(l=>({variantId:l.variantId,quantity:Number(l.quantity),unitPriceMinor:variants.find(v=>v.id===l.variantId)?.sellingPriceMinor??-1})),true,data.businessProfiles[0].id)
        setSaved('/sales-inventory?tab=invoices&q='+encodeURIComponent(invoice.invoiceNumber));setStatus('Draft invoice saved. Review and issue it in Sales & Inventory.');setLines([{variantId:'',quantity:'1'}])
      }
      setData(await getAllBusinessData());onSaved?.()
    }catch(e){setStatus(e instanceof Error?e.message:'Could not save.')}finally{setBusy(false)}
  }
  return <section className="voice-entry">{!fixedKind&&<><h3>Speak to KAROBAR</h3><label>What to create<select value={kind} disabled={busy||recording} onChange={e=>{setKind(e.target.value==='invoice'?'invoice':'product');setSaved('');setStatus('')}}><option value="product">Product</option><option value="invoice">Invoice draft</option></select></label></>}<label>Language<select value={language} onChange={e=>setLanguage(e.target.value)}><option value="auto">Auto</option><option value="ur">Urdu</option><option value="pa">Punjabi</option><option value="en">English</option></select></label>
    <button type="button" className="secondary-button" disabled={busy} onClick={()=>recording?stop():void start()}>{recording?<Square size={16}/>:<Mic size={16}/>} {recording?'Stop recording':'Record voice'}</button><small>Speak for up to 30 seconds. Audio goes to Groq. You can type instead.</small>
    <label>Voice transcript or typed request<textarea value={text} maxLength={1000} onChange={e=>setText(e.target.value)} placeholder={kind==='product'?'Add tea SKU TEA-01, cost 300, sell 350, stock 10':onCart?'Two bags of atta and one milk':'Make invoice for two packs of atta'}/></label><button className="secondary-button" disabled={busy||recording||!text.trim()} onClick={()=>void interpret()}>{busy?'Working…':'Prepare from request'}</button>
    {kind==='product'?<div className="voice-fields">{([['name','Product name'],['sku','SKU'],['sellingPrice','Sale price (Rs)'],['purchaseCost','Purchase cost (Rs)'],['stock','Opening stock']] as const).map(([key,label])=><label key={key}>{label}<input value={product[key]} type={key==='name'||key==='sku'?'text':'number'} min="0" onChange={e=>setProduct({...product,[key]:e.target.value})}/></label>)}</div>:<>{!onCart&&<label>Customer<select value={customer} onChange={e=>setCustomer(e.target.value)}><option value="">Choose customer</option>{data?.customers.map(c=><option key={c.id} value={c.id}>{c.displayName}</option>)}</select></label>}{lines.map((line,i)=><div className="voice-fields" key={i}><label>Item<select value={line.variantId} onChange={e=>setLines(lines.map((l,j)=>j===i?{...l,variantId:e.target.value}:l))}><option value="">Select item</option>{variants.map(v=><option key={v.id} value={v.id}>{v.sku} · {data?.products.find(p=>p.id===v.productId)?.name} · Rs {v.sellingPriceMinor/100}</option>)}</select></label><label>Quantity<input type="number" min="1" value={line.quantity} onChange={e=>setLines(lines.map((l,j)=>j===i?{...l,quantity:e.target.value}:l))}/></label><button className="text-button" disabled={lines.length===1} onClick={()=>setLines(lines.filter((_,j)=>i!==j))}>Remove</button></div>)}<button className="secondary-button" disabled={lines.length>=30} onClick={()=>setLines([...lines,{variantId:'',quantity:'1'}])}>Add item</button><strong>Total Rs {(lines.reduce((sum,l)=>sum+(variants.find(v=>v.id===l.variantId)?.sellingPriceMinor??0)*(Number(l.quantity)||0),0)/100).toLocaleString('en-PK')}</strong></>}
    <button type="button" className="button-primary" disabled={busy||recording||!data} onClick={()=>void save()}>{onCart?'Add to cart':kind==='product'?'Confirm & save product':'Confirm & save invoice draft'}</button>{status&&<p role="status">{status}</p>}{saved&&<Link to={saved}>Open saved record</Link>}
  </section>
}

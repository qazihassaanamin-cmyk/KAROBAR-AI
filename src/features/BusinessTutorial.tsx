import { useEffect,useMemo,useState } from 'react'
import { getAllBusinessData } from '../services/database'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react'

type TutorialStep = {
  path: string
  title: string
  why: string
  exercise: string
  keywords: string[]
}

const steps: TutorialStep[] = [
  {path:'/',title:'Welcome and choose your shop',why:'A demo shop is safe practice. A real shop starts empty, with no fake sales or balances.',exercise:'In the startup choices, select Learn with a demo shop or Start my business. Skip for real work only after you understand the difference.',keywords:['startup','welcome','demo','real shop']},
  {path:'/',title:'Read Shop Overview',why:'This page gives a quick view of sales, profit, stock and attention items.',exercise:'Look at the sales and profit cards. Change the date range and compare today with the wider period.',keywords:['overview','sales','profit','dashboard']},
  {path:'/catalogue',title:'Add and manage products',why:'Correct names, SKUs, prices and opening stock keep every later report trustworthy.',exercise:'Open Catalogue. Add one practice product only. Check its SKU and selling price. Edit or delete it without affecting another record.',keywords:['catalogue','product','stock','sku']},
  {path:'/purchases',title:'Buy stock and receive goods',why:'Purchases update stock and supplier balances only when a goods receipt is posted.',exercise:'Create a purchase order. Review pending incoming stock, then receive it. Compare on-hand stock before and after.',keywords:['purchase','supplier','receive','stock']},
  {path:'/pos',title:'Post a POS sale',why:'A posted sale updates the order, invoice, stock and payment once. It should not be posted twice.',exercise:'Search for a product or manually enter a barcode. Add it to the cart, choose Cash, and post the sale. Open and close the receipt.',keywords:['pos','sale','cash','receipt']},
  {path:'/pos',title:'Use voice or keyboard safely',why:'AI can prepare a request, but you must review every item, quantity and price before saving.',exercise:'Use Speak to sell or type a request. Cancel it first; then prepare a draft and confirm only after checking the fields.',keywords:['voice','draft','cancel','confirm']},
  {path:'/sales-inventory',title:'Check sales and inventory',why:'This page links orders, customers, stock movements and invoice history.',exercise:'Open the last sale. Confirm the item quantity, stock movement and invoice status agree.',keywords:['sales','inventory','invoice','movement']},
  {path:'/khata',title:'Record customers and payments',why:'Khata tracks who owes the shop and which supplier bills are unpaid.',exercise:'Open a customer ledger. Record a fictional payment or leave it unchanged. Check the outstanding balance.',keywords:['khata','customer','supplier','udhaar','payment']},
  {path:'/documents',title:'Attach receipts and bills',why:'A document should support a record; it must not create the same expense twice.',exercise:'Open Practice files. Download a PDF, preview it, and attach it to the matching record. No real data is needed.',keywords:['document','receipt','bill','pdf']},
  {path:'/settlements',title:'Download clothing practice settlements',why:'Courier and bank files show how reported and received money can differ.',exercise:'Download both Practice Excel files. Import the courier file, then the bank file. Reimport once to confirm duplicates are rejected.',keywords:['settlement','courier','bank','excel']},
  {path:'/settlements',title:'Understand settlement discrepancies',why:'A shortfall may be courier deduction or missing bank credit. The order, amount and next step should be clear.',exercise:'Run automatic matching. Open Review discrepancies. Check COD-2 and COD-3 amounts and read the explanation.',keywords:['discrepancy','shortfall','deduction','review']},
  {path:'/cash-flow',title:'Plan cash flow',why:'Forecasting helps a shop plan for bills and delayed customer payments.',exercise:'Open Cash Flow Radar. Change a scenario only as a practice; saved records must stay unchanged.',keywords:['cash','forecast','runway','bill']},
  {path:'/profitability',title:'Check profit and margin',why:'Profit uses sales, costs and recorded expenses. Missing costs should be identified, not guessed.',exercise:'Open Profitability. Compare a product’s contribution with its margin. Change a what-if value and reset it.',keywords:['profit','margin','cost','contribution']},
  {path:'/analytics',title:'Read trends and top products',why:'Analytics reveals best sellers, declining products and customer groups.',exercise:'Set a date range and identify the top product. Compare it with the same period in the overview.',keywords:['analytics','trend','top product','buyer']},
  {path:'/exports',title:'Export reports and a backup',why:'Local exports protect data and allow review outside the browser. Keep the downloaded file safely.',exercise:'Choose a report and date range. Export CSV or Excel, then verify totals against the screen.',keywords:['export','csv','xlsx','download']},
  {path:'/',title:'Restore, reset and start over',why:'Restore can replace the shop, and reset clears changes. A backup must download before destructive actions.',exercise:'Open Manage this workspace. Review Export backup, Restore backup, Reset demo and Start over. Cancel before making a change.',keywords:['backup','restore','reset','start over']},
  {path:'/karobar-score',title:'Review shop health',why:'The score points to missing or weak records. It is guidance, not an official credit rating.',exercise:'Review every unavailable or weak category. Complete one practical record and reopen the score.',keywords:['score','health','readiness','records']},
]

export default function BusinessTutorial({ onClose }: { onClose: () => void }) {
  const navigate=useNavigate()
  const location=useLocation()
  const [workspaceId,setWorkspaceId]=useState('general')
  const progressKey=useMemo(()=>`karobar-tutorial-progress:${workspaceId}`,[workspaceId])
  const [index,setIndex]=useState(0)
  const [completed,setCompleted]=useState<number[]>([])
  const [paused,setPaused]=useState(false)
  const [listOpen,setListOpen]=useState(false)
  const [demoKind,setDemoKind]=useState<'kiryana'|'clothing'|'other'>('other')
  useEffect(()=>{let active=true;void getAllBusinessData().then(data=>{if(active){const profile=data.businessProfiles[0];const id=profile?.id||'blank';setWorkspaceId(id);setDemoKind(id==='business-kiryana-demo'?'kiryana':id==='business-tutorial'?'clothing':'other')}}).catch(()=>{});return()=>{active=false}},[])
  useEffect(()=>{
    let active=true
    queueMicrotask(()=>{
      if(!active)return
      try{
        const saved=JSON.parse(localStorage.getItem(progressKey)||'{}')
        const savedIndex=Number(saved.index)
        const activeIndex=Number(localStorage.getItem('karobar-tutorial-active-index'))
        const restoredIndex=Number.isInteger(activeIndex)&&activeIndex>=0&&activeIndex<steps.length
          ?activeIndex
          :(Number.isInteger(savedIndex)&&savedIndex>=0&&savedIndex<steps.length?savedIndex:0)
        setIndex(restoredIndex)
        setCompleted(Array.isArray(saved.completed)?saved.completed.filter((value:number)=>Number.isInteger(value)&&value>=0&&value<steps.length):[])
        setPaused(saved.paused===true)
      }catch{
        setIndex(0);setCompleted([]);setPaused(false)
      }
    })
    return()=>{active=false}
  },[progressKey])
  useEffect(()=>{
    try{localStorage.setItem(progressKey,JSON.stringify({index,completed,paused,updatedAt:new Date().toISOString()}));localStorage.setItem('karobar-tutorial-step',String(index))}catch{/* optional */}
  },[progressKey,index,completed,paused])
  const step=steps[index]
  const tailoredExercise=useMemo(()=>{
    if(demoKind==='kiryana'&&step.path==='/pos')return 'For this Kiryana demo, search for KIR-ATTA. Add one bag, choose Cash, post the sale and open the receipt.'
    if(demoKind==='clothing'&&step.path==='/settlements')return 'For this Clothing demo, download the Practice courier Excel and Practice bank Excel, import them in that order, then run matching.'
    return step.exercise
  },[demoKind,step])
  const move=(next:number,openPage=true)=>{
    setPaused(false)
    setIndex(next)
    void getAllBusinessData().then((data)=>{
      const activeId=data.businessProfiles[0]?.id||workspaceId||'general'
      try{
        localStorage.setItem(`karobar-tutorial-progress:${activeId}`,JSON.stringify({index:next,completed,paused:false,updatedAt:new Date().toISOString()}))
      }catch{/* progress storage is optional */}
    }).catch(()=>{})
    try{
      localStorage.setItem('karobar-tutorial-step',String(next))
      localStorage.setItem('karobar-tutorial-active-index',String(next))
      localStorage.setItem(progressKey,JSON.stringify({index:next,completed,paused:false,updatedAt:new Date().toISOString()}))
    }catch{/* progress storage is optional */}
    if(openPage)navigate(steps[next].path)
  }
  const completeAndContinue=()=>{
    setCompleted(current=>current.includes(index)?current:[...current,index])
    if(index===steps.length-1){setPaused(false);return}
    move(index+1)
  }
  const restart=()=>{
    setCompleted([]);setIndex(0);setPaused(false);try{localStorage.setItem('karobar-tutorial-active-index','0');localStorage.setItem('karobar-tutorial-step','0')}catch{/* optional */};navigate(steps[0].path)
  }
  return <section className="tutorial-panel" aria-label="Shop tutorial">
    <div className="tutorial-heading"><BookOpen size={19}/><strong>Learn KAROBAR · {index + 1} / {steps.length}</strong><span className="tutorial-progress-label">{completed.length} completed</span><button className="icon-button" type="button" onClick={()=>{setPaused(true);onClose()}} aria-label="Pause and close tutorial"><X size={18}/></button></div>
    <progress max={steps.length} value={index + 1} aria-label="Tutorial progress"/>
    <div className="tutorial-section-picker"><button type="button" className="secondary-button" aria-expanded={listOpen} onClick={()=>setListOpen(value=>!value)}>Choose a section</button>{listOpen&&<nav aria-label="Tutorial sections">{steps.map((item,position)=><button type="button" key={item.title} onClick={()=>{move(position);setListOpen(false)}}><span>{position+1}. {item.title}</span>{completed.includes(position)&&<strong>Done</strong>}</button>)}</nav>}</div>
    <h2>{step.title}</h2><p><strong>Why it matters:</strong> {step.why}</p><p><strong>Try this:</strong> {tailoredExercise}</p>{location.pathname!==step.path&&<p className="tutorial-navigation-note">Open the linked page to complete this exercise.</p>}
    {paused&&<p className="tutorial-paused" role="status">Paused. Your place is saved on this device.</p>}
    <div className="tutorial-actions">
      <button type="button" className="secondary-button" disabled={!index} onClick={() => move(index - 1)}><ChevronLeft size={15}/>Back</button>
      <NavLink className="button-primary" to={step.path}>Open page</NavLink>
      <button type="button" className="secondary-button" onClick={() => window.dispatchEvent(new CustomEvent('karobar:open-assistant', { detail: { question: `Explain ${step.title} in simple English. Why does it matter and what should I do step by step?` } }))}>Ask AI</button>
      <button type="button" className="secondary-button" onClick={()=>setPaused(true)}>Pause</button>
      <button type="button" className="secondary-button" onClick={()=>{setCompleted(Array.from({length:steps.length},(_,position)=>position));setIndex(steps.length-1);setPaused(false);try{localStorage.setItem('karobar-tutorial-active-index',String(steps.length-1))}catch{/* optional */};onClose()}}>Skip tutorial</button>
      <button type="button" className="secondary-button" onClick={restart}>Restart</button>
      <button type="button" className="button-primary" onClick={completeAndContinue}>{index===steps.length-1?'Finish tutorial':completed.includes(index)?'Next section':'Mark done & next'}<ChevronRight size={15}/></button>
    </div>
  </section>
}

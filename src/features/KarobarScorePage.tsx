import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, CircleHelp, ShieldAlert, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { calculateReadinessScore, type ReadinessComponent } from '../domain/readinessScore'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData } from '../services/database'
import type { SharedBusinessData } from '../types/data'

const labels={settlement:'Courier payments',cashReserve:'Cash available',profitability:'Profit',receivables:'Money owed to you',recordCompleteness:'Business records'}
const links={settlement:'/settlements',cashReserve:'/cash-flow',profitability:'/profitability',receivables:'/khata',recordCompleteness:'/reconciliation'}
const nextSteps={settlement:'Match courier and bank payments.',cashReserve:'Keep enough cash for upcoming bills.',profitability:'Check prices and product costs.',receivables:'Collect unpaid customer bills.',recordCompleteness:'Add missing sales, bills and payments.'}
const statuses={strong:'Good',developing:'Can improve',needs_attention:'Needs attention',unavailable:'No data'}
const colors={strong:'#07835f',developing:'#b7790c',needs_attention:'#c2413b',unavailable:'#a0aec0'}
function ScoreCard({item}:{item:ReadinessComponent}){
 const color=colors[item.status]
 return <article className="score-detail-card"><div className="score-detail-title"><strong>{labels[item.id]}</strong><span style={{color}}>{statuses[item.status]}</span></div><div className="score-detail-number">{item.score===null?'—':Math.round(item.score)}<small> / 100</small></div><div className="score-progress" role="img" aria-label={item.score===null?'No data':Math.round(item.score)+' out of 100'}><span style={{width:(item.score??0)+'%',background:color}}/></div><p>{nextSteps[item.id]}</p><Link className="text-button" to={links[item.id]}>Open records <ArrowRight size={15}/></Link><details><summary>How it is scored</summary><p>{item.explanation}</p>{item.evidence.map((e,i)=><p key={i}>{e}</p>)}<small>Weight: {item.weight}% · {item.appliedWeightPercent===null?'Not included':item.appliedWeightPercent.toFixed(1)+'% applied'}</small></details></article>
}
export default function KarobarScorePage(){
 const [data,setData]=useState<SharedBusinessData|null>(null),[error,setError]=useState('')
 useEffect(()=>{let active=true;const refresh=()=>void getAllBusinessData().then(d=>{if(active){setData(d);setError('')}}).catch(()=>{if(active)setError('Could not read records. Try again.')});refresh();window.addEventListener(BUSINESS_DATA_UPDATED_EVENT,refresh);return()=>{active=false;window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT,refresh)}},[])
 const result=useMemo(()=>data?calculateReadinessScore(data):null,[data])
 if(!result||error)return <div className="page-content score-page"><h1>Karobar Score</h1><p role={error?'alert':'status'}>{error||'Checking your shop…'}</p></div>
 const good=result.components.filter(c=>c.status==='strong').length,missing=result.components.filter(c=>c.score===null).length
 const attention=result.components.filter(c=>c.score!==null&&c.score<75).sort((a,b)=>(a.score??0)-(b.score??0))
 const score=result.score, color=score===null?'#a0aec0':score>=75?'#07835f':score>=50?'#b7790c':'#c2413b'
 return <div className="page-content score-page"><div className="page-heading"><div><h1>Karobar Score</h1><p className="page-description">How healthy is your shop?</p></div><button className="secondary-button" onClick={()=>window.dispatchEvent(new CustomEvent('karobar:open-assistant',{detail:{question:'Explain my shop score and what I should do next in simple English.'}}))}><Sparkles size={16}/>Ask AI</button></div>
 <div className="score-overview"><section className="score-summary"><div className="score-ring" style={{background:'conic-gradient('+color+' '+(score??0)+'%, #e5eaf2 0)'}} role="img" aria-label={score===null?'Not enough data':score+' out of 100'}><div><strong>{score??'—'}</strong><span>out of 100</span></div></div><div><h2>{score===null?'Not enough data':score>=75?'Doing well':score>=50?'Room to improve':'Needs attention'}</h2><p>{result.validCategoryCount} of 5 areas checked</p><div className="score-key"><span><CheckCircle2 size={16} color="#07835f"/>{good} good</span><span><ShieldAlert size={16} color="#c2413b"/>{attention.length} to improve</span><span><CircleHelp size={16}/>{missing} no data</span></div></div></section><section className="score-next"><h2>What to do next</h2>{attention.length?attention.slice(0,2).map(c=><Link key={c.id} to={links[c.id]}><span><strong>{labels[c.id]}</strong><small>{nextSteps[c.id]}</small></span><ArrowRight size={17}/></Link>):<p>{missing?'Add missing records to see more.':'Keep your records up to date.'}</p>}{missing>0&&<Link to="/reconciliation"><span><strong>Check missing records</strong></span><ArrowRight size={17}/></Link>}</section></div>
 <div className="score-card-list">{result.components.map(item=><ScoreCard key={item.id} item={item}/>)}</div>
 <details className="score-method"><summary>About this score</summary><p>Only available areas count. At least {result.requiredCategoryCount} areas are needed. Missing data is not a zero. The original weights are unchanged; available weights are scaled to 100%. This is not a credit score or loan assessment.</p><small>Method: {result.methodologyVersion}</small></details></div>
}

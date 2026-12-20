import { useEffect, useRef, useState } from 'react'
import { Mic, X } from 'lucide-react'
import VoiceEntry, { type VoiceCartLine } from './VoiceEntry'
export default function VoiceAction({kind,label,onCart,onSaved,disabled}: {kind:'product'|'invoice';label:string;onCart?:(lines:VoiceCartLine[],businessId:string)=>Promise<void>;onSaved?:()=>void;disabled?:boolean}){
  const [open,setOpen]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const close=()=>{dialog.current?.close();setOpen(false);trigger.current?.focus()}
  useEffect(()=>{if(open)dialog.current?.showModal()},[open])
  return <><button ref={trigger} type="button" className="secondary-button voice-action-button" disabled={disabled} onClick={()=>setOpen(true)}><Mic size={17}/>{label}</button>{open&&<dialog ref={dialog} className="voice-action-dialog" onCancel={e=>{e.preventDefault();close()}} aria-label={label}><div className="voice-action-heading"><h2>{label}</h2><button type="button" className="icon-button" aria-label="Close voice" onClick={close}><X size={20}/></button></div><VoiceEntry fixedKind={kind} onSaved={onSaved} onCart={onCart?async(lines,id)=>{await onCart(lines,id);close()}:undefined}/></dialog>}</>
}

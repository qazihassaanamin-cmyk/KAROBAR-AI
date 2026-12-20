import { useEffect, useRef, useState } from 'react'
import type { IScannerControls } from '@zxing/browser'
import { Camera, X } from 'lucide-react'

export default function BarcodeScanner({onScan,onClose}:{onScan:(code:string)=>void;onClose:()=>void}){
  const video=useRef<HTMLVideoElement>(null)
  const controls=useRef<IScannerControls|null>(null)
  const active=useRef(false)
  const [code,setCode]=useState(''),[status,setStatus]=useState(''),[starting,setStarting]=useState(false),[running,setRunning]=useState(false)
  useEffect(()=>{active.current=true;return()=>{active.current=false;controls.current?.stop()}},[])
  const accept=(value:string)=>{if(!value.trim())return;controls.current?.stop();onScan(value.trim());onClose()}
  const start=async()=>{
    if(starting||controls.current)return
    setStarting(true);setStatus('')
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera needs HTTPS and a supported browser.')
      const {BrowserMultiFormatReader}=await import('@zxing/browser')
      if(!active.current||!video.current)return
      let found=false
      const session=await new BrowserMultiFormatReader().decodeFromConstraints({video:{facingMode:{ideal:'environment'}},audio:false},video.current,(result,_error,scanner)=>{
        if(result&&!found&&active.current){found=true;scanner.stop();accept(result.getText())}
      })
      if(!active.current||found)session.stop();else {controls.current=session;setRunning(true)}
    }catch{if(active.current)setStatus('Camera could not open. Allow camera access or enter the barcode below.')}
    finally{if(active.current)setStarting(false)}
  }
  return <section className="overview-panel barcode-scanner" aria-label="Barcode scanner"><div className="tutorial-heading"><Camera size={19}/><strong>Scan barcode</strong><button className="icon-button" onClick={onClose} aria-label="Close scanner"><X size={18}/></button></div>
    <video ref={video} muted playsInline autoPlay aria-label="Camera preview"/>
    <button className="secondary-button" type="button" disabled={starting||running} onClick={()=>void start()}>{starting?'Opening camera…':running?'Camera on':'Start camera'}</button>
    <form onSubmit={e=>{e.preventDefault();accept(code)}}><label>Barcode<input value={code} onChange={e=>setCode(e.target.value)} placeholder="Type or scan with a USB reader" autoFocus/></label><button className="button-primary" disabled={!code.trim()}>Find item</button></form>
    {status&&<p role="status">{status}</p>}
  </section>
}

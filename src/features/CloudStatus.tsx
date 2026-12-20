import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Cloud, CloudOff, CheckCircle2 } from 'lucide-react'
import { cloud, cloudConfigured, CLOUD_PREF_EVENT, CLOUD_STATUS_EVENT, fingerprintBackup, getAutoBusiness, getCloudStatus, getMarker, isCloudSaving, pushCloudBackup, setAutoBusiness, setCloudStatus } from '../services/cloudBackup'
import { BUSINESS_DATA_UPDATED_EVENT,getAllBusinessData } from '../services/database'

/** Opt-in background backup. No automatic restoration or multi-device merging. */
export default function CloudStatus(){
 const [status,setStatus]=useState(getCloudStatus)
 useEffect(()=>{
  if(!cloud)return
  let active=true,userId:string|null=null,timer:number|undefined
  const schedule=(delay=2200)=>{window.clearTimeout(timer);timer=window.setTimeout(()=>void save(),delay)}
  const save=async()=>{
   if(!active||!userId)return
   const id=userId, opted=getAutoBusiness(id)
   if(!opted){if(getCloudStatus()!=='paused')setCloudStatus('off');return}
   if(isCloudSaving()){schedule();return}
   try{
    const data=await getAllBusinessData()
    if(!active||userId!==id||getAutoBusiness(id)!==opted)return
    if(data.businessProfiles[0]?.id!==opted||data.businessProfiles[0]?.provenance==='demo'){setCloudStatus('off');return}
    const marker=getMarker(id)
    if(marker?.businessId!==opted||!marker.fingerprint){setAutoBusiness(id,null);setCloudStatus('paused');return}
    const hash=await fingerprintBackup(data)
    if(!active||userId!==id||getAutoBusiness(id)!==opted)return
    if(hash===marker.fingerprint){setCloudStatus('saved');return}
    if(isCloudSaving()){schedule();return}
    setCloudStatus('saving')
    await pushCloudBackup(id,data)
    if(active&&userId===id)schedule()
   }catch{
    if(!active||userId!==id)return
    // Do not retry conflicts or errors indefinitely; manual save/restore is always available.
    try{setAutoBusiness(id,null)}catch{/* blocked storage */}
    setCloudStatus('paused')
   }
  }
  const onChange=()=>schedule()
  const updateStatus=()=>setStatus(getCloudStatus())
  const auth=cloud.auth.onAuthStateChange((_event,session)=>{userId=session?.user.id??null;window.clearTimeout(timer);if(userId)schedule(300);else setCloudStatus('off')})
  window.addEventListener(BUSINESS_DATA_UPDATED_EVENT,onChange)
  window.addEventListener(CLOUD_PREF_EVENT,onChange)
  window.addEventListener(CLOUD_STATUS_EVENT,updateStatus)
  return()=>{active=false;window.clearTimeout(timer);auth.data.subscription.unsubscribe();window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT,onChange);window.removeEventListener(CLOUD_PREF_EVENT,onChange);window.removeEventListener(CLOUD_STATUS_EVENT,updateStatus)}
 },[])
 if(!cloudConfigured)return <div className="topbar-status"><span className="status-indicator"/>Saved on this device</div>
 const label=status==='saving'?'Saving backup…':status==='waiting'?'Backup on':status==='saved'?'Cloud backup saved':status==='paused'?'Backup paused':'Cloud backup'
 const Icon=status==='saved'?CheckCircle2:status==='paused'?CloudOff:Cloud
 return <NavLink className={'topbar-status cloud-status '+status} to="/cloud" title={label}><Icon size={15}/><span>{label}</span></NavLink>
}

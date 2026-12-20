import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Cloud, ShieldCheck, Download, Upload, RefreshCw, LogOut } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { cloud, cloudConfigured, cloudInfo, pushCloudBackup, pullCloudBackup, saveMarker, getMarker, fingerprintBackup, getAutoBusiness, setAutoBusiness, setCloudStatus, getCloudStatus, CLOUD_STATUS_EVENT, CLOUD_PREF_EVENT, isCloudSaving } from '../services/cloudBackup'
import { downloadBackup } from '../services/backup'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData, replaceAllBusinessData } from '../services/database'
import type { SharedBusinessData } from '../types/data'

export default function CloudBackupPage(){
  const [user,setUser]=useState<User|null>(null)
  const [authReady,setAuthReady]=useState(!cloudConfigured)
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
  const [create,setCreate]=useState(false)
  const [remote,setRemote]=useState<{revision:number;updated_at:string}|null>(null)
  const [remoteError,setRemoteError]=useState('')
  const [local,setLocal]=useState<SharedBusinessData|null>(null)
  const [backupStatus,setBackupStatus]=useState(getCloudStatus)
  const [auto,setAuto]=useState(false)
  useEffect(()=>{
    let active=true
    const refresh=()=>void getAllBusinessData().then(data=>{if(active)setLocal(data)}).catch(()=>{if(active)setStatus('Could not read this shop.')})
    refresh()
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT,refresh)
    const auth=cloud?.auth.onAuthStateChange((_event,session)=>{setUser(session?.user??null);setAuthReady(true)})
    return()=>{active=false;auth?.data.subscription.unsubscribe();window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT,refresh)}
  },[])
  const userId=user?.id
  useEffect(()=>{
    let active=true
    const refresh=()=>{
      setBackupStatus(getCloudStatus())
      setAuto(Boolean(userId&&getAutoBusiness(userId)))
      if(userId)void cloudInfo(userId).then(r=>{if(active){setRemote(r);setRemoteError('')}}).catch(e=>{if(active){setRemote(null);setRemoteError(e instanceof Error?e.message:'Could not check your cloud copy.')}})
      else {setRemote(null);setRemoteError('')}
    }
    refresh()
    const onStatus=()=>{setBackupStatus(getCloudStatus());if(getCloudStatus()==='saved')refresh()}
    window.addEventListener(CLOUD_STATUS_EVENT,onStatus)
    window.addEventListener(CLOUD_PREF_EVENT,refresh)
    return()=>{active=false;window.removeEventListener(CLOUD_STATUS_EVENT,onStatus);window.removeEventListener(CLOUD_PREF_EVENT,refresh)}
  },[userId])
  const run=async(action:()=>Promise<void>)=>{if(busy)return;setBusy(true);setStatus('');try{await action()}catch(e){setStatus(e instanceof Error?e.message:'Could not complete cloud action.')}finally{setBusy(false)}}
  const signIn=()=>void run(async()=>{
    if(!cloud)return
    const result=create?await cloud.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+'/cloud'}}):await cloud.auth.signInWithPassword({email,password})
    if(result.error)throw Error(result.error.message)
    setPassword('')
    setStatus(create&&!result.data.session?'Check your email to confirm your account.':'Signed in.')
  })
  const business=local?.businessProfiles[0]
  const realBusiness=Boolean(business&&business.provenance!=='demo')
  const marker=userId?getMarker(userId):null
  const canEnable=Boolean(realBusiness&&remote&&marker?.businessId===business?.id&&marker?.revision===remote.revision&&marker?.fingerprint)
  const working=busy||backupStatus==='saving'
  const refresh=async()=>{if(!userId)return;setRemote(await cloudInfo(userId));setRemoteError('')}
  return <div className="page-content cloud-page"><div className="page-heading"><div><h1>Cloud backup</h1><p className="page-description">Keep a private copy of your shop and open it on another device.</p></div><NavLink className="secondary-button" to="/">Back to shop</NavLink></div>
    <div className="cloud-summary"><section className="overview-panel"><div className="cloud-card-icon"><ShieldCheck size={20}/></div><h2>This device</h2><strong>{business?realBusiness?'Business saved here':'Demo business':'No business yet'}</strong><p>{realBusiness?'Your shop works even without internet.':'Demo records stay on this device.'}</p></section><section className="overview-panel"><div className="cloud-card-icon"><Cloud size={20}/></div><h2>Cloud copy</h2><strong>{!cloudConfigured?'Not connected':remoteError?'Needs attention':remote?'Saved':user?'Not saved yet':'Sign in to start'}</strong><p>{remote?'Last saved '+new Date(remote.updated_at).toLocaleString():'Only your account can open your copy.'}</p></section></div>
    {!cloudConfigured?<section className="overview-panel"><h2>Cloud is not set up</h2><p>Your shop still works here. Ask your administrator to connect Supabase.</p></section>:!authReady?<section className="overview-panel" role="status">Checking your account…</section>:!user?<section className="overview-panel cloud-auth"><h2>{create?'Create your account':'Sign in to your account'}</h2><form className="onboarding-form" onSubmit={e=>{e.preventDefault();signIn()}}><label>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input required type="password" minLength={create?8:undefined} autoComplete={create?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="button-primary" type="submit" disabled={busy||!email||!password}>{create?'Create account':'Sign in'}</button><button className="secondary-button" type="button" disabled={busy} onClick={()=>{setCreate(!create);setStatus('')}}>{create?'Already have an account? Sign in':'New here? Create account'}</button></form></section>:<section className="overview-panel cloud-actions"><div className="cloud-account"><div><h2>Your account</h2><p>{user.email}</p></div><button className="secondary-button" disabled={working} onClick={()=>void run(async()=>{if(!cloud)return;setAutoBusiness(user.id,null);setCloudStatus('off');const {error}=await cloud.auth.signOut();if(error)throw Error('Could not sign out.');setRemote(null);setStatus('Signed out.')})}><LogOut size={16}/> Sign out</button></div>
    {remoteError&&<div className="data-status" role="alert">{remoteError}</div>}
    <div className="cloud-action-grid"><div><h3>Save your shop</h3><p>Save records and documents to your private account.</p><button className="button-primary" disabled={working||!realBusiness||!!remoteError} onClick={()=>void run(async()=>{if(!window.confirm('Save your business and documents to your private cloud account?'))return;await pushCloudBackup(user.id,await getAllBusinessData());await refresh();setStatus('Cloud backup saved.')})}><Upload size={16}/> Save to cloud</button>{!realBusiness&&<p>Create a real business to save it.</p>}</div><div><h3>Open your saved shop</h3><p>Replace this device’s records with your saved cloud copy.</p><button className="secondary-button" disabled={working||!remote} onClick={()=>void run(async()=>{if(isCloudSaving())throw Error('Wait for the current backup to finish.');if(!window.confirm('Replace this shop with the cloud copy? A backup of this device will download first.'))return;setAutoBusiness(user.id,null);setCloudStatus('off');const before=await getAllBusinessData();const beforeHash=await fingerprintBackup(before);const result=await pullCloudBackup(user.id);const current=await getAllBusinessData();if(await fingerprintBackup(current)!==beforeHash)throw Error('This shop changed while loading. Try restoring again.');if(current.businessProfiles.length)downloadBackup(current);await replaceAllBusinessData(result.data);saveMarker(user.id,result.data.businessProfiles[0].id,result.revision,await fingerprintBackup(await getAllBusinessData()));await refresh();setStatus('Cloud backup restored.')})}><Download size={16}/> Restore cloud copy</button></div></div>
    <div className="cloud-auto"><div><h3>Automatic backup</h3><p>{backupStatus==='paused'?'Backup paused. Check the cloud copy before saving again.':auto?'Changes are backed up while this shop is open and online.':'Save once, then turn on automatic backup.'}</p></div><button className="secondary-button" disabled={working||(!auto&&!canEnable)} onClick={()=>void run(async()=>{if(auto){setAutoBusiness(user.id,null);setCloudStatus('off');setAuto(false);return}const data=await getAllBusinessData();const profile=data.businessProfiles[0];const latest=await cloudInfo(user.id);const saved=getMarker(user.id);if(!profile||profile.provenance==='demo'||!latest||saved?.businessId!==profile.id||saved.revision!==latest.revision||!saved.fingerprint)throw Error('Save or restore this shop before enabling automatic backup.');setAutoBusiness(user.id,profile.id);setAuto(true);setCloudStatus('waiting');setStatus('Automatic backup is on.')})}>{auto?'Turn off':'Turn on'}</button></div>
    <button className="secondary-button" disabled={working} onClick={()=>void run(async()=>{await refresh();setStatus('Cloud status refreshed.')})}><RefreshCw size={15}/> Refresh status</button><p className="command-empty-copy">Cloud backup keeps one copy per account. It does not merge changes from multiple devices.</p></section>}
    {status&&<div className="data-status" role="status">{status}</div>}
  </div>
}

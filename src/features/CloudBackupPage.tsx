import { useEffect,useState } from 'react'
import { NavLink } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { cloud,cloudConfigured,cloudInfo,pushCloudBackup,pullCloudBackup,saveMarker } from '../services/cloudBackup'
import { downloadBackup } from '../services/backup'
import { getAllBusinessData,replaceAllBusinessData } from '../services/database'

export default function CloudBackupPage(){
  const [user,setUser]=useState<User|null>(null)
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
  const [remote,setRemote]=useState<{revision:number;updated_at:string}|null>(null)
  useEffect(()=>{
    if(!cloud)return
    const {data:{subscription}}=cloud.auth.onAuthStateChange((_event,session)=>setUser(session?.user??null))
    return()=>subscription.unsubscribe()
  },[])
  useEffect(()=>{if(!user)return;let active=true;void cloudInfo(user.id).then(r=>{if(active)setRemote(r)}).catch(()=>{if(active)setStatus('Could not check cloud backup.')});return()=>{active=false}},[user])
  const run=async(action:()=>Promise<void>)=>{if(busy)return;setBusy(true);setStatus('');try{await action()}catch(e){setStatus(e instanceof Error?e.message:'Could not complete cloud action.')}finally{setBusy(false)}}
  const signIn=(create:boolean)=>void run(async()=>{
    if(!cloud)return
    const result=create?await cloud.auth.signUp({email,password}):await cloud.auth.signInWithPassword({email,password})
    if(result.error)throw Error(result.error.message)
    setPassword('')
    setStatus(create&&!result.data.session?'Check your email to confirm your account.':'Signed in.')
  })
  return <div className="page-content"><div className="page-heading"><div><h1>Cloud backup</h1><p className="page-description">Save and restore your business on another device.</p></div><NavLink className="secondary-button" to="/">Back to shop</NavLink></div>
    {!cloudConfigured?<section className="overview-panel"><h2>Cloud is not set up</h2><p>Your shop still works on this device. Ask the administrator to connect Supabase.</p></section>:!user?<section className="overview-panel"><h2>Sign in</h2><form className="onboarding-form" onSubmit={e=>{e.preventDefault();signIn(false)}}><label>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="button-primary" type="submit" disabled={busy||!email||!password}>Sign in</button><button className="secondary-button" type="button" disabled={busy||!email||password.length<8} onClick={()=>signIn(true)}>Create account</button></form></section>:<section className="overview-panel"><h2>{user.email}</h2><p>{remote?'Last cloud save: '+new Date(remote.updated_at).toLocaleString():'No cloud copy yet.'}</p><div className="tutorial-actions"><button className="button-primary" disabled={busy} onClick={()=>void run(async()=>{if(!window.confirm('Save a copy of this business, including documents, to your private cloud account?'))return;await pushCloudBackup(user.id,await getAllBusinessData());setRemote(await cloudInfo(user.id));setStatus('Cloud backup saved.')})}>Save to cloud</button><button className="secondary-button" disabled={busy||!remote} onClick={()=>void run(async()=>{const local=await getAllBusinessData();if(!window.confirm('Restore your cloud copy? This replaces the business on this device. A local backup will download first if you have records.'))return;const result=await pullCloudBackup(user.id);if(local.businessProfiles.length)downloadBackup(local);await replaceAllBusinessData(result.data);saveMarker(user.id,result.data.businessProfiles[0].id,result.revision);setStatus('Cloud backup restored.')})}>Restore cloud copy</button><button className="secondary-button" disabled={busy} onClick={()=>void run(async()=>{setRemote(await cloudInfo(user.id));setStatus('Cloud status refreshed.')})}>Refresh status</button><button className="secondary-button" disabled={busy} onClick={()=>void run(async()=>{if(!cloud)return;const {error}=await cloud.auth.signOut();if(error)throw Error('Could not sign out.');setRemote(null);setStatus('Signed out.')})}>Sign out</button></div><p className="command-empty-copy">Save and restore are manual. A newer cloud copy cannot be silently overwritten. Signing out does not remove records saved on this device.</p></section>}
    {status&&<div className="data-status" role="status">{status}</div>}
  </div>
}

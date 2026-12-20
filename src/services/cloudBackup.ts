import { CLOUD_BACKUP_ENABLED } from '../domain/releaseFeatures'
import { isPublicSupabaseKey } from '../domain/cloudConfig'
import { createClient } from '@supabase/supabase-js'
import { createBackupFile, parseBackupFile } from './backup'
import type { SharedBusinessData } from '../types/data'

const url=import.meta.env.VITE_SUPABASE_URL as string|undefined
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined
export const cloudConfigured=Boolean(CLOUD_BACKUP_ENABLED && url && /^https:\/\//.test(url) && key && isPublicSupabaseKey(key))
export const cloud=cloudConfigured?createClient(url!,key!,{auth:{persistSession:true,autoRefreshToken:true}}):null
type Marker={businessId:string;revision:number;fingerprint?:string}
let saving=false
export const isCloudSaving=()=>saving
export const CLOUD_STATUS_EVENT='karobar:cloud-status'
export const CLOUD_PREF_EVENT='karobar:cloud-preference'
export type CloudStatus='off'|'waiting'|'saving'|'saved'|'paused'
let cloudStatus:CloudStatus='off'
export function getCloudStatus(){return cloudStatus}
export function setCloudStatus(value:CloudStatus){cloudStatus=value;window.dispatchEvent(new Event(CLOUD_STATUS_EVENT))}
const preferenceKey=(userId:string)=>'karobar-cloud-auto:'+userId
export function getAutoBusiness(userId:string){try{return localStorage.getItem(preferenceKey(userId))}catch{return null}}
export function setAutoBusiness(userId:string,businessId:string|null){if(businessId)localStorage.setItem(preferenceKey(userId),businessId);else localStorage.removeItem(preferenceKey(userId));window.dispatchEvent(new Event(CLOUD_PREF_EVENT))}
export async function fingerprintBackup(data:SharedBusinessData){const bytes=new TextEncoder().encode(JSON.stringify(createBackupFile(data).data));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')}
const markerKey=(userId:string)=>'karobar-cloud-revision:'+userId
export function getMarker(userId:string):Marker|null{
  try{const value=JSON.parse(localStorage.getItem(markerKey(userId))??'null') as Marker|null;return value&&typeof value.businessId==='string'&&Number.isSafeInteger(value.revision)?value:null}catch{return null}
}
export function saveMarker(userId:string,businessId:string,revision:number,fingerprint?:string){try{localStorage.setItem(markerKey(userId),JSON.stringify({businessId,revision,fingerprint}))}catch{/* sync remains safe; must pull first next time */}}
export function assertRevision(marker:Marker|null,businessId:string,remoteRevision:number|null){
  if(remoteRevision!==null&&(marker?.businessId!==businessId||marker.revision!==remoteRevision)) throw Error('The cloud copy is newer or belongs to another saved workspace. Restore it before saving again.')
  if(remoteRevision===null&&marker&&marker.businessId===businessId) throw Error('The cloud copy is missing. Refresh your cloud account before replacing it.')
}
export async function cloudInfo(userId:string){
  if(!cloud)throw Error('Cloud backup not configured.')
  const {data,error}=await cloud.from('karobar_workspaces').select('revision,updated_at').eq('user_id',userId).maybeSingle()
  if(error)throw Error(error.code==='PGRST205'||error.code==='42P01'?'Cloud table is missing. Run supabase/workspace.sql in Supabase SQL Editor.':'Could not read cloud backup. Check your connection and sign-in.')
  return data as {revision:number;updated_at:string}|null
}
export async function pushCloudBackup(userId:string,data:SharedBusinessData){
  if(!cloud)throw Error('Cloud backup not configured.')
  if(saving)throw Error('A cloud save is already running. Try again shortly.')
  saving=true
  try{
  const businessId=data.businessProfiles[0]?.id
  if(!businessId||data.businessProfiles[0].provenance==='demo')throw Error('Create a real business before saving a cloud backup.')
  const {data:auth,error:authError}=await cloud.auth.getSession()
  if(authError||auth.session?.user.id!==userId)throw Error('Sign in again before saving.')
  const remote=await cloudInfo(userId)
  assertRevision(getMarker(userId),businessId,remote?.revision??null)
  const payload=createBackupFile(data)
  if(new Blob([JSON.stringify(payload)]).size>15*1024*1024)throw Error('Backup exceeds 15 MB. Download a local backup instead.')
  const revision=(remote?.revision??0)+1
  const row={user_id:userId,revision,backup:payload,updated_at:new Date().toISOString()}
  const result=remote?await cloud.from('karobar_workspaces').update(row).eq('user_id',userId).eq('revision',remote.revision).select('revision').maybeSingle():await cloud.from('karobar_workspaces').insert(row).select('revision').single()
  if(result.error||!result.data)throw Error('Cloud save failed or another device saved first. Restore the newest copy and try again.')
  saveMarker(userId,businessId,revision,await fingerprintBackup(data))
  setCloudStatus('saved')
  return revision
  }finally{saving=false}
}
export async function pullCloudBackup(userId:string){
  if(!cloud)throw Error('Cloud backup not configured.')
  const {data,error}=await cloud.from('karobar_workspaces').select('revision,backup').eq('user_id',userId).maybeSingle()
  if(error||!data)throw Error('No cloud backup could be opened.')
  const restored=parseBackupFile(JSON.stringify(data.backup))
  if(restored.businessProfiles[0].provenance==='demo')throw Error('This is a demo backup, not a real business.')
  return {data:restored,revision:Number(data.revision)}
}

/** Only a public Supabase credential may enter the browser bundle. */
export function isPublicSupabaseKey(key:string):boolean {
  if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return true
  try{
    const parts=key.split('.')
    if(parts.length!==3)return false
    const payload=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')))
    return payload.role==='anon'
  }catch{return false}
}
export function resolveCloudConfig(env:Record<string,string|undefined>){
  const url=env.VITE_SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL||env.SUPABASE_URL||''
  const key=env.VITE_SUPABASE_PUBLISHABLE_KEY||env.VITE_SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY||env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||''
  if(key&&!isPublicSupabaseKey(key))throw Error('Supabase requires a public publishable or anon key. Never use a secret or service-role key in browser configuration.')
  if(url){try{const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash)throw Error('Invalid')}catch{throw Error('Supabase URL must be an HTTPS project URL.')}} 
  return {url,key}
}

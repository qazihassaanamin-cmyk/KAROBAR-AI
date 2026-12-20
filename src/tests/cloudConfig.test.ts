import { describe, expect, it } from 'vitest'
import { isPublicSupabaseKey, resolveCloudConfig } from '../domain/cloudConfig'
const token=(role:string)=>'header.'+btoa(JSON.stringify({role})).replace(/=+$/,'')+'.signature'
describe('public Supabase configuration',()=>{
  it('accepts the Vercel integration aliases',()=>{
    expect(resolveCloudConfig({NEXT_PUBLIC_SUPABASE_URL:'https://shop.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:token('anon')})).toEqual({url:'https://shop.supabase.co',key:token('anon')})
  })
  it('accepts the newer publishable credential',()=>expect(isPublicSupabaseKey('sb_publishable_example-123')).toBe(true))
  it('rejects service-role and secret credentials',()=>{
    for(const key of [token('service_role'),'sb_secret_abc','invalid'])expect(()=>resolveCloudConfig({NEXT_PUBLIC_SUPABASE_ANON_KEY:key})).toThrow('public')
  })
  it('ignores server-only credentials and supports offline mode',()=>expect(resolveCloudConfig({SUPABASE_SECRET_KEY:'secret',SUPABASE_SERVICE_ROLE_KEY:token('service_role')})).toEqual({url:'',key:''}))
  it('rejects unsafe project URLs',()=>{
    for(const url of ['http://shop.supabase.co','https://user:secret@shop.supabase.co','not a URL'])expect(()=>resolveCloudConfig({VITE_SUPABASE_URL:url})).toThrow()
  })
  it('allows explicit Vite overrides',()=>expect(resolveCloudConfig({VITE_SUPABASE_URL:'https://dev.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_dev',NEXT_PUBLIC_SUPABASE_URL:'https://production.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:token('anon')})).toEqual({url:'https://dev.supabase.co',key:'sb_publishable_dev'}))
})

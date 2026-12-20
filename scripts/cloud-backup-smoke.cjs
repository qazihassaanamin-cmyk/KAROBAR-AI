// Cloud backup lock smoke: verify that the shipped UI has no sign-in or live
// cloud action and that /cloud redirects to the local workspace.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
 const base=process.env.UI_BASE_URL||'http://127.0.0.1:4190'
 const p=await browser.newPage({viewport:{width:390,height:844}})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept())
 const cloudRequests=[]
 p.on('request',request=>{
  if(/supabase\.co|\/auth\/v1\/|\/rest\/v1\/karobar_workspaces/.test(request.url()))cloudRequests.push(request.url())
 })
 await p.goto(base)
 await p.getByRole('button',{name:/Start my business/}).click()
 await p.getByLabel('Business name',{exact:true}).fill('Private shop')
 await p.getByRole('button',{name:'Create business',exact:true}).click()
 await p.getByRole('heading',{name:'Private shop',exact:true}).waitFor()
 await p.goto(base+'/cloud')
 await p.waitForURL(base+'/')
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.equal(await p.getByRole('link',{name:'Cloud backup',exact:true}).count(),0)
 assert.equal(await p.getByText(/Sign in to your account|Save to cloud|Automatic backup/,{exact:true}).count(),0)
 assert.deepEqual(cloudRequests,[])
 assert.deepEqual(errors,[])
 console.log('Cloud route redirect, no cloud UI/actions/requests, local workspace and mobile layout passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})

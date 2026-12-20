// Future cloud-enabled release only: the current release is deliberately locked.
// Run against a build using NEXT_PUBLIC_SUPABASE_URL=https://demo-karobar.supabase.co
// and NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_test. No real cloud data is used.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
 const base=process.env.UI_BASE_URL||'http://127.0.0.1:4190'
 const p=await browser.newPage({viewport:{width:390,height:844}})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept())
 const id='f79a7b42-29b9-4511-9a39-eb7b187a87eb'
 const user={id,aud:'authenticated',role:'authenticated',email:'test@example.com',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}
 const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
 const jwt=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.test'
 let row=null,failTable=false
 await p.route('https://demo-karobar.supabase.co/**',async r=>{
  const req=r.request(),u=new URL(req.url()),m=req.method()
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'*'}
  const reply=(json,status=200)=>r.fulfill({status,headers,json})
  if(m==='OPTIONS')return r.fulfill({status:204,headers})
  if(u.pathname.endsWith('/token'))return reply({access_token:jwt,refresh_token:'test-refresh',expires_in:3600,token_type:'bearer',user})
  if(u.pathname.endsWith('/user'))return reply(user)
  if(u.pathname.includes('/rest/v1/karobar_workspaces')){
   if(failTable)return reply({code:'PGRST205',message:'missing table'},404)
   if(m==='GET')return reply(row?[u.searchParams.get('select')==='revision,backup'?{revision:row.revision,backup:row.backup}:{revision:row.revision,updated_at:row.updated_at}]:[])
   if(m==='POST'){row=req.postDataJSON();return reply({revision:row.revision},201)}
   if(m==='PATCH'){if(u.searchParams.get('revision')!=='eq.'+row.revision)return reply([]);row=req.postDataJSON();return reply([{revision:row.revision}])}
  }
  return reply({},404)
 })
 const button=name=>p.getByRole('button',{name,exact:true})
 await p.goto(base)
 await p.getByRole('button',{name:/Start my business/}).click()
 await p.getByLabel('Business name',{exact:true}).fill('Private shop')
 await button('Create business').click()
 await p.getByRole('heading',{name:'Private shop',exact:true}).waitFor()
 await p.goto(base+'/cloud')
 await p.getByLabel('Email',{exact:true}).fill('test@example.com')
 await p.getByLabel('Password',{exact:true}).fill('test-password')
 await button('Sign in').click()
 await p.getByRole('heading',{name:'Your account'}).waitFor()
 await p.getByText('Not saved yet',{exact:true}).waitFor()
 await button('Save to cloud').click()
 await p.getByText('Cloud backup saved.',{exact:true}).waitFor()
 assert.equal(row.revision,1)
 assert.equal(row.backup.data.businessProfiles[0].name,'Private shop')
 await button('Turn on').click()
 await p.getByText('Automatic backup is on.',{exact:true}).waitFor()
 await p.getByRole('button',{name:'Turn off',exact:true}).waitFor()
 // Mutate the same local store through the real product-entry UI using the existing form.
 await p.goto(base+'/catalogue')
 await p.getByRole('button',{name:'Speak to add product'}).click()
 await p.route('**/api/voice',r=>r.fulfill({json:{draft:{name:'New tea',sku:'CLOUD-TEA',sellingPrice:90,purchaseCost:60,stock:8}}}))
 const dialog=p.getByRole('dialog',{name:'Speak to add product'})
 await dialog.getByLabel('Voice transcript or typed request').fill('Add tea')
 await dialog.getByRole('button',{name:'Prepare from request'}).click()
 await dialog.getByRole('button',{name:'Confirm & save product'}).click()
 await dialog.getByText('Product saved.',{exact:true}).waitFor()
 await dialog.getByRole('button',{name:'Close voice'}).click()
 await p.waitForFunction(()=>document.body.innerText.includes('Cloud backup saved'),{},{timeout:15000})
 for(let i=0;i<30&&row.revision<2;i++)await new Promise(r=>setTimeout(r,300))
 assert.equal(row.revision,2)
 assert(row.backup.data.products.some(x=>x.sku==='CLOUD-TEA'))
 await p.goto(base+'/cloud')
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 // Simulate a newer backup from another device, then restore it explicitly.
 row={...row,revision:3,updated_at:new Date().toISOString()}
 await button('Refresh status').click()
 await button('Save to cloud').click()
 await p.getByText(/cloud copy is newer/).waitFor()
 assert.equal(row.revision,3)
 await button('Restore cloud copy').click()
 await p.getByText('Cloud backup restored.',{exact:true}).waitFor()
 assert.equal(row.revision,3)
 await button('Turn on').click()
 await p.getByText('Automatic backup is on.',{exact:true}).waitFor()
 await button('Turn off').click()
 failTable=true;await button('Refresh status').click()
 await p.getByText(/Cloud table is missing/).first().waitFor()
 assert.deepEqual(errors,[])
 console.log('Vercel aliases, sign-in, manual save, auto backup on product creation, conflict protection, restore, mobile layout, and missing schema error passed (mock Supabase).')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})

// Test the local-only release using a real browser and isolated demo workspaces.
// No external API or database credentials are required.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const routes=['/','/catalogue','/purchases','/pos','/sales-inventory','/analytics','/settlements','/cash-flow','/profitability','/karobar-score','/fxtrace','/documents','/khata','/exports','/reconciliation','/marketing','/accounting']
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 const base=process.env.UI_BASE_URL||'http://127.0.0.1:4173'
 const errors=[],overflow=[],cloudCalls=[]
 try{
  for(const demo of ['Clothing shop','Kiryana shop']){
   const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(/supabase\.co|\/rest\/v1\/karobar_workspaces|\/auth\/v1\//.test(r.url()))cloudCalls.push(r.url())})
   await page.goto(base+'/cloud')
   await page.getByRole('heading',{name:'Welcome to KAROBAR IQ'}).waitFor()
   assert.equal(await page.getByRole('button').count(),2)
   await page.getByRole('button',{name:/Learn with a demo shop/}).click()
   await page.getByRole('button',{name:new RegExp(demo)}).click()
   await page.getByRole('button',{name:'Close tutorial'}).click()
   for(const width of [1440,768,390,320]){
    await page.setViewportSize({width,height:900})
    for(const route of routes){
     await page.goto(base+route)
     await page.locator('.page-content h1').waitFor()
     await page.waitForTimeout(50)
     const actual=await page.evaluate(()=>document.documentElement.scrollWidth)
     if(actual>width+2)overflow.push({demo,width,route,actual})
     assert.equal(await page.getByText('Analytics unavailable',{exact:true}).count(),0)
     if(process.env.AUDIT_SCREENSHOTS&&width===1440&&['/','/analytics','/accounting','/pos','/karobar-score','/documents'].includes(route)&&demo==='Clothing shop'){
      await page.screenshot({path:process.env.AUDIT_SCREENSHOTS+'/'+(route==='/'?'overview':route.slice(1))+'.png'})
     }
    }
   }
   await page.goto(base+'/cloud')
   await page.waitForURL(base+'/')
   assert.equal(await page.getByRole('link',{name:'Cloud backup',exact:true}).count(),0)
   await page.getByText('Manage this workspace',{exact:true}).click()
   const download=page.waitForEvent('download')
   await page.getByRole('button',{name:/Export backup/}).click()
   const file=await download
   const backup=JSON.parse(await fs.readFile(await file.path(),'utf8'))
   assert(backup.data.products.length>0)
   const fresh=await browser.newPage({viewport:{width:390,height:844}})
   fresh.on('pageerror',e=>errors.push(e.message))
   await fresh.goto(base)
   await fresh.getByRole('button',{name:/Start my business/}).click()
   await fresh.getByText('Restore an existing backup',{exact:true}).click()
   fresh.on('dialog',d=>d.accept())
   await fresh.locator('input[type=file]').setInputFiles(await file.path())
   await fresh.getByRole('heading',{name:backup.businessName,exact:true}).waitFor()
   await fresh.close()
   await page.close()
  }
  assert.deepEqual(cloudCalls,[])
  assert.deepEqual(errors,[])
  assert.deepEqual(overflow,[])
  console.log(JSON.stringify({routeChecks:routes.length*4*2,viewportWidths:[1440,768,390,320],demos:2,cloudCalls,localBackupRestore:'passed',errors,overflow},null,2))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})

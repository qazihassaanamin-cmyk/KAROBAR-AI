const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const XLSX = require('xlsx')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 const base=process.env.UI_BASE_URL||'http://127.0.0.1:4173'
 for(const kind of ['Clothing','Kiryana']){
  const p=await b.newPage({viewport:{width:390,height:844},acceptDownloads:true}), errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(base);await p.getByRole('button',{name:/Learn with a demo/}).click();await p.getByRole('button',{name:new RegExp(kind+' shop')}).click()
  await p.getByRole('button',{name:'Close tutorial'}).click()
  await p.goto(base+'/documents');await p.getByText('Practice files',{exact:true}).click()
  const download=async name=>{const pending=p.waitForEvent('download');await p.getByRole('button',{name,exact:true}).click();return fs.readFile(await(await pending).path())}
  const excel=XLSX.read(await download('Business records Excel'),{type:'buffer'})
  assert(excel.SheetNames.includes('Supplier bills'))
  assert(XLSX.utils.sheet_to_json(excel.Sheets.Sales).length>=40)
  for(const name of ['Supplier bill','Expense receipt','Payment receipt']){
    const pdf=await download(name+' PDF');assert.equal(pdf.subarray(0,4).toString(),'%PDF')
    await p.getByRole('button',{name:'Open '+name.toLowerCase(),exact:true}).click()
    await p.getByText(name+' ready for review.',{exact:true}).waitFor();await p.getByRole('button',{name:'Confirm & verify'}).click();await p.getByText('Document verified.',{exact:true}).waitFor()
  }
  await p.reload()
  await p.getByRole('heading',{name:'Document Verification'}).waitFor()
  const count=await p.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('karobar-iq');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result;const tx=db.transaction(['sourceDocuments','documentBlobs']);const docs=tx.objectStore('sourceDocuments').getAll(), blobs=tx.objectStore('documentBlobs').getAll();tx.oncomplete=()=>{resolve({documents:docs.result,blobs:blobs.result.length});db.close()}}}))
  assert.equal(count.documents.length,3);assert(count.documents.every(d=>d.status==='verified'));assert.equal(count.blobs,3)
  assert(count.documents.every(d=>d.linkedExpenseId||d.linkedSupplierBillId||d.linkedPaymentRecordId))
  assert.deepEqual(errors,[]);await p.close()
 }
 await b.close();console.log('Both demo workbooks, three valid PDFs per shop, linked upload, reload persistence and mobile passed.')
})().catch(e=>{console.error(e);process.exit(1)})

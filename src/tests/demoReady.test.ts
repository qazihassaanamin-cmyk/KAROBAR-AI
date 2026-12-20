import 'fake-indexeddb/auto'
import {describe,it,expect} from 'vitest'
import {createKiryanaDemo} from '../data/kiryanaDemo'
import {createTutorialData} from '../data/tutorialData'
import {readyDemo,populateDemoAccounts,loadDemoDocuments} from '../data/demoReady'
import {accountingReport,checkJournal,postedAccounting} from '../domain/accounting'
import {checkBusinessRecords} from '../domain/recordChecks'
import {replaceAllBusinessData,getAllBusinessData} from '../services/database'
import {editDocumentFields,setDocumentStatus,postExpenseFromVerifiedDocument} from '../services/documentRepository'
import {calculateReadinessScore} from '../domain/readinessScore'
describe('ready demo',()=>{
 for(const create of [createKiryanaDemo,createTutorialData]){
  it('posts balanced demo journals and attaches real practice files without duplicate postings',async()=>{
   const data=await readyDemo(create())
   expect(data.accountingEntries!.length).toBeGreaterThan(50)
   data.accountingEntries!.forEach(checkJournal)
   const report=accountingReport(data.accountingEntries!,data.businessProfiles[0].snapshotDate)
   expect(report.revenue).toBeGreaterThan(0)
   expect(report.assets).toBe(report.liabilities+report.equity)
   const count=data.accountingEntries!.length;populateDemoAccounts(data)
   expect(data.accountingEntries!.length).toBe(count)
   expect(postedAccounting(data).pending).toHaveLength(0)
   expect(data.documentBlobs).toHaveLength(3)
   expect(checkBusinessRecords(data).filter(i=>i.area==='Documents')).toHaveLength(3)
   expect(calculateReadinessScore(data).score).not.toBeNull()
   await replaceAllBusinessData(data)
   await loadDemoDocuments();await loadDemoDocuments();expect((await getAllBusinessData()).sourceDocuments).toHaveLength(3)
   const doc=data.sourceDocuments[0]
   await editDocumentFields(doc.id,doc.extractedFields!)
   await setDocumentStatus(doc.id,'verified',{confirm:true})
   await expect(postExpenseFromVerifiedDocument(doc.id)).rejects.toThrow(/already linked/)
   await editDocumentFields(doc.id,{total:123})
   expect((await getAllBusinessData()).sourceDocuments.find(d=>d.id===doc.id)?.status).not.toBe('verified')
  })
 }
})

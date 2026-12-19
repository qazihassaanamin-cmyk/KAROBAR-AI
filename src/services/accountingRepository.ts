import { checkJournal, postedAccounting, validAccountingDate } from '../domain/accounting'
import { mutateBusinessDataAtomically } from './database'
import type { AccountingEntry } from '../types/data'

type JournalDraft = Pick<AccountingEntry,'date'|'description'|'lines'>
const id = () => 'journal-' + crypto.randomUUID()
export async function postJournal(draft: JournalDraft) {
  checkJournal(draft)
  return mutateBusinessDataAtomically(data => {
    if (!data.businessProfiles.length) throw Error('Create a business first.')
    const entry: AccountingEntry = {id:id(),date:draft.date,description:draft.description.trim(),lines:draft.lines.map(l=>({...l})),createdAt:new Date().toISOString()}
    data.accountingEntries ??= []
    data.accountingEntries.push(entry)
    return entry
  })
}

/** Recompute against the latest transaction snapshot; stale review screens cannot silently post changed figures. */
export async function postSourceJournals(selected: {sourceKey:string;sourceFingerprint:string}[]) {
  if (!selected.length || new Set(selected.map(s=>s.sourceKey)).size !== selected.length) throw Error('Select one or more distinct records.')
  return mutateBusinessDataAtomically(data => {
    if (!data.businessProfiles.length) throw Error('Create a business first.')
    const {pending}=postedAccounting(data)
    const entries = selected.map(source=>{
      const candidate=pending.find(p=>p.sourceKey===source.sourceKey&&p.sourceFingerprint===source.sourceFingerprint)
      if (!candidate) throw Error('A selected record changed or was already posted. Refresh and review again.')
      const entry:AccountingEntry={id:id(),date:candidate.date,description:candidate.description,lines:candidate.lines,sourceKey:candidate.sourceKey,sourceFingerprint:candidate.sourceFingerprint,createdAt:new Date().toISOString()}
      checkJournal(entry)
      return entry
    })
    data.accountingEntries ??= []
    data.accountingEntries.push(...entries)
    return entries
  })
}
export async function reverseJournal(entryId:string,date:string,reason:string) {
  if (!validAccountingDate(date) || !reason.trim()) throw Error('Enter reversal date and reason.')
  return mutateBusinessDataAtomically(data=>{
    const original=(data.accountingEntries??[]).find(e=>e.id===entryId)
    if (!original || original.reversalOf || data.accountingEntries?.some(e=>e.reversalOf===entryId)) throw Error('This journal cannot be reversed again.')
    if(date<original.date) throw Error('Reversal date must not be before the original date.')
    const reversal:AccountingEntry={id:id(),date,description:'Reversal: '+reason.trim(),lines:original.lines.map(l=>({account:l.account,debitMinor:l.creditMinor,creditMinor:l.debitMinor})),reversalOf:original.id,createdAt:new Date().toISOString()}
    checkJournal(reversal)
    data.accountingEntries!.push(reversal)
    return reversal
  })
}

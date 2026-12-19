import * as XLSX from 'xlsx'
import type { SharedBusinessData } from '../types/data'

export function tutorialSettlementRows(data:SharedBusinessData,kind:'courier'|'bank'){
  if(data.businessProfiles[0]?.id!=='business-tutorial')throw Error('Practice files are only available in the demo shop.')
  const orders=data.orders.filter(o=>o.id.startsWith('DEMO-COD-'))
  return orders.map((o,i)=>{
    const reported=o.expectedNetSettlementMinor-(i===1?20000:0)
    const reference='PRACTICE-PAYOUT-'+o.id
    return kind==='courier'?{order_id:o.id,expected_net:o.expectedNetSettlementMinor/100,reported_net:reported/100,currency:'PKR',courier_name:'Practice Courier',settlement_date:'2026-12-18',batch_reference:'PRACTICE-DEC',tracking_number:o.trackingNumber,settlement_reference:reference,actual_courier_fee:o.expectedCourierFeeMinor/100}
      :{bank_reference:'PRACTICE-BANK-'+o.id,posted_date:'2026-12-19',amount:(reported-(i===2?10000:0))/100,currency:'PKR',direction:'credit',settlement_reference:reference}
  })
}
export function downloadTutorialSettlement(data:SharedBusinessData,kind:'courier'|'bank'){
  const workbook=XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook,XLSX.utils.json_to_sheet(tutorialSettlementRows(data,kind)),kind==='courier'?'Courier settlements':'Bank credits')
  XLSX.writeFile(workbook,'karobar-practice-'+kind+'.xlsx')
}

import { getAllBusinessData, mutateBusinessDataAtomically } from './database'
import type {
  DocumentAuditAction,
  DocumentBlob,
  DocumentLinkKind,
  DocumentValidationIssue,
  DocumentVerificationStatus,
  ExtractedDocumentFields,
  SourceDocument,
  SharedBusinessData,
} from '../types/data'
import {
  canMarkVerified,
  deriveStatusFromValidation,
  findDuplicateDocumentsByHash,
  hasBlockingErrors,
  validateDocumentFields,
  validateDocumentFileFromArrayBuffer,
} from '../domain/documentVerification'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

async function mutate(mutator: (data: SharedBusinessData) => void): Promise<SharedBusinessData> {
  return mutateBusinessDataAtomically(data=>{mutator(data);return data})
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export interface UploadSourceDocumentInput {
  fileName: string
  mimeType: string
  buffer: ArrayBuffer
  name?: string
  kind: DocumentLinkKind
  linkedExpenseId?: string
  linkedPaymentRecordId?: string
  linkedSupplierBillId?: string
  linkedPurchaseOrderId?: string
  linkedGoodsReceiptId?: string
  linkedOrderId?: string
  linkedInvoiceId?: string
}

/**
 * Uploads a document: validates type/size, stores the original binary blob
 * unchanged in IndexedDB, records file metadata + hash, and creates a
 * SourceDocument in `needs_review`. It never marks anything verified.
 */
export async function uploadSourceDocument(input: UploadSourceDocumentInput): Promise<SourceDocument> {
  const validation = validateDocumentFileFromArrayBuffer(input.fileName, input.mimeType, input.buffer)
  if (!validation.valid) throw new Error(validation.reason ?? 'The file is not an accepted document.')

  const fileHash = await sha256Hex(input.buffer)
  let created: SourceDocument

  await mutate((data) => {
    const duplicates = findDuplicateDocumentsByHash(fileHash, data.sourceDocuments)
    const timestamp = now()
    const documentId = createId('doc')
    const blobId = createId('blob')
    const blob: DocumentBlob = {
      id: blobId,
      documentId,
      mimeType: validation.mimeType ?? input.mimeType,
      fileName: input.fileName,
      data: input.buffer,
      createdAt: timestamp,
    }
    created = {
      id: documentId,
      name: input.name?.trim() || input.fileName,
      kind: input.kind,
      linkedExpenseId: input.linkedExpenseId,
      linkedPaymentRecordId: input.linkedPaymentRecordId,
      linkedSupplierBillId: input.linkedSupplierBillId,
      linkedPurchaseOrderId: input.linkedPurchaseOrderId,
      linkedGoodsReceiptId: input.linkedGoodsReceiptId,
      linkedOrderId: input.linkedOrderId,
      linkedInvoiceId: input.linkedInvoiceId,
      fileName: input.fileName,
      mimeType: validation.mimeType ?? input.mimeType,
      fileSizeBytes: input.buffer.byteLength,
      fileHash,
      blobId,
      status: 'needs_review',
      validationIssues: [],
      confirmedByUser: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      provenance: 'manual',
      audit: [
        {
          id: createId('doc-audit'),
          at: timestamp,
          actor: 'user',
          action: 'uploaded',
          note: duplicates.duplicateDocumentIds.length
            ? `Original file stored. A file with identical content already exists (${duplicates.duplicateDocumentIds.length} match(es)).`
            : 'Original file stored unchanged.',
          changes: { fileName: input.fileName, fileSizeBytes: input.buffer.byteLength, fileHash },
        },
      ],
    }
    if (duplicates.duplicateDocumentIds.length) {
      created.validationIssues = [{ code: 'duplicate_document', message: 'An identical file (same content hash) has already been uploaded.', severity: 'error' }]
      created.status = 'flagged'
      created.audit.push({
        id: createId('doc-audit'),
        at: timestamp,
        actor: 'system',
        action: 'fields_extracted',
        note: 'Duplicate document detected by content hash.',
        newStatus: 'flagged',
      })
    }
    data.sourceDocuments.push(created)
    data.documentBlobs.push(blob)
    // Link the expense record to the document if requested (does not create a duplicate expense).
    if (input.linkedExpenseId) {
      const expense = data.expenses.find((item) => item.id === input.linkedExpenseId)
      if (expense) { expense.documentId = documentId; expense.documentKind = input.kind }
    }
  })
  return created!
}

export async function getDocumentBlob(documentId: string): Promise<DocumentBlob | null> {
  const data = await getAllBusinessData()
  return data.documentBlobs.find((blob) => blob.documentId === documentId) ?? null
}

/** Stores extracted/suggested fields on a document without confirming them. */
export async function saveExtractedFields(documentId: string, fields: ExtractedDocumentFields): Promise<SourceDocument> {
  let updated: SourceDocument
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    document.extractedFields = fields
    const issues = validateDocumentFields(fields, data.sourceDocuments, documentId)
    document.validationIssues = mergeIssues(issues, document.validationIssues.filter((issue) => issue.code === 'duplicate_document'))
    document.updatedAt = now()
    document.audit.push({
      id: createId('doc-audit'),
      at: document.updatedAt,
      actor: 'system',
      action: 'fields_extracted',
      note: 'Suggested fields recorded. These are not confirmed.',
      changes: fields as unknown as Record<string, unknown>,
    })
    updated = document
  })
  return updated!
}

export interface ReviewFieldsInput {
  vendor?: string
  documentReference?: string
  date?: string
  currency?: string
  subtotal?: number
  tax?: number
  fee?: number
  total?: number
  lineItems?: ExtractedDocumentFields['lineItems']
}

/** Records user-edited/confirmed fields (as pending confirmation) and re-validates. */
export async function editDocumentFields(documentId: string, fields: ReviewFieldsInput): Promise<SourceDocument> {
  let updated: SourceDocument
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    const next: ExtractedDocumentFields = { ...document.extractedFields, ...document.confirmedFields, ...fields }
    document.confirmedFields = next
    const issues = validateDocumentFields(next, data.sourceDocuments, documentId)
    document.validationIssues = mergeIssues(issues, document.validationIssues.filter((issue) => issue.code === 'duplicate_document'))
    document.confirmedByUser = false
    document.status = deriveStatusFromValidation(document.validationIssues)
    document.updatedAt = now()
    document.audit.push({
      id: createId('doc-audit'),
      at: document.updatedAt,
      actor: 'user',
      action: 'fields_edited',
      note: 'Fields edited by user; confirmation is required again.',
      changes: fields as unknown as Record<string, unknown>,
    })
    updated = document
  })
  return updated!
}

/**
 * Sets the document status with human confirmation. Marking `verified`
 * requires: no blocking errors, required fields present, and confirmedByUser.
 */
export async function setDocumentStatus(
  documentId: string,
  status: DocumentVerificationStatus,
  options: { confirm?: boolean; note?: string } = {},
): Promise<SourceDocument> {
  let updated: SourceDocument
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    const fields = document.confirmedFields ?? document.extractedFields ?? {}
    const issues = validateDocumentFields(fields, data.sourceDocuments, documentId)
    document.validationIssues = mergeIssues(issues, document.validationIssues.filter((issue) => issue.code === 'duplicate_document'))
    const previousStatus = document.status

    if (status === 'verified') {
      if (options.confirm) {
        document.confirmedByUser = true
        document.audit.push({ id: createId('doc-audit'), at: now(), actor: 'user', action: 'confirmed', note: 'Document information confirmed by user.' })
      }
      if (hasBlockingErrors(document.validationIssues)) {
        throw new Error('This document has blocking validation errors and cannot be verified until they are resolved.')
      }
      if (!canMarkVerified(fields, document.validationIssues, document.confirmedByUser)) {
        throw new Error('A document can only be verified after the required fields are present and a user confirms the information.')
      }
    }
    document.status = status
    document.updatedAt = now()
    document.audit.push({
      id: createId('doc-audit'),
      at: document.updatedAt,
      actor: 'user',
      action: 'status_changed',
      note: options.note,
      previousStatus,
      newStatus: status,
    })
    updated = document
  })
  return updated!
}

/** Re-runs validation and sets status to flagged when there are blocking errors, otherwise needs_review. */
export async function reviewDocument(documentId: string): Promise<SourceDocument> {
  let updated: SourceDocument
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    const fields = document.confirmedFields ?? document.extractedFields ?? {}
    const issues = validateDocumentFields(fields, data.sourceDocuments, documentId)
    document.validationIssues = mergeIssues(issues, document.validationIssues.filter((issue) => issue.code === 'duplicate_document'))
    const previousStatus = document.status
    const nextStatus = deriveStatusFromValidation(document.validationIssues)
    document.status = nextStatus
    document.confirmedByUser = false
    document.updatedAt = now()
    document.audit.push({
      id: createId('doc-audit'),
      at: document.updatedAt,
      actor: 'system',
      action: 'status_changed',
      note: 'Re-validated; requires review/confirmation.',
      previousStatus,
      newStatus: nextStatus,
    })
    updated = document
  })
  return updated!
}

/** Attaches a document to an existing expense without creating a duplicate record. */
export async function linkDocumentToExpense(documentId: string, expenseId: string, kind: DocumentLinkKind = 'expense'): Promise<void> {
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    const expense = data.expenses.find((item) => item.id === expenseId)
    if (!expense) throw new Error('Expense record not found.')
    document.linkedExpenseId = expenseId
    document.kind = kind
    document.updatedAt = now()
    expense.documentId = documentId
    expense.documentKind = kind
    document.audit.push({ id: createId('doc-audit'), at: document.updatedAt, actor: 'user', action: 'linked', note: `Linked to expense ${expenseId}.` })
  })
}

export async function unlinkDocumentFromExpense(documentId: string): Promise<void> {
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    if (document.linkedExpenseId) {
      const expense = data.expenses.find((item) => item.id === document.linkedExpenseId)
      if (expense) { delete expense.documentId; delete expense.documentKind }
    }
    document.linkedExpenseId = undefined
    document.updatedAt = now()
    document.audit.push({ id: createId('doc-audit'), at: document.updatedAt, actor: 'user', action: 'unlinked', note: 'Unlinked from expense.' })
  })
}

export async function linkDocumentToBusinessRecord(documentId: string, kind: 'supplier_bill' | 'purchase' | 'payment', recordId: string): Promise<void> {
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    const exists = kind === 'supplier_bill' ? data.supplierBills.some((item) => item.id === recordId)
      : kind === 'purchase' ? (data.purchaseOrders ?? []).some((item) => item.id === recordId) || (data.goodsReceipts ?? []).some((item) => item.id === recordId)
        : data.paymentRecords.some((item) => item.id === recordId)
    if (!exists) throw new Error(`The selected ${kind.replace('_', ' ')} record was not found.`)
    if (kind === 'supplier_bill') document.linkedSupplierBillId = recordId
    else if (kind === 'purchase') {
      if ((data.purchaseOrders ?? []).some((item) => item.id === recordId)) document.linkedPurchaseOrderId = recordId
      else document.linkedGoodsReceiptId = recordId
    } else document.linkedPaymentRecordId = recordId
    document.kind = kind
    document.updatedAt = now()
    document.audit.push({ id: createId('doc-audit'), at: document.updatedAt, actor: 'user', action: 'linked', note: `Linked to ${kind.replace('_', ' ')} ${recordId}.` })
  })
}

/**
 * Adds a new expense record from a VERIFIED, human-confirmed document.
 * This is the only path that posts document values to the ledger, and it
 * requires the document to be verified first.
 */
export async function postExpenseFromVerifiedDocument(documentId: string): Promise<string> {
  let createdId = ''
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (!document) throw new Error('Document not found.')
    if (document.status !== 'verified') throw new Error('Only a verified document can be posted to the ledger.')
    if (document.linkedExpenseId) throw new Error('This document has already been posted to an expense.')
    if (document.linkedSupplierBillId || document.linkedPurchaseOrderId || document.linkedGoodsReceiptId || document.linkedPaymentRecordId) throw new Error('This document is already linked to a business record. Do not post it again.')
    const fields = document.confirmedFields ?? {}
    if (!fields.total || !fields.date) throw new Error('The verified document has no confirmed total or date.')
    const id = createId('expense')
    data.expenses.push({
      id,
      date: fields.date,
      category: document.kind === 'supplier_bill' || document.kind === 'purchase' ? 'supplier' : 'other',
      description: fields.vendor ? `${fields.vendor}${fields.documentReference ? ` · ${fields.documentReference}` : ''}` : document.name,
      amountMinor: Math.round(fields.total * 100),
      currency: 'PKR',
      status: 'planned',
      documentId: document.id,
      documentKind: document.kind,
      provenance: 'manual',
    })
    document.linkedExpenseId = id
    document.updatedAt = now()
    document.audit.push({ id: createId('doc-audit'), at: document.updatedAt, actor: 'user', action: 'linked', note: `Posted to ledger as expense ${id}.`, changes: { expenseId: id } })
    createdId = id
  })
  return createdId
}

export async function deleteSourceDocument(documentId: string): Promise<void> {
  await mutate((data) => {
    const document = data.sourceDocuments.find((item) => item.id === documentId)
    if (document?.linkedExpenseId) {
      const expense = data.expenses.find((item) => item.id === document.linkedExpenseId)
      if (expense?.documentId === documentId) { delete expense.documentId; delete expense.documentKind }
    }
    data.sourceDocuments = data.sourceDocuments.filter((item) => item.id !== documentId)
    data.documentBlobs = data.documentBlobs.filter((blob) => blob.documentId !== documentId)
  })
}

function mergeIssues(primary: DocumentValidationIssue[], extra: DocumentValidationIssue[]): DocumentValidationIssue[] {
  const byCode = new Map<string, DocumentValidationIssue>()
  for (const issue of [...primary, ...extra]) byCode.set(issue.code, issue)
  return Array.from(byCode.values())
}

/** Exposed for tests/UI: returns the audit entries for a document. */
export function documentAuditHistory(document: SourceDocument): SourceDocument['audit'] {
  return [...document.audit].sort((left, right) => left.at.localeCompare(right.at))
}

export type { DocumentAuditAction }


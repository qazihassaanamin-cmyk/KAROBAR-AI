import { expect, it } from 'vitest'
import { CLOUD_BACKUP_ENABLED } from '../domain/releaseFeatures'

it('keeps the cloud integration locked in the local-first release', async () => {
  expect(CLOUD_BACKUP_ENABLED).toBe(false)
  const { cloud, cloudConfigured } = await import('../services/cloudBackup')
  expect(cloudConfigured).toBe(false)
  expect(cloud).toBeNull()
})

it('cleans only old built-in J. demo labels without changing business records', async () => {
  const { createJReferenceData } = await import('../data/jReferenceData')
  const { validateSharedBusinessData } = await import('../services/backup')
  const demo=createJReferenceData()
  demo.businessProfiles[0].name='J. (reference workspace)'
  const oldName=demo.businessProfiles[0].name
  const normalized=validateSharedBusinessData(demo)
  expect(normalized.businessProfiles[0].name).toBe('Demo clothing shop')
  expect(normalized.orders).toEqual(demo.orders)
  expect(demo.businessProfiles[0].name).toBe(oldName)
  demo.businessProfiles[0].provenance='manual'
  expect(validateSharedBusinessData(demo).businessProfiles[0].name).toBe(oldName)
})

it('clears a fresh local database without requiring a migration archive', async () => {
  await import('fake-indexeddb/auto')
  const { createEmptyBusiness } = await import('../services/salesRepository')
  const { clearLocalBusinessData, getAllBusinessData } = await import('../services/database')
  const business=await createEmptyBusiness('Reset test shop')
  await expect(clearLocalBusinessData('wrong-id')).rejects.toThrow('active shop changed')
  expect((await getAllBusinessData()).businessProfiles[0].id).toBe(business.id)
  await clearLocalBusinessData(business.id)
  expect((await getAllBusinessData()).businessProfiles).toEqual([])
})

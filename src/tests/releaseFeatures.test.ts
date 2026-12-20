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

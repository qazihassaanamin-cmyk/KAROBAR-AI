import { createDemoBusinessData } from './demoData'
import { migrateSharedBusinessData } from '../domain/catalogueMigration'

/** Fictional J. reference scenario. Not affiliated with J., not real business data.
 * Opt-in sample; never automatically loaded into a customer workspace.
 */
export function createJReferenceData() {
  const data = createDemoBusinessData()
  data.businessProfiles[0] = { ...data.businessProfiles[0], id: 'business-j-reference', name: 'J. (reference workspace)', businessType: 'fashion_retail' }
  data.customers[0].displayName = 'Synthetic customer'
  const assortment = [
    { name: 'Men’s cotton kurta', category: 'Men', sku: 'J-TEST-KURTA' },
    { name: 'Women’s unstitched outfit', category: 'Women', sku: 'J-TEST-OUTFIT' },
    { name: 'Fragrance gift set', category: 'Fragrance & Beauty', sku: 'J-TEST-FRAGRANCE' },
  ]
  data.products = data.products.map((product, i) => ({ ...product, ...assortment[i] }))
  data.profitabilityPlans[0].name = 'Synthetic reference assortment mix'
  const template = data.products[0]
  for (const [id, name, category, sku, price, cost, stock] of [
    ['teen-kurta', 'Teen embroidered kurta', 'Teens', 'J-TEEN-KURTA', 2800, 1400, 18],
    ['sandals', 'Leather-look sandals', 'Footwear', 'J-SANDAL', 4500, 2200, 12],
    ['scarf', 'Printed scarf', 'Accessories', 'J-SCARF', 1800, 800, 30],
  ] as const) {
    const productId = `reference-${id}`
    data.products.push({ ...template, id: productId, name, category, sku, sellingPriceMinor: price * 100, purchaseCostMinor: cost * 100, totalVariableCostMinor: cost * 100 + template.packagingCostMinor + template.deliveryCostMinor + template.otherVariableCostMinor, openingStock: stock, physicalStock: stock, reservedStock: 0 })
    data.productCostHistory.push({ ...data.productCostHistory[0], id: `cost-${productId}`, productId, purchaseCostMinor: cost * 100 })
  }
  const migrated = migrateSharedBusinessData(data).data
  const first = migrated.productVariants![0]
  first.displayName = 'Navy / M'
  first.attributes = { color: 'Navy', size: 'M' }
  migrated.productVariants!.push({ ...first, id: 'j-test-kurta-large', sku: 'J-TEST-KURTA-L', displayName: 'Navy / L', attributes: { color: 'Navy', size: 'L' }, physicalStock: 0 })
  migrated.locations![0].name = 'Main retail store'
  migrated.locations!.push({ ...migrated.locations![0], id: 'reference-warehouse', name: 'Stock warehouse', kind: 'warehouse', isDefault: false })
  return migrated
}

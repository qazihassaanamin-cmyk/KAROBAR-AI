import VoiceAction from './VoiceAction'
import BarcodeScanner from './BarcodeScanner'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Barcode, FileSpreadsheet, MapPin, PackagePlus, Pencil, Printer, Search, Tag } from 'lucide-react'
import { buildBarcodeLabelHtml, findDuplicateBarcodes, findDuplicateSkus, generateVariantMatrixCombinations } from '../domain/catalogue'
import { parseImportFile, normalizeHeader } from '../services/importService'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData } from '../services/database'
import { adjustStockBalance, bulkUpdateProductVariants, saveLocation, saveProductFamily, updateParentProductMetadata, updateProductVariant } from '../services/catalogueRepository'
import type { ProductVariant, SharedBusinessData, VariantAttributes } from '../types/data'
import type { BulkVariantUpdate, ProductVariantDraft } from '../services/catalogueRepository'

const minorToRupees = (value: number) => (value / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })
const rupeesInputToMinor = (value: string) => Math.round((Number(value) || 0) * 100)
const splitValues = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean)

export default function CataloguePage() {
  const [step, setStep] = useState(0)
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '')
  const [selectedProductId, setSelectedProductId] = useState('')
  const [selectedVariantId, setSelectedVariantId] = useState('')
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false)
  const [showFamilyForm, setShowFamilyForm] = useState(false)
  const [showParentEditor, setShowParentEditor] = useState(false)
  const [showVariantForm, setShowVariantForm] = useState(false)
  const [showLocationForm, setShowLocationForm] = useState(false)
  const [bulkUpdates, setBulkUpdates] = useState<BulkVariantUpdate[] | null>(null)
  const [scannerOpen,setScannerOpen]=useState(false)
  const [barcodeQuery, setBarcodeQuery] = useState('')

  const refresh = async (): Promise<boolean> => {
    try {
      const saved = await getAllBusinessData()
      setData(saved)
      setSelectedProductId((current) => saved.products.some((product) => product.id === current) ? current : (saved.products[0]?.id ?? ''))
      setSelectedVariantId((current) => saved.productVariants?.some((variant) => variant.id === current) ? current : '')
      return true
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Catalogue data could not be loaded.')
      return false
    }
  }

  useEffect(() => {
    void setTimeout(() => void refresh(), 0)
    const refreshLatest = () => { void refresh() }
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshLatest)
    window.addEventListener('focus', refreshLatest)
    return () => {
      window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT, refreshLatest)
      window.removeEventListener('focus', refreshLatest)
    }
  }, [])

  const run = async (action: () => Promise<unknown>, success: string): Promise<boolean> => {
    try {
      await action()
      if (!await refresh()) return false
      setStatus(success)
      return true
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The catalogue change could not be saved.')
      return false
    }
  }

  const variants = data?.productVariants ?? []
  const balances = data?.stockBalances ?? []
  const selectedProduct = data?.products.find((product) => product.id === selectedProductId)
  const familyVariants = variants.filter((variant) => variant.productId === selectedProductId)
  const selectedVariant = familyVariants.find((variant) => variant.id === selectedVariantId) ?? familyVariants[0]
  const duplicateBarcodes = findDuplicateBarcodes(variants)
  const duplicateSkus = findDuplicateSkus(variants)
  const filteredProducts = (data?.products ?? []).filter((product) => {
    const text = `${product.name} ${product.sku} ${product.category ?? ''} ${product.brand ?? ''} ${(product.tags ?? []).join(' ')}`.toLowerCase()
    const variantText = variants.filter((variant) => variant.productId === product.id)
      .map((variant) => `${variant.sku} ${variant.barcode ?? ''} ${variant.displayName}`).join(' ').toLowerCase()
    return `${text} ${variantText}`.includes(search.toLowerCase())
  })

  const printLabels = (items: ProductVariant[]) => {
    if (!selectedProduct || !items.length) return
    const html = buildBarcodeLabelHtml(items.map((variant) => ({
      productName: selectedProduct.name,
      variantName: variant.displayName,
      sku: variant.sku,
      barcode: variant.barcode,
      sellingPriceMinor: variant.sellingPriceMinor,
    })))
    const labelWindow = window.open('', '_blank', 'width=850,height=700')
    if (!labelWindow) {
      setStatus('Allow pop-ups to print SKU labels.')
      return
    }
    labelWindow.document.write(html)
    labelWindow.document.close()
  }

  const lookupBarcode = async (code=barcodeQuery) => {
    try {
      const matches = await import('../services/catalogueRepository').then(({ lookupVariantByBarcode }) => lookupVariantByBarcode(code))
      if (matches.length === 0) {
        setStatus('No variant matches that barcode.')
      } else if (matches.length > 1) {
        setStatus(`Barcode is duplicated across ${matches.map((variant) => variant.sku).join(', ')}. Resolve the duplicate before scanning.`)
      } else {
        setSelectedProductId(matches[0].productId); setStep(1)
        setSelectedVariantId(matches[0].id)
        setSearch('')
        setStatus(`Found ${matches[0].sku} · ${matches[0].displayName}.`)
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Barcode lookup failed.')
    }
  }

  const parseBulkFile = async (file: File) => {
    try {
      const parsed = await parseImportFile(file)
      if (parsed.format !== 'csv') throw new Error('Bulk catalogue edits currently accept CSV files.')
      const rows = parsed.worksheets.CSV ?? []
      if (!rows.length) throw new Error('CSV has headers but no variant update rows.')
      const updates = rows.map((row, index): BulkVariantUpdate => {
        const values = new Map(Object.entries(row).map(([key, value]) => [normalizeHeader(key), String(value ?? '').trim()]))
        const sku = values.get('sku') ?? ''
        if (!sku) throw new Error(`Row ${index + 2}: SKU is required.`)
        const amount = (header: string) => {
          const value = values.get(header)
          if (!value) return undefined
          const numeric = Number(value.replace(/,/g, ''))
          if (!Number.isFinite(numeric) || numeric < 0) throw new Error(`Row ${index + 2}: ${header} must be a non-negative number.`)
          return Math.round(numeric * 100)
        }
        const whole = (header: string) => {
          const value = values.get(header)
          if (!value) return undefined
          const numeric = Number(value)
          if (!Number.isInteger(numeric) || numeric < 0) throw new Error(`Row ${index + 2}: ${header} must be a non-negative whole number.`)
          return numeric
        }
        return {
          sku,
          barcode: values.get('barcode') || undefined,
          sellingPriceMinor: amount('selling_price_pkr'),
          purchaseCostMinor: amount('purchase_cost_pkr'),
          packagingCostMinor: amount('packaging_cost_pkr'),
          deliveryCostMinor: amount('delivery_cost_pkr'),
          otherVariableCostMinor: amount('other_variable_cost_pkr'),
          reorderLevel: whole('reorder_level'),
        }
      })
      setBulkUpdates(updates)
      setStatus(`${updates.length} variant row(s) ready. Review the CSV before applying updates.`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The catalogue CSV could not be read.')
      setBulkUpdates(null)
    }
  }

  const downloadBulkTemplate = () => {
    const csv = 'sku,selling_price_pkr,purchase_cost_pkr,packaging_cost_pkr,delivery_cost_pkr,other_variable_cost_pkr,reorder_level,barcode\r\n'
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'karobar-iq-variant-bulk-edit-template.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (!data) return <div className="page-content module-content"><p>Loading product catalogue…</p></div>

  return (
    <div className="page-content sales-page catalogue-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />PRODUCT CATALOGUE</div>
          <h1>Product Catalogue</h1>
          <p className="page-description">Manage products, sizes, colours, prices and stock.</p>
        </div>
        <VoiceAction kind="product" label="Speak to add product" onSaved={()=>void refresh()}/>
      </div>

      {status && <div className="data-status sales-status" role="status"><span>{status}</span><button type="button" aria-label="Dismiss message" onClick={() => setStatus('')}>×</button></div>}

      {duplicateBarcodes.length > 0 && (
        <div className="data-status sales-status" role="status">
          <Barcode size={15} />
          <span>{duplicateBarcodes.length} duplicate barcode value(s) detected. Review the affected SKUs below.</span>
        </div>
      )}
      {duplicateSkus.length > 0 && <div className="data-status sales-status" role="alert"><Tag size={15} /><span>{duplicateSkus.length} duplicate SKU value(s) found in existing records: {duplicateSkus.map((issue) => issue.sku).join(', ')}. Correct these before further edits.</span></div>}

      <nav className="workflow-nav" aria-label="Catalogue workflow">{['Products', 'Variants', 'Variant details', 'Stock by location'].map((label, index) => <button type="button" key={label} aria-current={step === index ? "step" : undefined} disabled={index === 1 ? !selectedProduct : index > 1 ? !selectedVariant : false} onClick={() => setStep(index)}><span className="workflow-number">{index + 1}</span>{label}</button>)}</nav>
      <section className="sales-section catalogue-list-section" hidden={step !== 0}>
        <div className="sales-section-header">
          <div><span className="section-kicker">CATALOGUE</span><h2>Product groups</h2></div>
          <button className="button-primary" type="button" onClick={() => setShowFamilyForm((show) => !show)}><PackagePlus size={15} /><span className="catalogue-add-desktop">{showFamilyForm ? 'Close family form' : 'Create product family'}</span><span className="catalogue-add-mobile">{showFamilyForm ? 'Cancel' : 'Add product'}</span></button>
        </div>
        {showFamilyForm && <ProductFamilyForm
          suppliers={data.suppliers}
          onCancel={() => setShowFamilyForm(false)}
          onSave={(draft) => void run(() => saveProductFamily(draft), 'Product family and variants saved.').then((saved) => { if (saved) setShowFamilyForm(false) })}
        />}
        <button type="button" className="mobile-filter-toggle mobile-catalogue-toggle" aria-expanded={mobileToolsOpen} aria-controls="catalogue-extra-tools" onClick={() => setMobileToolsOpen(v => !v)}>Barcode &amp; import tools <span aria-hidden="true">{mobileToolsOpen ? '−' : '+'}</span></button>
        <div className={'catalogue-extra-tools' + (mobileToolsOpen ? ' mobile-tools-open' : '')} id="catalogue-extra-tools"><div className="catalogue-toolbar">
          <label className="search-field"><Search size={15} /><input value={barcodeQuery} onChange={(event) => setBarcodeQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void lookupBarcode() } }} placeholder="Scan or enter exact barcode" /></label>
          <button className="secondary-button" type="button" onClick={() => void lookupBarcode()} disabled={!barcodeQuery.trim()}><Barcode size={15} />Find barcode</button>
          <button className="secondary-button" type="button" onClick={()=>setScannerOpen(true)}>Scan barcode</button>
          {scannerOpen&&<BarcodeScanner onClose={()=>setScannerOpen(false)} onScan={code=>{setBarcodeQuery(code);void lookupBarcode(code)}}/>}
          <label className="secondary-button catalogue-file-button"><FileSpreadsheet size={15} />Import bulk edits<input className="visually-hidden" type="file" accept=".csv,text/csv" onChange={(event) => { const file = event.target.files?.[0]; if (file) void parseBulkFile(file); event.currentTarget.value = '' }} /></label>
          <button className="secondary-button" type="button" onClick={downloadBulkTemplate}>Download CSV template</button>
          {bulkUpdates && <button className="button-primary" type="button" onClick={() => void run(() => bulkUpdateProductVariants(bulkUpdates), `${bulkUpdates.length} variant(s) updated.`).then((saved) => { if (saved) setBulkUpdates(null) })}>Apply {bulkUpdates.length} updates</button>}
        </div>
        <details className="inline-help"><summary>CSV import format</summary><p className="section-aside">CSV columns: sku, selling_price_pkr, purchase_cost_pkr, packaging_cost_pkr, delivery_cost_pkr, other_variable_cost_pkr, reorder_level, barcode. Blank values are left unchanged.</p></details></div>
        <label className="search-field catalogue-product-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search products by name, SKU, barcode, category or brand" placeholder="Search products, SKU or barcode" /></label>
        <div className="responsive-table">
          <table>
            <thead><tr><th>Product group</th><th>Category / brand</th><th>Variants</th><th>On hand</th><th>Default supplier</th></tr></thead>
            <tbody>{filteredProducts.map((product) => {
              const count = variants.filter((variant) => variant.productId === product.id).length
              return <tr key={product.id} className={product.id === selectedProductId ? 'selected-row' : ''}>
                <td><button className="text-button" type="button" onClick={() => { setSelectedProductId(product.id); setSelectedVariantId(''); setStep(1) }}><strong>{product.name}</strong></button><small>{product.sku}{product.tags?.length ? ` · ${product.tags.join(', ')}` : ''}</small></td>
                <td>{[product.category, product.brand].filter(Boolean).join(' / ') || '—'}</td>
                <td>{count}</td>
                <td>{product.physicalStock} <span className={product.physicalStock <= product.reorderLevel ? 'stock-status low' : 'stock-status'}>{product.physicalStock <= product.reorderLevel ? 'Low' : 'Available'}</span></td>
                <td>{data.suppliers.find((supplier) => supplier.id === product.defaultSupplierId)?.name ?? '—'}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
      </section>

      {selectedProduct && (
        <section className="sales-section" hidden={step !== 1}>
          <div className="sales-section-header">
            <div><span className="section-kicker">ITEMS FOR SALE</span><h2>{selectedProduct.name}</h2></div>
            <div className="form-actions">
              <button className="secondary-button" type="button" onClick={() => printLabels(familyVariants)} disabled={!familyVariants.length}><Printer size={15} />Print labels</button>
              <button className="secondary-button" type="button" onClick={() => setShowLocationForm((show) => !show)}><MapPin size={15} />{showLocationForm ? 'Close locations' : 'Locations'}</button>
              <button className="secondary-button" type="button" onClick={() => setShowParentEditor((show) => !show)}><Pencil size={15} />{showParentEditor ? 'Close details' : 'Edit parent'}</button>
              <button className="button-primary" type="button" onClick={() => setShowVariantForm((show) => !show)}><Tag size={15} />{showVariantForm ? 'Close variant form' : 'Add variant'}</button>
            </div>
          </div>
          {showParentEditor && <ParentMetadataForm key={selectedProduct.id} product={selectedProduct} suppliers={data.suppliers} onCancel={() => setShowParentEditor(false)} onSave={(draft) => void run(() => updateParentProductMetadata({ ...draft, productId: selectedProduct.id }), 'Parent product details saved.').then((saved) => { if (saved) setShowParentEditor(false) })} />}
          {showLocationForm && <LocationForm onCancel={() => setShowLocationForm(false)} onSave={(draft) => void run(() => saveLocation(draft), 'Stock location saved.').then((saved) => { if (saved) setShowLocationForm(false) })} />}
          {showVariantForm && <SingleVariantForm
            parentName={selectedProduct.name}
            defaultSupplierId={selectedProduct.defaultSupplierId}
            suppliers={data.suppliers}
            onCancel={() => setShowVariantForm(false)}
            onSave={(draft) => void run(() => saveProductFamily({
              id: selectedProduct.id,
              name: selectedProduct.name,
              description: selectedProduct.description,
              category: selectedProduct.category,
              brand: selectedProduct.brand,
              defaultSupplierId: selectedProduct.defaultSupplierId,
              season: selectedProduct.season,
              tags: selectedProduct.tags,
              imageUrls: selectedProduct.imageUrls,
              variants: [draft],
            }), 'Variant saved to the product family.').then((saved) => { if (saved) setShowVariantForm(false) })}
          />}
          <div className="responsive-table">
            <table>
              <thead><tr><th>Variant</th><th>SKU</th><th>Barcode</th><th>Price</th><th>Unit cost</th><th>Low-stock level</th><th>Stock by location</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>{familyVariants.map((variant) => {
                const variantBalances = balances.filter((balance) => balance.variantId === variant.id)
                const duplicate = duplicateBarcodes.some((issue) => issue.variantIds.includes(variant.id))
                return <tr key={variant.id} className={variant.id === selectedVariant?.id ? 'selected-row' : ''}>
                  <td><button className="text-button" type="button" onClick={() => { setSelectedVariantId(variant.id); setStep(2) }}><strong>{variant.displayName}</strong></button></td>
                  <td>{variant.sku}</td><td>{variant.barcode ?? '—'}{duplicate && <span className="stock-status low">Duplicate</span>}</td>
                  <td>PKR {minorToRupees(variant.sellingPriceMinor)}</td>
                  <td>PKR {minorToRupees(variant.purchaseCostMinor + (variant.landedCost?.importCostMinor ?? 0) + (variant.landedCost?.inboundTransportMinor ?? 0) + (variant.landedCost?.otherLandedCostMinor ?? 0))}</td>
                  <td>{variant.reorderLevel}</td>
                  <td>{variantBalances.map((balance) => `${data.locations?.find((location) => location.id === balance.locationId)?.name ?? 'Location'}: ${balance.onHand} (${balance.reserved} reserved)`).join(' · ') || 'No balances'}</td>
                  <td><button className="text-button" type="button" onClick={() => { setSelectedVariantId(variant.id); setStep(2) }}>Inspect</button></td>
                </tr>
              })}</tbody>
            </table>
          </div>
        </section>
      )}

      {selectedVariant && (
        <section className="sales-section" hidden={step < 2}>
          <div className="sales-section-header"><div><span className="section-kicker">ITEM DETAILS</span><h2>{selectedVariant.sku} - {selectedVariant.displayName}</h2></div><button className="secondary-button" type="button" onClick={() => printLabels([selectedVariant])}><Printer size={14} />Print this label</button></div>
          <VariantEditor stockView={step === 3} key={selectedVariant.id} variant={selectedVariant} suppliers={data.suppliers} locations={data.locations ?? []} balances={balances.filter((balance) => balance.variantId === selectedVariant.id)} costHistory={data.productCostHistory.filter((entry) => entry.variantId === selectedVariant.id)} onSave={(draft) => void run(() => updateProductVariant(selectedVariant.id, draft), 'Variant details saved.')} onAdjust={(locationId, quantityChange, note) => void run(() => adjustStockBalance({ variantId: selectedVariant.id, locationId, quantityChange, note }), 'Stock adjustment saved.')} />
        </section>
      )}
      <div className="workflow-footer"><button type="button" className="secondary-button" disabled={step === 0} onClick={() => setStep(step - 1)}>Previous</button><button type="button" className="button-primary" disabled={step === 3 || (step === 0 && !selectedProduct) || (step === 1 && !selectedVariant)} onClick={() => setStep(step + 1)}>Next</button></div>
    </div>
  )
}

function ProductFamilyForm({ suppliers, onCancel, onSave }: {
  suppliers: SharedBusinessData['suppliers']
  onCancel: () => void
  onSave: (draft: Parameters<typeof saveProductFamily>[0]) => void
}) {
  const [name, setName] = useState('')
  const [baseSku, setBaseSku] = useState('')
  const [category, setCategory] = useState('')
  const [brand, setBrand] = useState('')
  const [defaultSupplierId, setDefaultSupplierId] = useState('')
  const [colors, setColors] = useState('')
  const [sizes, setSizes] = useState('')
  const [styles, setStyles] = useState('')
  const [materials, setMaterials] = useState('')
  const [packs, setPacks] = useState('')
  const [tags, setTags] = useState('')
  const [images, setImages] = useState('')
  const [sellingPrice, setSellingPrice] = useState('')
  const [purchaseCost, setPurchaseCost] = useState('')
  const [packagingCost, setPackagingCost] = useState('0')
  const [deliveryCost, setDeliveryCost] = useState('0')
  const [otherCost, setOtherCost] = useState('0')
  const [initialStock, setInitialStock] = useState('0')
  const [reorderLevel, setReorderLevel] = useState('0')
  const combinations = useMemo(() => generateVariantMatrixCombinations({
    colors: splitValues(colors),
    sizes: splitValues(sizes),
    styles: splitValues(styles),
    materials: splitValues(materials),
    packs: splitValues(packs),
  }), [colors, sizes, styles, materials, packs])
  const tooMany = combinations.length > 200
  const skuPreview = combinations.slice(0, 8).map((combination) => `${baseSku.trim().toUpperCase()}${combination.skuSuffix ? `-${combination.skuSuffix}` : ''}`)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (tooMany) return
    onSave({
      name,
      category,
      brand,
      defaultSupplierId: defaultSupplierId || undefined,
      tags: splitValues(tags),
      imageUrls: images.split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
      variants: combinations.map((combination): ProductVariantDraft => ({
        displayName: combination.displayName,
        attributes: combination.attributes,
        sku: `${baseSku.trim().toUpperCase()}${combination.skuSuffix ? `-${combination.skuSuffix}` : ''}`,
        sellingPriceMinor: rupeesInputToMinor(sellingPrice),
        purchaseCostMinor: rupeesInputToMinor(purchaseCost),
        packagingCostMinor: rupeesInputToMinor(packagingCost),
        deliveryCostMinor: rupeesInputToMinor(deliveryCost),
        otherVariableCostMinor: rupeesInputToMinor(otherCost),
        reorderLevel: Number(reorderLevel),
        initialStock: Number(initialStock),
        active: true,
      })),
    })
  }

  return <form className="editor-panel" onSubmit={submit}>
    <div className="form-grid">
      <label>Product name<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>SKU prefix<input required value={baseSku} onChange={(event) => setBaseSku(event.target.value)} /></label>
      <label>Category<input value={category} onChange={(event) => setCategory(event.target.value)} /></label>
      <label>Brand<input value={brand} onChange={(event) => setBrand(event.target.value)} /></label>
      <label>Default supplier<select value={defaultSupplierId} onChange={(event) => setDefaultSupplierId(event.target.value)}><option value="">Not set</option>{suppliers.map((supplier) => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
      <label>Colors (comma separated)<input value={colors} onChange={(event) => setColors(event.target.value)} placeholder="Black, Navy" /></label>
      <label>Sizes (comma separated)<input value={sizes} onChange={(event) => setSizes(event.target.value)} placeholder="S, M, L" /></label>
      <label>Styles (comma separated)<input value={styles} onChange={(event) => setStyles(event.target.value)} /></label>
      <label>Materials (comma separated)<input value={materials} onChange={(event) => setMaterials(event.target.value)} /></label>
      <label>Pack options (comma separated)<input value={packs} onChange={(event) => setPacks(event.target.value)} /></label>
      <label>Selling price per variant (PKR)<input required type="number" min="0" step="0.01" value={sellingPrice} onChange={(event) => setSellingPrice(event.target.value)} /></label>
      <label>Purchase cost per variant (PKR)<input required type="number" min="0" step="0.01" value={purchaseCost} onChange={(event) => setPurchaseCost(event.target.value)} /></label>
      <label>Packaging cost (PKR)<input type="number" min="0" step="0.01" value={packagingCost} onChange={(event) => setPackagingCost(event.target.value)} /></label>
      <label>Delivery cost (PKR)<input type="number" min="0" step="0.01" value={deliveryCost} onChange={(event) => setDeliveryCost(event.target.value)} /></label>
      <label>Other variable cost (PKR)<input type="number" min="0" step="0.01" value={otherCost} onChange={(event) => setOtherCost(event.target.value)} /></label>
      <label>Opening units per variant<input type="number" min="0" step="1" value={initialStock} onChange={(event) => setInitialStock(event.target.value)} /></label>
      <label>Low-stock level per variant<input type="number" min="0" step="1" value={reorderLevel} onChange={(event) => setReorderLevel(event.target.value)} /></label>
      <label>Tags (comma separated)<input value={tags} onChange={(event) => setTags(event.target.value)} /></label>
      <label>Image URLs (one per line)<textarea value={images} onChange={(event) => setImages(event.target.value)} rows={2} /></label>
    </div>
    <div className="data-status" role="status">
      <span>{tooMany ? 'Matrix is limited to 200 variants per save.' : `${combinations.length} variant(s) will be created. Example SKUs: ${skuPreview.join(', ') || '—'}`}</span>
    </div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit" disabled={tooMany || !combinations.length}>Create products and options</button></div>
  </form>
}

function ParentMetadataForm({ product, suppliers, onCancel, onSave }: {
  product: SharedBusinessData['products'][number]
  suppliers: SharedBusinessData['suppliers']
  onCancel: () => void
  onSave: (draft: { name: string; description?: string; category?: string; brand?: string; defaultSupplierId?: string; season?: string; tags: string[]; imageUrls: string[] }) => void
}) {
  const [name, setName] = useState(product.name)
  const [description, setDescription] = useState(product.description ?? '')
  const [category, setCategory] = useState(product.category ?? '')
  const [brand, setBrand] = useState(product.brand ?? '')
  const [defaultSupplierId, setDefaultSupplierId] = useState(product.defaultSupplierId ?? '')
  const [season, setSeason] = useState(product.season ?? '')
  const [tags, setTags] = useState((product.tags ?? []).join(', '))
  const [images, setImages] = useState((product.imageUrls ?? []).join('\n'))
  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    onSave({ name, description, category, brand, defaultSupplierId: defaultSupplierId || undefined, season, tags: splitValues(tags), imageUrls: images.split(/\r?\n/).map((url) => url.trim()).filter(Boolean) })
  }}>
    <div className="form-grid">
      <label>Product name<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Category<input value={category} onChange={(event) => setCategory(event.target.value)} /></label>
      <label>Brand<input value={brand} onChange={(event) => setBrand(event.target.value)} /></label>
      <label>Default supplier<select value={defaultSupplierId} onChange={(event) => setDefaultSupplierId(event.target.value)}><option value="">Not set</option>{suppliers.map((supplier) => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
      <label>Season<input value={season} onChange={(event) => setSeason(event.target.value)} /></label>
      <label>Tags (comma separated)<input value={tags} onChange={(event) => setTags(event.target.value)} /></label>
      <label>Description<textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label>Image URLs (one per line)<textarea rows={2} value={images} onChange={(event) => setImages(event.target.value)} /></label>
    </div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save product details</button></div>
  </form>
}

function SingleVariantForm({ parentName, defaultSupplierId, suppliers, onCancel, onSave }: {
  parentName: string
  defaultSupplierId?: string
  suppliers: SharedBusinessData['suppliers']
  onCancel: () => void
  onSave: (draft: ProductVariantDraft) => void
}) {
  const [displayName, setDisplayName] = useState('')
  const [sku, setSku] = useState('')
  const [barcode, setBarcode] = useState('')
  const [price, setPrice] = useState('')
  const [cost, setCost] = useState('')
  const [stock, setStock] = useState('0')
  const [reorder, setReorder] = useState('0')
  const [supplierId, setSupplierId] = useState(defaultSupplierId ?? '')
  return <form className="editor-panel" onSubmit={(event) => {
    event.preventDefault()
    onSave({
      displayName,
      attributes: {},
      sku,
      barcode,
      sellingPriceMinor: rupeesInputToMinor(price),
      purchaseCostMinor: rupeesInputToMinor(cost),
      packagingCostMinor: 0,
      deliveryCostMinor: 0,
      otherVariableCostMinor: 0,
      reorderLevel: Number(reorder),
      initialStock: Number(stock),
      preferredSupplierId: supplierId || undefined,
    })
  }}>
    <p className="section-aside">Adding a sellable SKU to {parentName}.</p>
    <div className="form-grid">
      <label>Variant name<input required value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
      <label>SKU<input required value={sku} onChange={(event) => setSku(event.target.value)} /></label>
      <label>Barcode (optional)<input value={barcode} onChange={(event) => setBarcode(event.target.value)} /></label>
      <label>Selling price (PKR)<input required type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
      <label>Purchase cost (PKR)<input required type="number" min="0" step="0.01" value={cost} onChange={(event) => setCost(event.target.value)} /></label>
      <label>Opening stock<input type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} /></label>
      <label>Low-stock level<input type="number" min="0" step="1" value={reorder} onChange={(event) => setReorder(event.target.value)} /></label>
      <label>Preferred supplier<select value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Not set</option>{suppliers.map((supplier) => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
    </div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save variant</button></div>
  </form>
}

function VariantEditor({ stockView, variant, suppliers, locations, balances, costHistory, onSave, onAdjust }: {
  stockView: boolean
  variant: ProductVariant
  suppliers: SharedBusinessData['suppliers']
  locations: NonNullable<SharedBusinessData['locations']>
  balances: NonNullable<SharedBusinessData['stockBalances']>
  costHistory: SharedBusinessData['productCostHistory']
  onSave: (draft: Omit<ProductVariantDraft, 'id' | 'initialStock'>) => void
  onAdjust: (locationId: string, quantityChange: number, note: string) => void
}) {
  const [displayName, setDisplayName] = useState(variant.displayName)
  const [sku, setSku] = useState(variant.sku)
  const [barcode, setBarcode] = useState(variant.barcode ?? '')
  const [price, setPrice] = useState(String(variant.sellingPriceMinor / 100))
  const [cost, setCost] = useState(String(variant.purchaseCostMinor / 100))
  const [packaging, setPackaging] = useState(String(variant.packagingCostMinor / 100))
  const [delivery, setDelivery] = useState(String(variant.deliveryCostMinor / 100))
  const [other, setOther] = useState(String(variant.otherVariableCostMinor / 100))
  const [reorder, setReorder] = useState(String(variant.reorderLevel))
  const [weight, setWeight] = useState(variant.weightGrams === undefined ? '' : String(variant.weightGrams))
  const [supplierId, setSupplierId] = useState(variant.preferredSupplierId ?? '')
  const [adjustLocationId, setAdjustLocationId] = useState(locations.find((location) => location.isDefault)?.id ?? locations[0]?.id ?? '')
  const [adjustment, setAdjustment] = useState('')
  const [adjustmentNote, setAdjustmentNote] = useState('')
  const [formError, setFormError] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    onSave({
      displayName,
      attributes: variant.attributes as VariantAttributes,
      sku,
      barcode,
      sellingPriceMinor: rupeesInputToMinor(price),
      purchaseCostMinor: rupeesInputToMinor(cost),
      packagingCostMinor: rupeesInputToMinor(packaging),
      deliveryCostMinor: rupeesInputToMinor(delivery),
      otherVariableCostMinor: rupeesInputToMinor(other),
      reorderLevel: Number(reorder),
      weightGrams: weight ? Number(weight) : undefined,
      preferredSupplierId: supplierId || undefined,
      active: variant.active,
    })
  }
  const submitAdjustment = (event: FormEvent) => {
    event.preventDefault()
    const quantity = Number(adjustment)
    if (!Number.isInteger(quantity) || quantity === 0 || !adjustLocationId || !adjustmentNote.trim()) {
      setFormError('Enter a non-zero whole-unit change, a location and a reason.')
      return
    }
    onAdjust(adjustLocationId, quantity, adjustmentNote)
    setAdjustment('')
    setAdjustmentNote('')
  }

  return <>
    <form className="editor-panel" hidden={stockView} onSubmit={submit}>
      <div className="form-grid">
        <label>Variant name<input required value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
        <label>SKU<input required value={sku} onChange={(event) => setSku(event.target.value)} /></label>
        <label>Barcode<input value={barcode} onChange={(event) => setBarcode(event.target.value)} /></label>
        <label>Selling price (PKR)<input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
        <label>Purchase cost (PKR)<input type="number" min="0" step="0.01" value={cost} onChange={(event) => setCost(event.target.value)} /></label>
        <label>Packaging cost (PKR)<input type="number" min="0" step="0.01" value={packaging} onChange={(event) => setPackaging(event.target.value)} /></label>
        <label>Delivery cost (PKR)<input type="number" min="0" step="0.01" value={delivery} onChange={(event) => setDelivery(event.target.value)} /></label>
        <label>Other variable cost (PKR)<input type="number" min="0" step="0.01" value={other} onChange={(event) => setOther(event.target.value)} /></label>
        <label>Low-stock level<input type="number" min="0" step="1" value={reorder} onChange={(event) => setReorder(event.target.value)} /></label>
        <label>Weight (grams)<input type="number" min="0" step="1" value={weight} onChange={(event) => setWeight(event.target.value)} /></label>
        <label>Preferred supplier<select value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Not set</option>{suppliers.map((supplier) => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
      </div>
      <div className="form-actions"><button className="button-primary" type="submit">Save variant details</button></div>
    </form>
    <form className="editor-panel" hidden={!stockView} onSubmit={submitAdjustment}>
      <h3>Adjust stock by location</h3>
      <div className="form-grid">
        <label>Location<select required value={adjustLocationId} onChange={(event) => setAdjustLocationId(event.target.value)}>{locations.filter((location) => location.active).map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label>
        <label>Change in units<input type="number" step="1" value={adjustment} onChange={(event) => setAdjustment(event.target.value)} placeholder="+5 or -2" /></label>
        <label>Reason<input required value={adjustmentNote} onChange={(event) => setAdjustmentNote(event.target.value)} /></label>
      </div>
      <div className="responsive-table"><table><thead><tr><th>Location</th><th>On hand</th><th>Reserved</th><th>Incoming</th><th>Damaged / held</th></tr></thead><tbody>{balances.map((balance) => <tr key={balance.id}><td>{locations.find((location) => location.id === balance.locationId)?.name ?? balance.locationId}</td><td>{balance.onHand}</td><td>{balance.reserved}</td><td>{balance.incoming}</td><td>{balance.damagedQuarantined}</td></tr>)}</tbody></table></div>
      {formError && <p className="data-status" role="alert">{formError}</p>}
      <div className="form-actions"><button className="secondary-button" type="submit">Save stock adjustment</button></div>
    </form>
    <div className="responsive-table" hidden={stockView}><table><thead><tr><th>Cost history</th><th>Date</th><th>Purchase cost</th><th>Full cost per item</th><th>Source</th><th>Note</th></tr></thead><tbody>{costHistory.slice().sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)).map((entry) => <tr key={entry.id}><td>{entry.goodsReceiptId ? 'Goods receipt' : 'Cost record'}</td><td>{entry.effectiveDate}</td><td>PKR {minorToRupees(entry.purchaseCostMinor)}</td><td>{entry.landedUnitCostMinor === undefined ? '—' : `PKR ${minorToRupees(entry.landedUnitCostMinor)}`}</td><td>{entry.source}</td><td>{entry.note ?? '—'}</td></tr>)}</tbody></table></div>
  </>
}

function LocationForm({ onCancel, onSave }: { onCancel: () => void; onSave: (input: { name: string; kind: 'shop' | 'warehouse' | 'stockroom' }) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'shop' | 'warehouse' | 'stockroom'>('warehouse')
  return <form className="editor-panel" onSubmit={(event) => { event.preventDefault(); onSave({ name, kind }) }}>
    <div className="form-grid"><label>Location name<input required value={name} onChange={(event) => setName(event.target.value)} /></label><label>Location type<select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}><option value="shop">Shop</option><option value="warehouse">Warehouse</option><option value="stockroom">Stockroom</option></select></label></div>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Add location</button></div>
  </form>
}


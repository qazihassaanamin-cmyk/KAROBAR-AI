import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, FlaskConical, RotateCcw, Scale } from 'lucide-react'
import { calculateProfitability, calculateWholeMixIllustration, nextExactMixUnits } from '../domain/profitability'
import type { ProfitabilityInputs, ProfitabilityProductInput } from '../domain/profitability'
import { calculateSkuProfitability } from '../domain/skuProfitability'
import { calculateShopProfitBridge } from '../domain/shopFinanceIntegration'
import { getAllBusinessData } from '../services/database'
import type { SharedBusinessData } from '../types/data'

const money = (minor: number | null, fractionDigits = 0) => minor === null ? '—' : new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(minor / 100)
const rupeesToMinor = (value: string) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.round(Math.max(0, parsed) * 100) : 0
}
const minorToRupees = (value: number) => String(Math.round(value / 100))
const fixedExpenseLabels: Record<string, string> = { rent: 'Rent', salaries: 'Salaries', utilities: 'Utilities', other_fixed: 'Other fixed expenses' }

type FixedExpenseInput = { id: string; label: string; amountMinor: number }
type LabState = { products: ProfitabilityProductInput[]; expenses: FixedExpenseInput[]; targetProfitMinor: number; plannedMonthlyUnits: number }

function stateFromData(data: SharedBusinessData): LabState {
  const plan = data.profitabilityPlans[0]
  const savedMix = plan?.exactWholeProductMix ?? []
  const mixByProduct = new Map(savedMix.map((item) => [item.productId, item.quantity]))
  const mixTotal = savedMix.reduce((sum, item) => sum + item.quantity, 0) || 160
  const products = data.products.filter((product) => product.active).map((product) => {
    const itemQuantity = mixByProduct.get(product.id) ?? 0
    const fallbackMix = product.id === 'product-sh-blk' ? 50 : product.id === 'product-tr-blu' ? 30 : 20
    return {
      id: product.id,
      name: product.name,
      sellingPriceMinor: product.sellingPriceMinor,
      discountMinor: 0,
      purchaseCostMinor: product.purchaseCostMinor,
      packagingCostMinor: product.packagingCostMinor,
      deliveryCostMinor: product.deliveryCostMinor,
      paymentFeeMinor: 0,
      otherVariableCostMinor: product.otherVariableCostMinor,
      mixPercent: itemQuantity > 0 ? itemQuantity / mixTotal * 100 : fallbackMix,
      included: true,
    }
  })
  const expenses = data.expenses.filter((expense) => ['rent', 'salaries', 'utilities', 'other_fixed'].includes(expense.category))
    .map((expense) => ({ id: expense.id, label: fixedExpenseLabels[expense.category], amountMinor: expense.amountMinor }))
  const targetUnits = plan?.exactWholeProductMix.reduce((sum, item) => sum + item.quantity, 0) ?? 160
  return {
    products,
    expenses,
    targetProfitMinor: plan?.targetOperatingProfitMinor ?? 10_000_000,
    plannedMonthlyUnits: targetUnits,
  }
}

function toCalculation(state: LabState): ProfitabilityInputs {
  return {
    products: state.products,
    monthlyFixedCostMinor: state.expenses.reduce((sum, expense) => sum + expense.amountMinor, 0),
    targetProfitMinor: state.targetProfitMinor,
    plannedMonthlyUnits: state.plannedMonthlyUnits,
  }
}

function ResultValue({ label, value, note, warning = false }: { label: string; value: string; note: string; warning?: boolean }) {
  return <article className={warning ? 'profit-result warning' : 'profit-result'}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>
}

function ProfitabilityLabPage() {
  const [step, setStep] = useState(0)
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [baseline, setBaseline] = useState<LabState | null>(null)
  const [scenario, setScenario] = useState<LabState | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void getAllBusinessData().then((businessData) => {
      if (!active) return
      setData(businessData)
      const initial = stateFromData(businessData)
      setBaseline(initial)
      setScenario(initial)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Saved business data could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const baselineResult = useMemo(() => baseline ? calculateProfitability(toCalculation(baseline)) : null, [baseline])
  const scenarioResult = useMemo(() => scenario ? calculateProfitability(toCalculation(scenario)) : null, [scenario])
  const skuResult = useMemo(() => data && data.products.length ? calculateSkuProfitability(data) : null, [data])
  const actualBridge = useMemo(() => data ? calculateShopProfitBridge(data) : null, [data])

  if (loading) return <div className="page-content profitability-page"><p className="empty-copy">Loading shared product and expense records…</p></div>
  if (error) return <div className="page-content profitability-page"><div className="data-status" role="alert"><AlertTriangle size={16} />{error}</div></div>
  if (!data || !data.businessProfiles.length || !scenario || !baseline || !baselineResult || !scenarioResult) return <div className="page-content profitability-page"><div className="cash-empty-state"><FlaskConical size={22} /><h2>Create a business workspace to start</h2><p>Profitability Lab uses your shared product costs and monthly expenses. Create a business from the Dashboard, then add products and fixed expenses.</p></div></div>

  const mixTotal = scenarioResult.mixTotalPercent
  const setProduct = (id: string, patch: Partial<ProfitabilityProductInput>) => setScenario((current) => current ? ({ ...current, products: current.products.map((product) => product.id === id ? { ...product, ...patch } : product) }) : current)
  const setExpense = (id: string, amountMinor: number) => setScenario((current) => current ? ({ ...current, expenses: current.expenses.map((expense) => expense.id === id ? { ...expense, amountMinor } : expense) }) : current)
  const reset = () => setScenario(baseline)

  return (
    <div className="page-content profitability-page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" />PROFIT & COSTS</div><h1>Profitability Lab</h1><p className="page-description">See what you earn from each product and how many sales cover your costs.</p></div>
        <span className="preview-badge"><span />Planning model · PKR</span>
      </div>

      <nav className="workflow-nav" aria-label="Profitability views">{['Business profitability', 'Product & SKU economics', 'Break-even', 'What-if simulator'].map((label, index) => <button type="button" key={label} aria-current={step === index ? "step" : undefined}  onClick={() => setStep(index)}><span className="workflow-number">{index + 1}</span>{label}</button>)}</nav>
      <section className="profit-source-note" hidden={step < 2}><CheckCircle2 size={15} /><span>Starts with your shared product costs, fixed expenses and saved sales mix. Fee and discount assumptions start at Rs 0 until you enter them. If a COD fee is already included in Other variable, do not enter it again under Payment fee.</span></section>

      {actualBridge && <section className="profit-section" aria-labelledby="actual-bridge-heading" hidden={step !== 0}>
        <div className="sales-section-header"><div><span className="section-kicker">RECORDED SHOP PERFORMANCE · PKR</span><h2 id="actual-bridge-heading">How sales turn into profit</h2></div><span className="section-aside">Cost coverage {actualBridge.actualCostCoveragePercent === null ? 'unavailable' : `${actualBridge.actualCostCoveragePercent.toFixed(1)}% of sales`}</span></div>
        <div className="responsive-table"><table><thead><tr><th>Income or cost</th><th>Saved amount</th><th>Basis</th></tr></thead><tbody>
          {[
            ['Gross merchandise sales', actualBridge.grossSalesMinor, 'Order lines'],
            ['Discounts', -actualBridge.discountsMinor, 'Recorded line and order discounts'],
            ['Returns / refunds', -actualBridge.returnsMinor, 'Linked sale returns'],
            ['Net sales', actualBridge.netSalesMinor, 'Gross less discounts and refunds'],
            ['COGS', -actualBridge.cogsMinor, 'Sale-time/dated cost when available'],
            ['Gross profit', actualBridge.grossProfitMinor, 'Net sales less COGS'],
            ['Packaging', -actualBridge.packagingMinor, 'Recorded SKU packaging cost'],
            ['Courier fees', -actualBridge.courierFeesMinor, 'Explicit actual courier fees and categorized courier spend'],
            ['Payment processing fees', -actualBridge.paymentFeesMinor, 'Categorized recorded expense; no inferred rate'],
            ['Other variable costs', -actualBridge.otherVariableMinor, 'Recorded SKU-level variable cost'],
            ['Return handling', -actualBridge.returnHandlingMinor, 'Not separately recorded'],
            ['Damaged-stock write-off', -actualBridge.damagedWriteOffMinor, 'Damaged returned units at recorded cost'],
            ['Contribution', actualBridge.contributionMinor, 'Net sales less recorded variable costs'],
            ['Fixed operating costs', -actualBridge.fixedCostsMinor, 'PKR fixed-expense records'],
            ['Operating profit', actualBridge.operatingProfitMinor, 'Contribution less fixed costs and write-offs'],
          ].map(([label, amount, basis]) => <tr key={String(label)}><td>{label}</td><td className={Number(amount) < 0 ? 'cash-out' : ''}>{money(Number(amount))}</td><td>{basis}</td></tr>)}
        </tbody></table></div>
        <div className="profit-lower-grid"><div><h3>By parent product</h3><div className="responsive-table"><table><thead><tr><th>Product</th><th>Net sales</th><th>Cost of goods sold</th><th>Profit before fixed costs</th><th>Cost basis</th></tr></thead><tbody>{actualBridge.byParentProduct.map((row) => <tr key={row.id}><td>{row.label}</td><td>{money(row.netSalesMinor)}</td><td>{money(row.cogsMinor)}</td><td>{money(row.contributionMinor)}</td><td>{row.costBasis}</td></tr>)}</tbody></table></div></div>
          <div><h3>By SKU</h3><div className="responsive-table"><table><thead><tr><th>SKU</th><th>Net sales</th><th>Cost of goods sold</th><th>Profit before fixed costs</th><th>Cost basis</th></tr></thead><tbody>{actualBridge.bySku.map((row) => <tr key={row.id}><td>{row.label}</td><td>{money(row.netSalesMinor)}</td><td>{money(row.cogsMinor)}</td><td>{money(row.contributionMinor)}</td><td>{row.costBasis}</td></tr>)}</tbody></table></div></div>
          <div><h3>By category</h3><div className="responsive-table"><table><thead><tr><th>Category</th><th>Net sales</th><th>Profit before fixed costs</th></tr></thead><tbody>{actualBridge.byCategory.map((row) => <tr key={row.id}><td>{row.label}</td><td>{money(row.netSalesMinor)}</td><td>{money(row.contributionMinor)}</td></tr>)}</tbody></table></div></div>
          <div><h3>By channel</h3><div className="responsive-table"><table><thead><tr><th>Channel</th><th>Net sales</th><th>Profit before fixed costs</th></tr></thead><tbody>{actualBridge.byChannel.map((row) => <tr key={row.id}><td>{row.label}</td><td>{money(row.netSalesMinor)}</td><td>{money(row.contributionMinor)}</td></tr>)}</tbody></table></div></div></div>
        <ul className="profit-footnote">{actualBridge.caveats.map((note) => <li key={note}>{note}</li>)}</ul>
      </section>}

      <section className="profit-section" aria-labelledby="product-inputs-heading" hidden={step !== 3}>
        <div className="sales-section-header"><div><span className="section-kicker">PRODUCT PRICES & COSTS</span><h2 id="product-inputs-heading">Prices, costs and share of sales</h2></div><button className="secondary-button" type="button" onClick={reset}><RotateCcw size={13} /> Reset inputs</button></div>
        <div className="profit-product-list">
          {scenario.products.map((product) => {
            const itemResult = scenarioResult.products.find((item) => item.id === product.id)
            return <article className={`profit-product-card${product.included ? '' : ' excluded'}`} key={product.id}>
              <div className="profit-product-top"><label className="profit-select"><input type="checkbox" checked={product.included} onChange={(event) => setProduct(product.id, { included: event.target.checked })} /><span><strong>{product.name}</strong><small>{data.products.find((record) => record.id === product.id)?.sku}</small></span></label>
                <div className="profit-product-contribution"><small>Profit per item before fixed costs</small><strong>{money(itemResult?.contributionMinor ?? product.sellingPriceMinor - product.discountMinor - product.purchaseCostMinor - product.packagingCostMinor - product.deliveryCostMinor - product.paymentFeeMinor - product.otherVariableCostMinor)}</strong><span>Margin {itemResult?.contributionMarginPercent === null || itemResult?.contributionMarginPercent === undefined ? '—' : `${itemResult.contributionMarginPercent.toFixed(1)}%`}</span></div>
              </div>
              <div className="profit-input-grid">
                <label>Selling price (Rs)<input type="number" min="0" step="100" value={minorToRupees(product.sellingPriceMinor)} onChange={(event) => setProduct(product.id, { sellingPriceMinor: rupeesToMinor(event.target.value) })} /></label>
                <label>Per-unit discount (Rs)<input type="number" min="0" step="50" value={minorToRupees(product.discountMinor)} onChange={(event) => setProduct(product.id, { discountMinor: rupeesToMinor(event.target.value) })} /></label>
                <label>Purchase cost (Rs)<input type="number" min="0" step="100" value={minorToRupees(product.purchaseCostMinor)} onChange={(event) => setProduct(product.id, { purchaseCostMinor: rupeesToMinor(event.target.value) })} /></label>
                <label>Packaging (Rs)<input type="number" min="0" step="50" value={minorToRupees(product.packagingCostMinor)} onChange={(event) => setProduct(product.id, { packagingCostMinor: rupeesToMinor(event.target.value) })} /></label>
                <label>Delivery (Rs)<input type="number" min="0" step="50" value={minorToRupees(product.deliveryCostMinor)} onChange={(event) => setProduct(product.id, { deliveryCostMinor: rupeesToMinor(event.target.value) })} /></label>
                <label>COD / payment fee (Rs)<input type="number" min="0" step="50" value={minorToRupees(product.paymentFeeMinor)} onChange={(event) => setProduct(product.id, { paymentFeeMinor: rupeesToMinor(event.target.value) })} /></label>
                <label>Other cost per item (Rs)<input type="number" min="0" step="50" value={minorToRupees(product.otherVariableCostMinor)} onChange={(event) => setProduct(product.id, { otherVariableCostMinor: rupeesToMinor(event.target.value) })} /></label>
                <label>Sales mix (%)<input type="number" min="0" step="1" value={product.mixPercent} onChange={(event) => setProduct(product.id, { mixPercent: Math.max(0, Number(event.target.value) || 0) })} /></label>
              </div>
            </article>
          })}
        </div>
        <p className={`profit-mix-note${Math.abs(mixTotal - 100) > 0.01 ? ' mix-adjusted' : ''}`}>Selected sales mix: {mixTotal.toFixed(1)}%{Math.abs(mixTotal - 100) > 0.01 ? ` · adjusted to a total of 100% for this estimate` : ''}</p>
      </section>

      <section className="profit-lower-grid" hidden={step < 2}>
        <div className="profit-section fixed-expenses-section">
          <div className="sales-section-header"><div><span className="section-kicker">MONTHLY EXPENSES</span><h2>Fixed expenses</h2></div></div>
          <div className="fixed-expense-list">{scenario.expenses.map((expense) => <label className="fixed-expense-row" key={expense.id}><span>{expense.label}</span><span className="expense-input"><span>Rs</span><input aria-label={`${expense.label} monthly fixed expense`} type="number" min="0" step="500" value={minorToRupees(expense.amountMinor)} onChange={(event) => setExpense(expense.id, rupeesToMinor(event.target.value))} /></span></label>)}</div>
          <div className="fixed-expense-total"><span>Total monthly fixed expenses</span><strong>{money(scenarioResult.monthlyFixedCostMinor)}</strong></div>
          <div className="profit-target-row"><label>Target monthly profit (Rs)<input type="number" min="0" step="1000" value={minorToRupees(scenario.targetProfitMinor)} onChange={(event) => setScenario((current) => current ? { ...current, targetProfitMinor: rupeesToMinor(event.target.value) } : current)} /></label><label>Planned monthly sales (units)<input type="number" min="0" step="1" value={scenario.plannedMonthlyUnits} onChange={(event) => setScenario((current) => current ? { ...current, plannedMonthlyUnits: Math.max(0, Math.floor(Number(event.target.value) || 0)) } : current)} /></label></div>
        </div>

        <div className="profit-section mix-plan-section">
          <div className="sales-section-header"><div><span className="section-kicker">EXAMPLE SALES QUANTITIES</span><h2>Illustrative quantities</h2></div><span className="section-aside">Example quantities by product</span></div>
          <div className="mix-example-grid">
            {[
              { label: 'Break-even exact mix', units: nextExactMixUnits(scenarioResult.breakEvenWholeUnits ?? 0, scenarioResult.products.map((product) => ({ mixPercent: product.normalizedMixPercent }))) },
              { label: 'Target exact mix', units: nextExactMixUnits(scenarioResult.targetProfitWholeUnits ?? 0, scenarioResult.products.map((product) => ({ mixPercent: product.normalizedMixPercent }))) },
              { label: 'Current plan', units: scenario.plannedMonthlyUnits },
            ].map((example) => {
              const illustration = calculateWholeMixIllustration(scenarioResult, example.units)
              return <article className="mix-example-card" key={example.label}>
                <div className="mix-example-heading"><strong>{example.label}</strong><span>{example.units} units</span></div>
                <div className="mix-example-allocations">{illustration.allocations.map((item) => <span key={item.id}>{item.quantity} {item.name}</span>)}</div>
                <div className="mix-example-metrics"><span>Revenue <strong>{money(illustration.revenueMinor)}</strong></span><span>Contribution <strong>{money(illustration.contributionMinor)}</strong></span><span>Operating profit <strong className={illustration.operatingProfitMinor < 0 ? 'cash-out' : ''}>{money(illustration.operatingProfitMinor)}</strong></span></div>
              </article>
            })}
          </div>
          <p className="profit-footnote">Equivalent-unit thresholds are theoretical. These examples round up and allocate actual whole products; they are illustrative, not a sales forecast.</p>
        </div>
      </section>

      <section className="profit-results-section" hidden={step < 2}>
        <div className="sales-section-header"><div><span className="section-kicker">CURRENT WHAT-IF RESULTS</span><h2>Profit and sales needed to cover costs</h2></div><span className="section-aside">Estimated whole items, rounded up.</span></div>
        {scenarioResult.issues.length > 0 && <div className="profit-issues" role="alert">{scenarioResult.issues.map((issue) => <p key={issue}><AlertTriangle size={14} />{issue}</p>)}</div>}
        <div className="profit-result-grid">
          <ResultValue label="Average selling price" value={money(scenarioResult.weightedSellingPriceMinor)} note="Per item (estimate)" />
          <ResultValue label="Average cost per item" value={money(scenarioResult.weightedVariableCostMinor)} note="Per item (estimate)" />
          <ResultValue label="Average profit before fixed costs" value={money(scenarioResult.weightedContributionMinor)} note={`Per unit · ${scenarioResult.contributionMarginPercent?.toFixed(2) ?? '—'}% weighted margin`} warning={scenarioResult.weightedContributionMinor <= 0} />
          <ResultValue label="Items to sell to cover costs" value={scenarioResult.breakEvenWholeUnits === null ? 'Not available' : `${scenarioResult.breakEvenWholeUnits} units`} note={scenarioResult.breakEvenEquivalentUnits === null ? 'Price must be higher than item costs' : `${scenarioResult.breakEvenEquivalentUnits.toFixed(2)} theoretical units`} />
          <ResultValue label="Sales needed to cover costs" value={money(scenarioResult.breakEvenRevenueMinor, 2)} note="At the selected sales mix" />
          <ResultValue label="Items to sell to reach your profit goal" value={scenarioResult.targetProfitWholeUnits === null ? 'Not available' : `${scenarioResult.targetProfitWholeUnits} units`} note={scenarioResult.targetProfitEquivalentUnits === null ? 'Price must be higher than item costs' : `${scenarioResult.targetProfitEquivalentUnits.toFixed(2)} theoretical units`} />
          <ResultValue label="Sales above the break-even point" value={scenarioResult.marginOfSafetyUnits === null ? 'Not available' : `${scenarioResult.marginOfSafetyUnits.toFixed(1)} units`} note={scenarioResult.marginOfSafetyPercent === null ? 'Set planned units above zero' : `${scenarioResult.marginOfSafetyPercent.toFixed(1)}% of planned units`} warning={scenarioResult.marginOfSafetyUnits !== null && scenarioResult.marginOfSafetyUnits < 0} />
          <ResultValue label="Estimated profit at planned sales" value={money(scenarioResult.estimatedOperatingProfitMinor)} note={`${scenario.plannedMonthlyUnits} planned units · illustrative`} warning={scenarioResult.estimatedOperatingProfitMinor !== null && scenarioResult.estimatedOperatingProfitMinor < 0} />
        </div>
      </section>

      <section className="profit-section profit-comparison" hidden={step !== 3}>
        <div className="sales-section-header"><div><span className="section-kicker">BASELINE VS WHAT-IF</span><h2>Scenario comparison</h2></div><span className="section-aside">Baseline uses the loaded demo values</span></div>
        <div className="responsive-table"><table><thead><tr><th>Measure</th><th>Baseline</th><th>What-if</th><th>Change</th></tr></thead><tbody>
          {[
            ['Average profit before fixed costs / unit', baselineResult.weightedContributionMinor, scenarioResult.weightedContributionMinor],
            ['Break-even whole units', baselineResult.breakEvenWholeUnits, scenarioResult.breakEvenWholeUnits],
            ['Sales needed to cover costs', baselineResult.breakEvenRevenueMinor, scenarioResult.breakEvenRevenueMinor],
            ['Target-profit whole units', baselineResult.targetProfitWholeUnits, scenarioResult.targetProfitWholeUnits],
            ['Estimated profit at planned sales', baselineResult.estimatedOperatingProfitMinor, scenarioResult.estimatedOperatingProfitMinor],
          ].map(([label, baseValue, currentValue]) => {
            const base = typeof baseValue === 'number' ? baseValue : null
            const current = typeof currentValue === 'number' ? currentValue : null
            const difference = base !== null && current !== null ? current - base : null
            const display = (amount: number | null, metric: string) => amount === null ? '—' : metric.includes('units') ? `${amount.toFixed(amount % 1 ? 1 : 0)} units` : money(amount, metric.includes('revenue') ? 2 : 0)
            return <tr key={String(label)}><td>{label}</td><td>{display(base, String(label))}</td><td>{display(current, String(label))}</td><td>{difference === null ? '—' : `${difference > 0 ? '+' : ''}${display(difference, String(label))}`}</td></tr>
          })}
        </tbody></table></div>
      </section>
      {skuResult && (
        <section className="profit-section" aria-labelledby="sku-economics-heading" hidden={step !== 1}>
          <div className="sales-section-header"><div><span className="section-kicker">SKU UNIT ECONOMICS</span><h2 id="sku-economics-heading">Cost, profit and returns for each item</h2></div><span className="section-aside">Stock costs use the average purchase cost.</span></div>
          <p className="profit-source-note"><CheckCircle2 size={15} /><span>Actual recorded costs (purchase, packaging, delivery as entered on the product, recorded sales quantity and return counts) are shown separately from estimated/configured landed-cost fields. Courier fees are not counted twice when delivery already includes them.</span></p>
          <div className="responsive-table"><table>
            <thead><tr><th>SKU</th><th>Price</th><th>Landed cost</th><th>Fees</th><th>Return cost</th><th>Net contribution</th><th>Margin</th><th>Gross margin</th><th>Sales qty</th><th>Return rate</th><th>Cost source</th></tr></thead>
            <tbody>
              {skuResult.rows.map((row) => (
                <tr key={row.productId}>
                  <td><strong>{row.sku}</strong><br /><small>{row.name}</small></td>
                  <td>{money(row.effectiveSellingPriceMinor)}</td>
                  <td>{money(row.landedCostMinor)}</td>
                  <td>{money(row.courierAndPaymentFeesMinor)}<br /><small>{row.courierSource.replace(/_/g, ' ')}</small></td>
                  <td>{money(row.returnCostAllocatedMinor)}</td>
                  <td className={row.netContributionMinor < 0 ? 'cash-out' : ''}>{money(row.netContributionMinor)}</td>
                  <td>{row.contributionMarginPercent === null ? '—' : `${row.contributionMarginPercent.toFixed(1)}%`}</td>
                  <td>{row.grossMarginPercent === null ? '—' : `${row.grossMarginPercent.toFixed(1)}%`}</td>
                  <td>{row.salesQuantity}</td>
                  <td>{row.actualReturnRatePercent === null ? `${row.estimatedReturnRatePercent.toFixed(0)}% (assumed)` : `${row.actualReturnRatePercent.toFixed(1)}% (actual)`}</td>
                  <td>{row.costSource}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="profit-result-grid">
            <ResultValue label="Total contribution" value={money(skuResult.totalContributionMinor)} note="Based on recorded dispatched sales" warning={skuResult.totalContributionMinor < 0} />
            <ResultValue label="Lowest-margin SKU" value={skuResult.lowestMarginSku ? `${skuResult.lowestMarginSku.sku}` : '—'} note={skuResult.lowestMarginSku?.contributionMarginPercent === null || !skuResult.lowestMarginSku ? 'No SKU with a valid margin' : `${skuResult.lowestMarginSku.contributionMarginPercent.toFixed(1)}% contribution margin`} />
            <ResultValue label="Loss-making SKUs" value={String(skuResult.lossMakingSkus.length)} note={skuResult.lossMakingSkus.length ? skuResult.lossMakingSkus.map((row) => row.sku).join(', ') : 'No SKU has negative net contribution'} warning={skuResult.lossMakingSkus.length > 0} />
          </div>
        </section>
      )}
      <p className="profit-footnote"><Scale size={13} /> Planning illustration only. Contribution is selling price less entered purchase, packaging, delivery and other variable costs; it is not accounting net profit. Actual outcomes depend on returns, discounts, taxes, financing and realized sales.</p>
    </div>
  )
}

export default ProfitabilityLabPage


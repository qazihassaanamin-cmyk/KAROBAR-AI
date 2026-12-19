import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleHelp, ClipboardCheck, ShieldAlert, Sparkles } from 'lucide-react'
import { calculateReadinessScore } from '../domain/readinessScore'
import type { ReadinessComponent } from '../domain/readinessScore'
import { getAllBusinessData } from '../services/database'
import type { SharedBusinessData } from '../types/data'

const statusLabels = { strong: 'Strong', developing: 'Developing', needs_attention: 'Needs attention', unavailable: 'Unavailable' }

function ComponentCard({ item }: { item: ReadinessComponent }) {
  const Icon = item.status === 'unavailable' ? CircleHelp : item.status === 'needs_attention' ? ShieldAlert : item.status === 'strong' ? CheckCircle2 : AlertTriangle
  return (
    <article className={`readiness-card readiness-${item.status}`}>
      <div className="readiness-card-top">
        <span className="readiness-card-icon"><Icon size={16} /></span>
        <span className="readiness-status">{statusLabels[item.status]}</span>
      </div>
      <div className="readiness-title-row"><h3>{item.label}</h3><span>{item.score === null ? 'Unavailable' : `${item.score.toFixed(0)} / 100`} · {item.weight}%</span></div>
      <div className="readiness-meter" role="img" aria-label={item.score === null ? `${item.label} unavailable` : `${item.score.toFixed(0)} out of 100`}>
        <span style={{ width: `${item.score ?? 0}%` }} />
      </div>
      <details className="inline-help"><summary>Evidence &amp; next steps</summary><p className="readiness-explanation">{item.explanation}</p>
      <div className="readiness-evidence">
        {item.evidence.map((line) => <p key={line}>{line}</p>)}
      </div>
      <div className="readiness-improvement"><strong>{item.status === 'unavailable' ? 'To include this area' : item.score !== null && item.score >= 75 ? 'Keep it strong' : 'A practical next step'}</strong><p>{item.improvement}</p></div>
      </details><footer><span>Original weight {item.weight}%</span><strong>{item.appliedWeightPercent === null ? 'Not included' : `${item.appliedWeightPercent.toFixed(1)}% of current index`}</strong></footer>
    </article>
  )
}

export default function KarobarScorePage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void getAllBusinessData().then((businessData) => {
      if (active) setData(businessData)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Saved business records could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const result = useMemo(() => data ? calculateReadinessScore(data) : null, [data])
  if (loading) return <div className="page-content score-page"><p className="empty-copy">Reviewing shared business records…</p></div>
  if (error) return <div className="page-content score-page"><div className="data-status" role="alert"><AlertTriangle size={16} />{error}</div></div>
  if (!data || !result) return <div className="page-content score-page"><p className="empty-copy">Business records are unavailable.</p></div>

  const business = data.businessProfiles[0]
  const unavailable = result.components.filter((item) => item.score === null)
  const strengths = result.components.filter((item) => item.score !== null && item.score >= 75)
  const areasToImprove = result.components.filter((item) => item.score !== null && item.score < 75)
  const scoreDescription = result.score === null
    ? `Index not calculated: ${result.validCategoryCount} of ${result.requiredCategoryCount} required valid categories are available.`
    : `${result.validCategoryCount} of 5 categories included. Available weights were renormalized to 100%.`

  return (
    <div className="page-content score-page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" />BUSINESS READINESS INDEX</div><h1>Karobar Score</h1><p className="page-description">A Business Readiness Index to see what is working, what needs attention and what information is missing{business ? ` for ${business.name}` : ''}.</p></div>
        <span className="preview-badge"><span />Not a credit score</span>
      </div>

      <section className="readiness-hero" aria-labelledby="readiness-title">
        <div className="readiness-hero-icon"><ClipboardCheck size={19} /></div>
        <div className="readiness-hero-copy"><span className="section-kicker">BUSINESS READINESS INDEX · RECORD-BASED</span><h2 id="readiness-title">{result.score === null ? 'More information needed' : 'A clearer view of your business'}</h2><p>{scoreDescription}</p></div>
        <div className={`readiness-score-display${result.score === null ? ' unavailable' : ''}`} aria-label={result.score === null ? 'Index unavailable' : `Business Readiness Index ${result.score} out of 100`}>
          <strong>{result.score ?? '—'}</strong><span>{result.score === null ? 'not scored' : 'out of 100'}</span>
        </div>
      </section>

      <p className="readiness-method-version">Methodology version {result.methodologyVersion} · weights remain unchanged from the documented baseline.</p>

      <div className="readiness-disclaimer"><ShieldAlert size={16} /><p><strong>This is not an official credit score.</strong> It does not measure creditworthiness, predict loan eligibility, or promise business performance. It summarizes only the records currently saved here; demo records are fictional and locally entered data is not independently verified.</p></div>

      <section className="readiness-highlights" aria-label="Positive factors and areas to improve">
        <article><span className="section-kicker">POSITIVE FACTORS</span>{strengths.length ? <ul>{strengths.map((item) => <li key={item.id}><strong>{item.label}</strong><span>{item.evidence[0]}</span></li>)}</ul> : <p>No category currently meets the descriptive “Strong” band. See the category details for practical next steps.</p>}</article>
        <article><span className="section-kicker">AREAS TO IMPROVE</span>{areasToImprove.length ? <ul>{areasToImprove.map((item) => <li key={item.id}><strong>{item.label}</strong><span>{item.improvement}</span></li>)}</ul> : <p>No scored category is below the descriptive “Strong” band. Keep source records current.</p>}</article>
      </section>

      <section className="readiness-components" aria-label="Readiness score components">
        <div className="readiness-section-heading"><div><span className="section-kicker">FIVE AREAS · TRANSPARENT WEIGHTS</span><h2>What is strong, weak or missing</h2></div><span>{result.availableWeight}% original weight available</span></div>
        {result.score === null && <div className="readiness-threshold"><AlertTriangle size={15} /><span>At least {result.requiredCategoryCount} valid categories are needed. No index is published until that minimum is met.</span></div>}
        <div className="readiness-card-grid">{result.components.map((item) => <ComponentCard item={item} key={item.id} />)}</div>
      </section>

      {unavailable.length > 0 && <section className="readiness-missing" aria-labelledby="missing-title"><div className="readiness-missing-heading"><CircleHelp size={17} /><div><span className="section-kicker">MISSING INFORMATION IS NOT A ZERO</span><h2 id="missing-title">Areas not included in this index</h2></div></div><p>These areas are excluded from the calculation. Their original weights are redistributed proportionally across valid categories.</p><ul>{unavailable.map((item) => <li key={item.id}><strong>{item.label} · {item.weight}% original weight</strong><span>{item.explanation}</span></li>)}</ul></section>}

      <section className="readiness-method" aria-label="How this index works"><div className="readiness-method-icon"><Sparkles size={16} /></div><div><strong>How to read this index</strong><p>Each available area is scored from 0 to 100 using the records and rules shown above. The score is a weighted average over available areas only: original component weights are divided by the sum of available weights. A missing area stays unavailable; it never receives zero merely because data is absent. If fewer than three areas are valid, the page shows no combined index.</p></div></section>
    </div>
  )
}


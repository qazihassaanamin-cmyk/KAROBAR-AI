const colors = ['#2563eb', '#0891b2', '#16a34a', '#d97706', '#7c3aed', '#db2777', '#64748b', '#0f766e']

export default function SalesDonut({ rows, format }: {
  rows: { label: string; netSalesMinor: number }[]
  format: (amount: number) => string
}) {
  const positive = rows.filter(row => row.netSalesMinor > 0).sort((a, b) => b.netSalesMinor - a.netSalesMinor)
  const total = positive.reduce((sum, row) => sum + row.netSalesMinor, 0)
  const displayed = positive.length > 7 ? [...positive.slice(0, 7), { label: 'Other', netSalesMinor: positive.slice(7).reduce((sum, row) => sum + row.netSalesMinor, 0) }] : positive
  if (!total) return <p className="command-empty-copy">No positive sales to show.</p>
  const slices = displayed.map((row, i) => {
    const start = displayed.slice(0, i).reduce((sum, item) => sum + item.netSalesMinor, 0) / total * 100
    return { ...row, color: colors[i], start, end: start + row.netSalesMinor / total * 100 }
  })
  return <div className="sales-donut-layout">
    <div className="sales-donut" role="img" aria-label={`Total positive sales: ${format(total)}`} style={{ background: `conic-gradient(${slices.map(s => `${s.color} ${s.start}% ${s.end}%`).join(', ')})` }}>
      <div><small>{rows.some(r => r.netSalesMinor < 0) ? 'Positive sales' : 'Total sales'}</small><strong>{format(total)}</strong></div>
    </div>
    <ul className="sales-donut-legend">{slices.map((s, i) => <li key={i}><i style={{ background: s.color }} /><span>{s.label}<small>{format(s.netSalesMinor)}</small></span><strong>{(s.end - s.start).toFixed(1)}%</strong></li>)}</ul>
    {rows.some(r => r.netSalesMinor < 0) && <p className="command-empty-copy">Negative sales are shown in the table, not in the circle.</p>}
  </div>
}

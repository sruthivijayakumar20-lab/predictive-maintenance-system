import { useMemo, useState } from 'react'
import Plot from './Plot.jsx'
import { useStore } from '../store.js'
import { valueSearch, driverScores, rangeIdx } from '../utils/capsules.js'
import { fullRange } from '../utils/figure.js'
import { fmtDur, toStr } from '../utils/time.js'
import { plotTheme } from '../utils/theme.js'

function Search() {
  const { focus, series, meta, searchCaps } = useStore(s => ({ focus: s.focus, series: s.series, meta: s.meta, searchCaps: s.searchCaps }))
  const [ran, setRan] = useState(false), [f, setF] = useState({ signal: 'vibration_mm_s', op: '>', a: 2.6, b: 8, minMin: 15, gapMin: 6 }), set = (k, v) => setF(o => ({ ...o, [k]: v }))
  const sigs = (meta?.signals || []).filter(s => s.name !== 'failure_probability' || true)
  const run = () => { const s = series[focus]; if (!s) return; setRan(true); const res = valueSearch(s, f.signal, { op: f.op, a: +f.a, b: +f.b, minMin: +f.minMin, gapMin: +f.gapMin }); useStore.getState().set({ searchCaps: res, bands: { ...useStore.getState().bands, search: true }, bottomTab: 'capsules' }) }
  return <div className="tool">
    <p className="muted small">Create a condition from a signal on <b>{focus}</b>: find every period where the signal meets a rule for at least a minimum duration. Results appear in the conditions lane and the Capsules table.</p>
    <label>Signal<select value={f.signal} onChange={e => set('signal', e.target.value)}>{sigs.map(s => <option key={s.name} value={s.name}>{s.label}</option>)}</select></label>
    <div className="row"><label>Operator<select value={f.op} onChange={e => set('op', e.target.value)}><option value=">">greater than</option><option value="<">less than</option><option value="between">between</option></select></label>
      <label>{f.op === 'between' ? 'From' : 'Value'}<input type="number" step="any" value={f.a} onChange={e => set('a', e.target.value)} /></label>
      {f.op === 'between' && <label>To<input type="number" step="any" value={f.b} onChange={e => set('b', e.target.value)} /></label>}</div>
    <div className="row"><label>Min duration (min)<input type="number" value={f.minMin} onChange={e => set('minMin', e.target.value)} /></label><label>Merge gaps ≤ (min)<input type="number" value={f.gapMin} onChange={e => set('gapMin', e.target.value)} /></label></div>
    <div className="row"><button className="btn" onClick={run}>Search</button><button className="btn ghost" onClick={() => useStore.getState().set({ searchCaps: [] })}>Clear</button></div>
    {ran && <div className="result">{searchCaps.length ? `${searchCaps.length} capsules · total ${fmtDur(searchCaps.reduce((a, c) => a + c.durMin, 0))}` : 'No capsules found — loosen the threshold or the minimum duration.'}</div>}
  </div>
}

function Drivers() {
  const { focus, series, meta, range, events, dark, selectedCap, caps, searchCaps } = useStore(s => ({ focus: s.focus, series: s.series, meta: s.meta, range: s.range, events: s.events, dark: s.dark, selectedCap: s.selectedCap, caps: s.caps, searchCaps: s.searchCaps }))
  const s = series[focus], th = plotTheme(dark), cap = [...(caps[focus] || []), ...searchCaps].find(c => c.id === selectedCap)
  const rng = cap ? [cap.start, cap.end] : range || fullRange(s, events, focus)
  const rows = useMemo(() => { if (!s || !rng) return []; const [i0, i1] = rangeIdx(s.t, rng[0], rng[1]); const sig = (meta?.signals || []).filter(x => !['Model', 'Environment'].includes(x.group)).map(x => x.name); return driverScores(s, i0, i1, sig) }, [s, rng?.[0], rng?.[1], meta])
  const lbl = Object.fromEntries((meta?.signals || []).map(x => [x.name, x.label]))
  if (!s) return null
  const top = rows.slice(0, 10).reverse()
  return <div className="tool">
    <p className="muted small">Which sensors on <b>{focus}</b> moved away from <i>its own</i> warm-up baseline (first 12 h)? Window: {cap ? `selected ${cap.kind} capsule` : range ? 'display range' : 'full history'}, {toStr(rng[0]).slice(5, 16)} → {toStr(rng[1]).slice(5, 16)}.</p>
    <div style={{ height: 300 }}><Plot data={[{ type: 'bar', orientation: 'h', y: top.map(r => lbl[r.signal] || r.signal), x: top.map(r => r.z), marker: { color: top.map(r => (r.z >= 0 ? '#e5484d' : '#2f81f7')) }, customdata: top.map(r => r.signal), hovertemplate: '%{y}<br>%{x:.1f} σ vs baseline<extra></extra>' }]}
      layout={{ margin: { l: 130, r: 10, t: 6, b: 30 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { size: 10, color: th.text }, xaxis: { title: 'σ from own baseline', gridcolor: th.grid, zerolinecolor: th.zero }, yaxis: { automargin: true } }}
      config={{ displayModeBar: false }} onClick={e => useStore.getState().addItem(focus, e.points[0].customdata)} /></div>
    <p className="muted small">Click a bar to add that signal to the trend. This is a descriptive deviation score — <b>not</b> a model explanation (no SHAP); use it to guide inspection.</p>
  </div>
}

export default function ToolsPanel() {
  const { tab, open } = useStore(s => ({ tab: s.rightTab, open: s.rightOpen })), st = useStore.getState()
  if (!open) return <aside className="right closed"><button className="mini" onClick={() => st.set({ rightOpen: true })}>‹ Tools</button></aside>
  return <aside className="right">
    <div className="pane-h">Tools <button className="mini" onClick={() => st.set({ rightOpen: false })}>›</button></div>
    <div className="btabs">{[['search', 'Value search'], ['drivers', 'Drivers']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => st.set({ rightTab: k })}>{l}</button>)}</div>
    {tab === 'search' ? <Search /> : <Drivers />}
  </aside>
}

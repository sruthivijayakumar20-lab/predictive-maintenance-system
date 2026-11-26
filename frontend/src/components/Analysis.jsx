import { useEffect, useMemo, useState } from 'react'
import Plot from './Plot.jsx'
import { useStore } from '../store.js'
import { STATE, STATE_LABEL, PALETTE, plotTheme } from '../utils/theme.js'
import { histogramBins, rangeIdx } from '../utils/capsules.js'
import { fullRange } from '../utils/figure.js'

function useMotorPick(initial) {
  const { motors, series, focus } = useStore(s => ({ motors: s.motors, series: s.series, focus: s.focus }))
  const [sel, setSel] = useState([initial || focus])
  useEffect(() => { sel.forEach(m => m && useStore.getState().ensureSeries(m)) }, [sel])
  const chips = <div className="chips">{motors.map(m => <button key={m.motor_id} className={`chip ${sel.includes(m.motor_id) ? 'on' : ''}`} onClick={() => setSel(s => (s.includes(m.motor_id) ? (s.length > 1 ? s.filter(x => x !== m.motor_id) : s) : [...s, m.motor_id]))}>{m.motor_id}</button>)}</div>
  return { sel, chips, series }
}
const SigSel = ({ label, value, onChange, meta }) => <label>{label}<select value={value} onChange={e => onChange(e.target.value)}>{(meta?.signals || []).map(s => <option key={s.name} value={s.name}>{s.label}{s.unit ? ` [${s.unit}]` : ''}</option>)}</select></label>
const layoutBase = (th) => ({ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { size: 11, color: th.text }, margin: { l: 60, r: 20, t: 20, b: 50 }, hoverlabel: { bgcolor: th.hoverBg, font: { color: th.text } } })

export function ScatterView() {
  const { meta, dark, range, events } = useStore(s => ({ meta: s.meta, dark: s.dark, range: s.range, events: s.events })), th = plotTheme(dark)
  const { sel, chips, series } = useMotorPick()
  const [x, setX] = useState('vibration_mm_s'), [y, setY] = useState('motor_temperature_c'), [color, setColor] = useState('state'), [useRange, setUR] = useState(false)
  const unit = (n) => meta?.signals.find(s => s.name === n)
  const data = useMemo(() => {
    const out = []
    sel.forEach(m => {
      const s = series[m]; if (!s) return
      const [i0, i1] = useRange && range ? rangeIdx(s.t, range[0], range[1]) : [0, s.t.length - 1], ix = Array.from({ length: Math.max(0, i1 - i0 + 1) }, (_, k) => i0 + k)
      const pick = (arr) => ix.map(i => arr[i])
      if (color === 'state') for (const st of ['alert', 'watch', 'ok', 'warmup']) { const ids = ix.filter(i => s.state[i] === st); if (ids.length) out.push({ type: 'scattergl', mode: 'markers', name: `${m} · ${STATE_LABEL[st]}`, x: ids.map(i => s.signals[x][i]), y: ids.map(i => s.signals[y][i]), marker: { size: 5, color: STATE[st], opacity: 0.7 }, text: ids.map(i => s.timestamps[i]), hovertemplate: `${m}<br>%{text}<br>x=%{x:.3f} y=%{y:.3f}<extra></extra>` }) }
      else out.push({ type: 'scattergl', mode: 'markers', name: m, x: pick(s.signals[x]), y: pick(s.signals[y]), text: pick(s.timestamps), hovertemplate: `${m}<br>%{text}<br>x=%{x:.3f} y=%{y:.3f}<extra></extra>`,
        marker: { size: 5, opacity: 0.75, color: color === 'time' ? ix.map(i => (s.t[i] - s.t[0]) / 3600000) : pick(s.signals.failure_probability), colorscale: color === 'time' ? 'Viridis' : [[0, '#30a46c'], [0.5, '#f5a524'], [1, '#e5484d']], cmin: color === 'time' ? undefined : 0, cmax: color === 'time' ? undefined : 1, showscale: sel.length === 1, colorbar: { title: color === 'time' ? 'hours' : 'p(failure)', thickness: 10 } } })
    })
    return out
  }, [sel, series, x, y, color, useRange, range])
  return <div className="page"><div className="page-h"><h2>Scatter plot</h2><SigSel label="X" value={x} onChange={setX} meta={meta} /><SigSel label="Y" value={y} onChange={setY} meta={meta} />
    <label>Colour by<select value={color} onChange={e => setColor(e.target.value)}><option value="state">Alert state</option><option value="proba">Failure probability</option><option value="time">Time</option></select></label>
    <label className="chk-l"><input type="checkbox" checked={useRange} onChange={e => setUR(e.target.checked)} />Only display range</label></div>{chips}
    <div className="plotbox"><Plot data={data} layout={{ ...layoutBase(th), xaxis: { title: `${unit(x)?.label || x} ${unit(x)?.unit || ''}`, gridcolor: th.grid }, yaxis: { title: `${unit(y)?.label || y} ${unit(y)?.unit || ''}`, gridcolor: th.grid }, legend: { orientation: 'h', y: -0.2 } }} /></div></div>
}

export function HistogramView() {
  const { meta, dark } = useStore(s => ({ meta: s.meta, dark: s.dark })), th = plotTheme(dark), { sel, chips, series } = useMotorPick()
  const [sig, setSig] = useState('vibration_mm_s'), [by, setBy] = useState('state'), [norm, setNorm] = useState(true)
  const data = useMemo(() => {
    const groups = {}
    sel.forEach(m => { const s = series[m]; if (!s) return; s.t.forEach((_, i) => { const k = by === 'state' ? s.state[i] : m; (groups[k] ||= []).push(s.signals[sig][i]) }) })
    const all = Object.values(groups).flat().filter(v => v != null), lo = Math.min(...all), hi = Math.max(...all)
    return Object.entries(groups).map(([k, v], gi) => { const h = histogramBins(v, 40, lo, hi), tot = h.counts.reduce((a, b) => a + b, 0) || 1
      return { type: 'bar', name: by === 'state' ? STATE_LABEL[k] || k : k, x: h.edges, y: norm ? h.counts.map(c => c / tot) : h.counts, width: h.width, opacity: 0.6, marker: { color: by === 'state' ? STATE[k] : PALETTE[gi % PALETTE.length] } } })
  }, [sel, series, sig, by, norm])
  return <div className="page"><div className="page-h"><h2>Histogram</h2><SigSel label="Signal" value={sig} onChange={setSig} meta={meta} />
    <label>Split by<select value={by} onChange={e => setBy(e.target.value)}><option value="state">Alert state</option><option value="motor">Motor</option></select></label>
    <label className="chk-l"><input type="checkbox" checked={norm} onChange={e => setNorm(e.target.checked)} />Normalise</label></div>{chips}
    <div className="plotbox"><Plot data={data} layout={{ ...layoutBase(th), barmode: 'overlay', xaxis: { gridcolor: th.grid, title: meta?.signals.find(s => s.name === sig)?.label }, yaxis: { gridcolor: th.grid, title: norm ? 'share of samples' : 'samples' }, legend: { orientation: 'h', y: -0.2 } }} /></div></div>
}

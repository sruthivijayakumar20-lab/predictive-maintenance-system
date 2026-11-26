import { useMemo } from 'react'
import Plot from './Plot.jsx'
import { useStore } from '../store.js'
import { Badge, Spark, down } from './ui.jsx'
import { STATE, plotTheme } from '../utils/theme.js'
import { toMs } from '../utils/time.js'

const ORDER = { alert: 0, watch: 1, ok: 2, warmup: 3, unscored: 4 }
export default function FleetView() {
  const { motors, fleet, events, dark } = useStore(s => ({ motors: s.motors, fleet: s.fleet, events: s.events, dark: s.dark })), th = plotTheme(dark)
  const sorted = useMemo(() => [...motors].sort((a, b) => ORDER[a.state] - ORDER[b.state] || (b.proba ?? 0) - (a.proba ?? 0)), [motors])
  const cnt = (s) => motors.filter(m => m.state === s).length
  const fail = (m) => events.failures.find(f => f.motor_id === m)
  const open = (m) => { const st = useStore.getState(); st.focusMotor(m).then(() => { st.clearItems(); ['failure_probability', 'vibration_mm_s', 'motor_temperature_c', 'motor_current_a'].forEach(s => st.addItem(m, s)); st.set({ view: 'trend', range: null }) }) }

  const heat = useMemo(() => {
    if (!fleet) return null
    const ids = Object.keys(fleet).sort(), axis = [...new Set(ids.flatMap(m => fleet[m].ts))].sort(), idx = new Map(axis.map((t, i) => [t, i]))
    const z = ids.map(m => { const row = Array(axis.length).fill(null); fleet[m].ts.forEach((t, i) => (row[idx.get(t)] = fleet[m].proba[i])); return row })
    const fx = events.failures.filter(f => ids.includes(f.motor_id))
    const mx = events.maintenance.filter(f => ids.includes(f.motor_id))
    return { ids, axis, z, fx, mx }
  }, [fleet, events])

  return <div className="page">
    <div className="kpis">
      <div className="kpi"><b>{motors.length}</b><span>motors monitored</span></div>
      <div className="kpi" style={{ borderColor: STATE.alert }}><b style={{ color: STATE.alert }}>{cnt('alert')}</b><span>in alert</span></div>
      <div className="kpi" style={{ borderColor: STATE.watch }}><b style={{ color: STATE.watch }}>{cnt('watch')}</b><span>on watch</span></div>
      <div className="kpi" style={{ borderColor: STATE.ok }}><b style={{ color: STATE.ok }}>{cnt('ok')}</b><span>OK</span></div>
      <div className="kpi"><b>{cnt('warmup')}</b><span>warming up (no alerts yet)</span></div>
      <div className="kpi"><b>{motors.reduce((a, m) => a + m.rows, 0).toLocaleString()}</b><span>readings scored</span></div>
    </div>
    <h3>Risk timeline <span className="muted small">failure probability per motor · ✖ recorded failure · ◆ maintenance start · click a row to open it</span></h3>
    {heat && <div className="plotbox" style={{ height: 70 + heat.ids.length * 30 }}>
      <Plot data={[
        { type: 'heatmap', x: heat.axis, y: heat.ids, z: heat.z, zmin: 0, zmax: 1, colorscale: [[0, '#2aa66a'], [0.08, '#d9e8a3'], [0.4, '#f5a524'], [1, '#d6253b']], hoverongaps: false, colorbar: { title: 'p', thickness: 10 }, xgap: 0, ygap: 3, hovertemplate: '%{y} %{x}<br>p = %{z:.2f}<extra></extra>' },
        { type: 'scatter', mode: 'markers+text', x: heat.fx.map(f => f.failure_timestamp), y: heat.fx.map(f => f.motor_id), text: heat.fx.map(() => '✖'), textfont: { color: '#111', size: 14 }, marker: { opacity: 0 }, hovertemplate: heat.fx.map(f => `${f.failure_type} (${f.severity})`).map(t => t + '<extra></extra>'), showlegend: false },
        { type: 'scatter', mode: 'markers', x: heat.mx.map(f => f.start_timestamp), y: heat.mx.map(f => f.motor_id), marker: { symbol: 'diamond', size: 7, color: '#2f81f7', line: { color: '#fff', width: 1 } }, hovertemplate: heat.mx.map(f => `${f.maintenance_type}: ${f.maintenance_activity}<extra></extra>`), showlegend: false },
      ]} layout={{ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { size: 11, color: th.text }, margin: { l: 70, r: 10, t: 6, b: 36 }, yaxis: { autorange: 'reversed' }, xaxis: { type: 'date' }, hovermode: 'closest' }}
        onClick={e => { const p = e.points[0]; if (p?.y) open(p.y) }} /></div>}
    <h3>Fleet status</h3>
    <table className="tbl fleet"><thead><tr><th>Motor</th><th>Area</th><th>Gateway</th><th>State</th><th className="r">p(now)</th><th>Last 5 h</th><th className="r">Hot rows</th><th>Recorded failure</th><th /></tr></thead>
      <tbody>{sorted.map(m => <tr key={m.motor_id}><td><b>{m.motor_id}</b></td><td>{m.plant_area}</td><td>{m.gateway}</td><td><Badge state={m.state} /></td><td className="r">{m.proba?.toFixed(2)}</td>
        <td><Spark v={down(fleet?.[m.motor_id]?.proba.slice(-100) || [], 50)} color={STATE[m.state]} /></td><td className="r">{m.hot_rate != null ? `${Math.round(m.hot_rate * 100)}%` : ''}</td>
        <td>{fail(m.motor_id) ? `${fail(m.motor_id).failure_type} · ${fail(m.motor_id).failure_timestamp.slice(5, 16)}` : <span className="muted">–</span>}</td><td className="r"><button className="mini" onClick={() => open(m.motor_id)}>Open in trend →</button></td></tr>)}</tbody></table>
    <p className="muted small">State comes from the service's alert logic: a motor is “warm-up” for its first 240 rows, “watch” when ≥50 % of the last 20 rows are above the threshold, “alert” at ≥80 %. Per the model card, expect extra false alarms on never-failing / newly installed motors — treat alerts as a ranking.</p>
  </div>
}

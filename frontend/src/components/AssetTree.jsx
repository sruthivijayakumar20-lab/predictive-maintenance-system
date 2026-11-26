import { useMemo, useState } from 'react'
import { useStore } from '../store.js'
import { Dot } from './ui.jsx'

export default function AssetTree() {
  const { motors, meta, items, focus } = useStore(s => ({ motors: s.motors, meta: s.meta, items: s.items, focus: s.focus }))
  const [q, setQ] = useState(''), [open, setOpen] = useState({})
  const areas = useMemo(() => { const m = {}; motors.forEach(x => (m[x.plant_area || 'Unassigned'] ||= []).push(x)); return m }, [motors])
  const groups = useMemo(() => { const g = {}; (meta?.signals || []).forEach(s => (g[s.group] ||= []).push(s)); return g }, [meta])
  const has = (m, s) => items.some(i => i.motor === m && i.signal === s)
  const ql = q.toLowerCase()
  return (
    <aside className="left">
      <div className="pane-h">Search</div>
      <input className="search" placeholder="Filter motors or signals…" value={q} onChange={e => setQ(e.target.value)} />
      <div className="tree">
        {Object.entries(areas).map(([area, ms]) => (
          <div key={area}>
            <div className="area">▾ {area}</div>
            {ms.filter(m => !ql || m.motor_id.toLowerCase().includes(ql) || Object.values(groups).flat().some(s => s.label.toLowerCase().includes(ql))).map(m => (
              <div key={m.motor_id}>
                <div className={`motor ${focus === m.motor_id ? 'sel' : ''}`} onClick={() => { useStore.getState().switchMotor(m.motor_id); setOpen(o => ({ ...o, [m.motor_id]: !o[m.motor_id] })) }}>
                  <Dot state={m.state} /> <b>{m.motor_id}</b><span className="muted small">{m.gateway}</span><span className="grow" />
                  <span className="small" style={{ color: m.proba > 0.5 ? '#e5484d' : undefined }}>{m.proba != null ? m.proba.toFixed(2) : ''}</span>
                </div>
                {(open[m.motor_id] || ql) && Object.entries(groups).map(([g, sigs]) => {
                  const f = sigs.filter(s => !ql || s.label.toLowerCase().includes(ql) || s.name.includes(ql)); if (!f.length) return null
                  return <div key={g} className="sg"><div className="sgh">{g}</div>
                    {f.map(s => <div key={s.name} className={`sig ${has(m.motor_id, s.name) ? 'on' : ''}`} title="Click to add / remove from the trend"
                      onClick={() => { const st = useStore.getState(); has(m.motor_id, s.name) ? st.removeItem(`${m.motor_id}|${s.name}`) : st.addItem(m.motor_id, s.name) }}>
                      <span className="chk">{has(m.motor_id, s.name) ? '✓' : ''}</span>{s.label}{s.unit && <span className="muted small"> {s.unit}</span>}</div>)}</div>
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="hint">Click a motor to switch to it (traces move with you; alerts, failures and maintenance follow the focused motor). Click a signal to trace it. Signals from several motors can be compared.</div>
    </aside>
  )
}

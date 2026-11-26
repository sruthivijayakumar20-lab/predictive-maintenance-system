import { useMemo, useState } from 'react'
import { useStore, useCursor } from '../store.js'
import { nearestIdx, rangeIdx, stats } from '../utils/capsules.js'
import { fullRange } from '../utils/figure.js'
import { fmtVal, fmtDur, toStr } from '../utils/time.js'
import { KIND, KIND_LABEL } from '../utils/theme.js'
import { api } from '../api.js'

function CursorVal({ item }) {
  const t = useCursor(c => c.t), s = useStore(x => x.series[item.motor])
  if (t == null || !s) return <>–</>
  const i = nearestIdx(s.t, t); return <>{fmtVal(s.signals[item.signal]?.[i])}</>
}
function CursorTime() { const t = useCursor(c => c.t); return <span className="muted small">{t ? `cursor ${toStr(t).slice(5, 19)}` : 'hover the chart to read values'}</span> }

function Details() {
  const { items, series, meta, range, focus, events } = useStore(s => ({ items: s.items, series: s.series, meta: s.meta, range: s.range, focus: s.focus, events: s.events }))
  const st = useStore.getState(), sm = Object.fromEntries((meta?.signals || []).map(x => [x.name, x]))
  const rng = range || fullRange(series[focus], events, focus)
  return (
    <table className="tbl"><thead><tr><th /><th>Name</th><th>Asset</th><th>Unit</th><th className="r">Cursor</th><th className="r">Min</th><th className="r">Avg</th><th className="r">Max</th><th className="r">Bad pts</th><th /></tr></thead>
      <tbody>{items.map(it => {
        const s = series[it.motor]; const [i0, i1] = s && rng ? rangeIdx(s.t, rng[0], rng[1]) : [0, -1]; const x = s ? stats(s.signals[it.signal] || [], i0, i1) : {}
        return <tr key={it.id} className={it.visible ? '' : 'dim'}>
          <td><span className="swatch" style={{ background: it.color }} onClick={() => st.toggleItem(it.id)} title="Show / hide" /></td>
          <td>{sm[it.signal]?.label || it.signal}</td><td>{it.motor}</td><td className="muted">{sm[it.signal]?.unit}</td>
          <td className="r b"><CursorVal item={it} /></td><td className="r">{fmtVal(x.min)}</td><td className="r">{fmtVal(x.mean)}</td><td className="r">{fmtVal(x.max)}</td>
          <td className="r">{s?.out_of_limit?.[it.signal] ?? ''}</td>
          <td className="r"><button className="mini" onClick={() => st.moveItem(it.id, -1)}>↑</button><button className="mini" onClick={() => st.moveItem(it.id, 1)}>↓</button><button className="mini" onClick={() => st.removeItem(it.id)}>✕</button></td></tr>
      })}</tbody></table>
  )
}

const OUTCOMES = [['confirmed_alert', 'Confirmed alert (real problem found)'], ['false_alarm', 'False alarm'], ['failure', 'Failure occurred'], ['no_failure', 'No failure']]
function Review({ cap, onClose }) {
  const [outcome, setOutcome] = useState(cap.kind === 'alert' ? 'confirmed_alert' : 'false_alarm'), [when, setWhen] = useState(toStr(cap.start)), [note, setNote] = useState(''), [msg, setMsg] = useState('')
  const send = async () => { try { await api.sendFeedback({ motor_id: cap.motor, event_time: when.replace(' ', 'T'), outcome, note }); setMsg('Saved ✓'); useStore.getState().refresh(); setTimeout(onClose, 700) } catch (e) { setMsg('Failed: ' + e.message) } }
  return <div className="modal-bg" onClick={onClose}><div className="modal" onClick={e => e.stopPropagation()}>
    <h3>Review {KIND_LABEL[cap.kind].toLowerCase()} · {cap.motor}</h3>
    <p className="muted small">Your answer is stored via <code>POST /feedback</code> and drives the monitor's retrain rules (alert precision, missed failures) and <code>retrain_export.py</code>.</p>
    <label>Outcome<select value={outcome} onChange={e => setOutcome(e.target.value)}>{OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <label>Event time (UTC)<input value={when} onChange={e => setWhen(e.target.value)} /></label>
    <label>Note<input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. bearing replaced, oil sample dirty" /></label>
    <div className="row"><button className="btn" onClick={send}>Save feedback</button><button className="btn ghost" onClick={onClose}>Cancel</button><span className="small">{msg}</span></div>
  </div></div>
}

function Capsules() {
  const { caps, searchCaps, focus, events, selectedCap } = useStore(s => ({ caps: s.caps, searchCaps: s.searchCaps, focus: s.focus, events: s.events, selectedCap: s.selectedCap }))
  const [rev, setRev] = useState(null), st = useStore.getState()
  const list = useMemo(() => [...(caps[focus] || []), ...searchCaps].sort((a, b) => a.start - b.start), [caps, searchCaps, focus])
  return <>
    <table className="tbl"><thead><tr><th>Condition</th><th>Start</th><th>End</th><th className="r">Duration</th><th className="r">Max p</th><th>Detail</th><th /></tr></thead>
      <tbody>{list.map(c => <tr key={c.id} className={selectedCap === c.id ? 'sel' : ''} onClick={() => { st.set({ selectedCap: c.id }); st.zoomTo(c.start, c.end) }}>
        <td><span className="tag" style={{ background: KIND[c.kind] }}>{KIND_LABEL[c.kind]}</span></td><td>{toStr(c.start).slice(5, 16)}</td><td>{toStr(c.end).slice(5, 16)}</td>
        <td className="r">{fmtDur(c.durMin)}</td><td className="r">{c.maxP != null ? c.maxP.toFixed(2) : ''}</td>
        <td className="muted small">{c.signal ? `${c.signal}: max ${fmtVal(c.max)}` : c.meanP != null ? `mean p ${c.meanP.toFixed(2)}` : ''}</td>
        <td className="r">{(c.kind === 'alert' || c.kind === 'watch') && <button className="mini" onClick={e => { e.stopPropagation(); setRev(c) }}>Review…</button>}</td></tr>)}
        {!list.length && <tr><td colSpan="7" className="muted">No alert / watch periods for {focus}. Use Value Search in the right pane to create your own conditions.</td></tr>}</tbody></table>
    {rev && <Review cap={rev} onClose={() => setRev(null)} />}
  </>
}

export default function BottomPane() {
  const { tab, h } = useStore(s => ({ tab: s.bottomTab, h: s.bottomH })), st = useStore.getState()
  const drag = (e) => { const y0 = e.clientY, h0 = h; const mv = (m) => st.set({ bottomH: Math.min(520, Math.max(90, h0 + (y0 - m.clientY))) }); const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }; window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up) }
  return <div className="bottom" style={{ height: h }}>
    <div className="splitter" onMouseDown={drag} />
    <div className="btabs">{[['details', 'Details'], ['capsules', 'Capsules']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => st.set({ bottomTab: k })}>{l}</button>)}<span className="grow" /><CursorTime /></div>
    <div className="bbody">{tab === 'details' ? <Details /> : <Capsules />}</div>
  </div>
}

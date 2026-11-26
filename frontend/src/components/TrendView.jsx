import { useMemo, useRef, useCallback } from 'react'
import Plot from './Plot.jsx'
import { useStore, useCursor } from '../store.js'
import { buildTrend, fullRange, maintCapsules } from '../utils/figure.js'
import { toMs, toStr, fmtTs } from '../utils/time.js'
import { KIND, KIND_LABEL } from '../utils/theme.js'
import BottomPane from './BottomPane.jsx'

const PRESETS = [['All', null], ['1 h', 60], ['3 h', 180], ['6 h', 360], ['12 h', 720], ['24 h', 1440]]

function Toolbar() {
  const { mode, range, focus, series, events, bands } = useStore(s => ({ mode: s.mode, range: s.range, focus: s.focus, series: s.series, events: s.events, bands: s.bands }))
  const st = useStore.getState(), full = fullRange(series[focus], events, focus), shown = range || full
  const preset = (min) => { if (!full) return; st.set({ range: min == null ? null : [Math.max(full[0], full[1] - min * 60000), full[1]] }) }
  return (
    <div className="toolbar">
      <span className="lbl">Display range</span>
      {PRESETS.map(([l, m]) => <button key={l} className="chip" onClick={() => preset(m)}>{l}</button>)}
      <span className="muted small rng">{shown ? `${toStr(shown[0]).slice(0, 16)} → ${toStr(shown[1]).slice(0, 16)}` : ''}</span>
      <span className="grow" />
      <div className="seg"><button className={mode === 'lanes' ? 'on' : ''} onClick={() => st.set({ mode: 'lanes' })}>Lanes</button><button className={mode === 'overlay' ? 'on' : ''} onClick={() => st.set({ mode: 'overlay' })}>Overlay</button></div>
      {['alert', 'watch', 'search', 'maint', 'failure'].map(k => <label key={k} className="chk-l"><input type="checkbox" checked={bands[k]} onChange={e => st.setBand(k, e.target.checked)} /><i style={{ background: KIND[k] || '#e5484d' }} />{KIND_LABEL[k] || 'Failure'}</label>)}
    </div>
  )
}

export default function TrendView() {
  const s = useStore(x => ({ items: x.items, series: x.series, meta: x.meta, mode: x.mode, range: x.range, bands: x.bands, focus: x.focus, caps: x.caps, searchCaps: x.searchCaps, events: x.events, dark: x.dark, threshold: x.meta?.threshold, bottomH: x.bottomH }))
  const fig = useMemo(() => buildTrend({ ...s, caps: [...(s.caps[s.focus] || []), ...s.searchCaps] }), [s.items, s.series, s.meta, s.mode, s.range, s.bands, s.focus, s.caps, s.searchCaps, s.events, s.dark])
  const wrap = useRef(), line = useRef(), raf = useRef()
  const st = useStore.getState()

  const onMove = (e) => {
    const r = wrap.current.getBoundingClientRect(), x = e.clientX - r.left, ok = x > 66 && x < r.width - 14
    line.current.style.display = ok ? 'block' : 'none'; line.current.style.left = x + 'px'
  }
  const onHover = useCallback((ev) => { const x = ev.points?.[0]?.x; if (!x) return; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => useCursor.setState({ t: toMs(x) })) }, [])
  const onRelayout = useCallback((ev) => {
    const k0 = Object.keys(ev).find(k => /^xaxis\d*\.range\[0\]$/.test(k)); const k1 = k0 && k0.replace('[0]', '[1]')
    if (k0) st.set({ range: [toMs(ev[k0]), toMs(ev[k1])] })
    else if (Object.keys(ev).some(k => /autorange/.test(k))) st.set({ range: null })
  }, [])
  const onClick = useCallback((ev) => { const id = ev.points?.[0]?.customdata; if (typeof id === 'string') st.set({ selectedCap: id, bottomTab: 'capsules' }) }, [])

  return (
    <div className="center">
      <Toolbar />
      <div className="chart" ref={wrap} onMouseMove={onMove} onMouseLeave={() => (line.current.style.display = 'none')}>
        {s.items.filter(i => i.visible).length === 0
          ? <div className="empty">Pick signals in the left pane to start a trend.<br /><span className="muted">Tip: start with “Failure probability”, then add vibration, temperature and current.</span></div>
          : <Plot data={fig.data} layout={fig.layout} onRelayout={onRelayout} onHover={onHover} onClick={onClick} />}
        <div className="cursor-line" ref={line} />
      </div>
      <BottomPane />
    </div>
  )
}

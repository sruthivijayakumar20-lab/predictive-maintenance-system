import { rangeIdx, stats } from './capsules.js'
import { toStr, toMs, fmtDur, fmtVal } from './time.js'
import { KIND, KIND_LABEL, plotTheme, rgba } from './theme.js'

const GAP = 0.012

// Full data extent of a motor (extended to its known failure time so the failure marker is visible).
export function fullRange(s, events, motor) {
  if (!s) return null
  let a = s.t[0], b = s.t[s.t.length - 1] + s.step
  const f = (events?.failures || []).find(e => e.motor_id === motor); if (f) b = Math.max(b, toMs(f.failure_timestamp) + s.step * 3)
  return [a, b]
}

export function maintCapsules(events, motor) {
  return (events?.maintenance || []).filter(m => m.motor_id === motor).map((m, i) => ({
    id: `maint-${motor}-${i}`, kind: 'maint', motor, start: toMs(m.start_timestamp), end: toMs(m.completion_timestamp),
    durMin: (toMs(m.completion_timestamp) - toMs(m.start_timestamp)) / 60000, label: `${m.maintenance_type}: ${m.maintenance_activity}`,
  }))
}

/**
 * Build a Plotly figure: one lane per traced signal (or one normalised overlay lane) + a "conditions" lane with capsule bars.
 * Pure function -> unit-testable without a browser.
 */
export function buildTrend({ items, series, meta, mode, range, bands, focus, caps, events, threshold, dark }) {
  const th = plotTheme(dark), sigMeta = Object.fromEntries((meta?.signals || []).map(s => [s.name, s]))
  const vis = items.filter(i => i.visible && series[i.motor])
  const fs = series[focus] || (vis[0] && series[vis[0].motor]) || null
  const rng = range || fullRange(fs, events, focus) || [0, 1]
  const [x0, x1] = [toStr(rng[0]), toStr(rng[1])]

  // ---- conditions lane rows (bottom) ------------------------------------------------------------------------------------------------
  const allCaps = [...(caps || []), ...maintCapsules(events, focus)]
  const rows = ['alert', 'watch', 'search', 'maint'].filter(k => bands[k] && allCaps.some(c => c.kind === k))
  const capH = Math.min(0.2, 0.05 + 0.035 * rows.length), laneStart = capH + 0.03
  const nLanes = mode === 'overlay' ? 1 : Math.max(1, vis.length), laneH = (1 - laneStart - (nLanes - 1) * GAP) / nLanes

  const data = [], shapes = [], annotations = [], layout = {
    paper_bgcolor: th.paper, plot_bgcolor: th.paper, font: { family: 'Inter, system-ui, sans-serif', size: 11, color: th.text },
    margin: { l: 66, r: 14, t: 16, b: 34 }, showlegend: false, hovermode: 'x', dragmode: 'zoom', uirevision: 'keep',
    hoverlabel: { bgcolor: th.hoverBg, bordercolor: th.grid, font: { size: 11, color: th.text } },
  }
  // conditions lane = primary x/y axes (carries the time tick labels)
  layout.xaxis = { domain: [0, 1], anchor: 'y', range: [x0, x1], type: 'date', gridcolor: th.grid, tickfont: { color: th.muted }, showspikes: true, spikemode: 'across', spikesnap: 'cursor', spikethickness: 1, spikecolor: th.muted, spikedash: 'dot' }
  layout.yaxis = { domain: [0, capH], range: [0, 1], showticklabels: false, showgrid: false, zeroline: false, fixedrange: true }

  // ---- signal lanes ----------------------------------------------------------------------------------------------------------------
  const laneIdx = (k) => k + 2
  const addLaneAxes = (k, yr, color) => {
    const n = laneIdx(k), top = 1 - k * (laneH + GAP), dom = [top - laneH, top]
    layout[`xaxis${n}`] = { anchor: `y${n}`, matches: 'x', showticklabels: false, gridcolor: th.grid, type: 'date', range: [x0, x1], showspikes: true, spikemode: 'across', spikesnap: 'cursor', spikethickness: 1, spikecolor: th.muted, spikedash: 'dot' }
    layout[`yaxis${n}`] = { anchor: `x${n}`, domain: dom, range: yr, gridcolor: th.grid, zeroline: false, fixedrange: true, tickfont: { color: color || th.muted, size: 10 }, nticks: 4, ticks: 'outside', ticklen: 3, tickcolor: th.zero, showline: true, linecolor: color || th.zero }
    return dom
  }
  const yRange = (vals, i0, i1, extra = []) => {
    const st = stats(vals, i0, i1); if (st.n === 0) return [0, 1]
    const lo = Math.min(st.min, ...extra), hi = Math.max(st.max, ...extra), pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.05 || 0.5
    return [lo - pad, hi + pad]
  }

  if (mode === 'overlay') {
    addLaneAxes(0, [-0.05, 1.05], null); layout.yaxis2.tickformat = '.0%'; layout.yaxis2.title = { text: 'normalised to range', font: { size: 10, color: th.muted } }
    vis.forEach((it) => {
      const s = series[it.motor], v = s.signals[it.signal] || [], [i0, i1] = rangeIdx(s.t, rng[0], rng[1]), st = stats(v, i0, i1), sm = sigMeta[it.signal] || {}
      const span = (st.max - st.min) || 1
      data.push({ type: 'scatter', mode: 'lines', x: s.timestamps, y: v.map(q => (q == null ? null : (q - st.min) / span)), customdata: v, xaxis: 'x2', yaxis: 'y2', line: { color: it.color, width: 1.6 }, connectgaps: false,
        name: `${it.motor} ${sm.label || it.signal}`, hovertemplate: `<b>${it.motor} · ${sm.label || it.signal}</b><br>%{customdata:.3f} ${sm.unit || ''}<extra></extra>` })
    })
  } else {
    vis.forEach((it, k) => {
      const s = series[it.motor], v = s.signals[it.signal] || [], [i0, i1] = rangeIdx(s.t, rng[0], rng[1]), sm = sigMeta[it.signal] || {}, isP = it.signal === 'failure_probability'
      const dom = addLaneAxes(k, isP ? [-0.02, 1.02] : yRange(v, i0, i1), it.color), n = laneIdx(k)
      data.push({ type: 'scatter', mode: 'lines', x: s.timestamps, y: v, xaxis: `x${n}`, yaxis: `y${n}`, line: { color: it.color, width: 1.5 }, connectgaps: false,
        fill: isP ? 'tozeroy' : undefined, fillcolor: isP ? rgba(it.color, 0.12) : undefined, name: it.signal,
        hovertemplate: `<b>${it.motor} · ${sm.label || it.signal}</b><br>%{y:.3f} ${sm.unit || ''}<extra></extra>` })
      annotations.push({ xref: 'paper', yref: 'paper', x: 0.004, y: dom[1] - 0.004, xanchor: 'left', yanchor: 'top', showarrow: false, align: 'left',
        text: `<b>${sm.label || it.signal}</b>${sm.unit ? ` [${sm.unit}]` : ''} · ${it.motor}`, font: { size: 10.5, color: it.color }, bgcolor: rgba(dark ? '#0d1117' : '#ffffff', 0.7) })
      if (isP && threshold != null) shapes.push({ type: 'line', xref: 'paper', x0: 0, x1: 1, yref: `y${n}`, y0: threshold, y1: threshold, line: { color: '#e5484d', width: 1, dash: 'dash' } },)
      if (isP && threshold != null) annotations.push({ xref: 'paper', yref: `y${n}`, x: 1, y: threshold, xanchor: 'right', yanchor: 'bottom', showarrow: false, text: `threshold ${threshold}`, font: { size: 9, color: '#e5484d' } })
    })
  }

  // ---- capsule bands across all lanes + bars in the conditions lane ------------------------------------------------------------------
  const rowH = 1 / Math.max(1, rows.length)
  for (const c of allCaps) {
    if (!bands[c.kind]) continue
    const col = KIND[c.kind]
    shapes.push({ type: 'rect', xref: 'x', yref: 'paper', x0: toStr(c.start), x1: toStr(c.end), y0: laneStart, y1: 1, fillcolor: rgba(col, c.kind === 'alert' ? 0.13 : 0.1), line: { width: 0 }, layer: 'below' })
    const r = rows.indexOf(c.kind); if (r < 0) continue
    shapes.push({ type: 'rect', xref: 'x', yref: 'y', x0: toStr(c.start), x1: toStr(c.end), y0: 1 - (r + 1) * rowH + 0.12 * rowH, y1: 1 - r * rowH - 0.12 * rowH, fillcolor: rgba(col, 0.85), line: { width: 0 } })
  }
  rows.forEach((k, r) => annotations.push({ xref: 'paper', yref: 'y', x: -0.004, y: 1 - (r + 0.5) * rowH, xanchor: 'right', yanchor: 'middle', showarrow: false, text: KIND_LABEL[k], font: { size: 10, color: KIND[k] } }))
  const hit = allCaps.filter(c => bands[c.kind] && rows.includes(c.kind)), PTS = 24, hx = [], hy = [], hc = [], ht = []
  for (const c of hit) {                       // dense invisible points along each bar so the tooltip works anywhere on it
    const label = `<b>${KIND_LABEL[c.kind]}</b> ${c.label || c.signal || ''}<br>${toStr(c.start).slice(5, 16)} → ${toStr(c.end).slice(5, 16)} (${fmtDur(c.durMin)})${c.maxP != null ? `<br>max p = ${c.maxP.toFixed(2)}` : ''}${c.max != null ? `<br>max = ${fmtVal(c.max)}` : ''}`
    for (let q = 0; q < PTS; q++) { hx.push(toStr(c.start + ((c.end - c.start) * (q + 0.5)) / PTS)); hy.push(1 - (rows.indexOf(c.kind) + 0.5) * rowH); hc.push(c.id); ht.push(label) }
  }
  if (hx.length) data.push({ type: 'scatter', mode: 'markers', x: hx, y: hy, xaxis: 'x', yaxis: 'y', marker: { size: 12, opacity: 0 }, customdata: hc, text: ht, hovertemplate: '%{text}<extra></extra>', name: 'capsules' })

  // ---- known failure marker ----------------------------------------------------------------------------------------------------------
  const f = bands.failure && (events?.failures || []).find(e => e.motor_id === focus)
  if (f) {
    const tf = toStr(toMs(f.failure_timestamp))
    shapes.push({ type: 'line', xref: 'x', x0: tf, x1: tf, yref: 'paper', y0: 0, y1: 1, line: { color: '#e5484d', width: 2 } })
    annotations.push({ xref: 'x', yref: 'paper', x: tf, y: 1, yanchor: 'bottom', xanchor: 'right', showarrow: false, text: `✖ ${f.failure_type}`, font: { size: 10, color: '#e5484d' } })
  }
  layout.shapes = shapes; layout.annotations = annotations
  return { data, layout, laneStart, capH, rows, fullRange: fullRange(fs, events, focus) }
}

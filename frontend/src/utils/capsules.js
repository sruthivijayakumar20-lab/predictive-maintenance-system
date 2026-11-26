import { toMs } from './time.js'

// First index i with arr[i] >= x  (arr ascending)
export function lowerBound(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; arr[m] < x ? (lo = m + 1) : (hi = m) } return lo }
export function nearestIdx(arr, x) { if (!arr.length) return -1; const i = lowerBound(arr, x); return i === 0 ? 0 : i >= arr.length ? arr.length - 1 : (x - arr[i - 1] <= arr[i] - x ? i - 1 : i) }
export const stepMs = (t) => { if (t.length < 2) return 180000; const d = []; for (let i = 1; i < Math.min(t.length, 200); i++) d.push(t[i] - t[i - 1]); d.sort((a, b) => a - b); return d[d.length >> 1] || 180000 }

// Add ms-timestamps to a motor payload once, so every view can use fast numeric lookups.
export function prepareSeries(raw) { return { ...raw, t: raw.timestamps.map(toMs), step: stepMs(raw.timestamps.map(toMs)) } }

// Generic: runs of consecutive indexes where flag(i) is true -> capsules.
function runs(t, step, flag, mergeGapMs = 0) {
  const out = []; let s = -1
  for (let i = 0; i <= t.length; i++) {
    const on = i < t.length && flag(i)
    if (on && s < 0) s = i
    if (!on && s >= 0) { out.push({ i0: s, i1: i - 1 }); s = -1 }
  }
  const merged = []
  for (const r of out) {
    const prev = merged[merged.length - 1]
    if (prev && t[r.i0] - t[prev.i1] - step <= mergeGapMs) prev.i1 = r.i1; else merged.push({ ...r })
  }
  return merged.map(r => ({ ...r, start: t[r.i0], end: t[r.i1] + step }))
}

// Alert / watch periods derived from the API's per-row alert state.
export function stateCapsules(s, kinds = ['alert', 'watch']) {
  const res = []
  for (const kind of kinds) for (const r of runs(s.t, s.step, i => s.state[i] === kind)) {
    const p = s.signals.failure_probability.slice(r.i0, r.i1 + 1).filter(v => v != null)
    res.push({ ...r, kind, motor: s.motor_id, durMin: (r.end - r.start) / 60000, maxP: p.length ? Math.max(...p) : null, meanP: p.length ? p.reduce((a, b) => a + b, 0) / p.length : null })
  }
  return res.sort((a, b) => a.start - b.start).map((c, i) => ({ ...c, id: `${c.kind}-${c.motor}-${i}` }))
}

// "Value Search": signal <op> threshold for at least minMin minutes (Seeq-style condition from a signal).
export function valueSearch(s, signal, { op = '>', a = 0, b = 0, minMin = 0, gapMin = 0 }) {
  const v = s.signals[signal]; if (!v) return []
  const test = op === '>' ? x => x > a : op === '<' ? x => x < a : x => x >= Math.min(a, b) && x <= Math.max(a, b)
  return runs(s.t, s.step, i => v[i] != null && test(v[i]), gapMin * 60000)
    .map(r => ({ ...r, durMin: (r.end - r.start) / 60000 }))
    .filter(r => r.durMin >= minMin)
    .map((r, i) => { const x = v.slice(r.i0, r.i1 + 1).filter(q => q != null); return { ...r, kind: 'search', motor: s.motor_id, signal, id: `search-${s.motor_id}-${i}`, max: Math.max(...x), min: Math.min(...x), mean: x.reduce((p, q) => p + q, 0) / x.length } })
}

export function rangeIdx(t, startMs, endMs) { return [lowerBound(t, startMs), Math.min(t.length - 1, lowerBound(t, endMs + 1) - 1)] }

export function stats(values, i0, i1) {
  let mn = Infinity, mx = -Infinity, sum = 0, n = 0
  for (let i = Math.max(0, i0); i <= Math.min(values.length - 1, i1); i++) { const x = values[i]; if (x == null) continue; if (x < mn) mn = x; if (x > mx) mx = x; sum += x; n++ }
  return n ? { min: mn, max: mx, mean: sum / n, n } : { min: null, max: null, mean: null, n: 0 }
}

// "Drivers": how far each sensor sits from the motor's OWN baseline (first baselineRows rows = warm-up), in baseline standard deviations.
// This is a descriptive deviation score, NOT a model explanation (no SHAP) - the UI says so.
export function driverScores(s, i0, i1, signals, baselineRows = 240) {
  const out = []
  for (const sig of signals) {
    const v = s.signals[sig]; if (!v) continue
    const base = v.slice(0, baselineRows).filter(x => x != null), win = v.slice(i0, i1 + 1).filter(x => x != null)
    if (base.length < 10 || !win.length) continue
    const mu = base.reduce((a, b) => a + b, 0) / base.length
    const sd = Math.sqrt(base.reduce((a, b) => a + (b - mu) ** 2, 0) / base.length) || Math.abs(mu) * 0.01 || 1e-6
    const wm = win.reduce((a, b) => a + b, 0) / win.length
    out.push({ signal: sig, z: (wm - mu) / sd, base: mu, now: wm })
  }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z))
}

export function histogramBins(values, nb = 40, lo, hi) {
  const x = values.filter(v => v != null); if (!x.length) return { edges: [], counts: [] }
  lo = lo ?? Math.min(...x); hi = hi ?? Math.max(...x); if (hi === lo) hi = lo + 1
  const counts = Array(nb).fill(0), w = (hi - lo) / nb
  for (const v of x) counts[Math.min(nb - 1, Math.max(0, Math.floor((v - lo) / w)))]++
  return { edges: counts.map((_, i) => lo + w * (i + 0.5)), counts, width: w }
}

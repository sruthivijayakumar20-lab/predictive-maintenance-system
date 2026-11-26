// Logic tests (no browser).  Run:  npm test
import assert from 'node:assert/strict'
import { stateCapsules, valueSearch, driverScores, prepareSeries, histogramBins, nearestIdx } from './capsules.js'
import { buildTrend, fullRange } from './figure.js'
import { toMs, toStr } from './time.js'

assert.equal(toStr(toMs('2026-09-03 09:27:00')), '2026-09-03 09:27:00')
const n = 400, ts = Array.from({ length: n }, (_, i) => toStr(Date.UTC(2026, 8, 1) + i * 180000))
const vib = Array.from({ length: n }, (_, i) => (i > 300 ? 6 : 1 + (i % 5) * 0.1)), p = vib.map(v => (v > 5 ? 0.9 : 0.02))
const state = p.map((x, i) => (i < 240 ? 'warmup' : i > 310 && i < 350 ? 'alert' : i > 300 && i <= 310 ? 'watch' : 'ok'))
const raw = { motor_id: 'T', timestamps: ts, signals: { failure_probability: p, vibration_mm_s: vib, motor_temperature_c: vib.map((v, i) => 50 + (i % 7) * 0.5 + v * 0.1) }, state, out_of_limit: {} }
const s = prepareSeries(raw)
const caps = stateCapsules(s); assert.deepEqual(caps.map(c => c.kind), ['watch', 'alert']); assert.equal(caps[1].durMin, 39 * 3)
const vs = valueSearch(s, 'vibration_mm_s', { op: '>', a: 5, minMin: 15 }); assert.equal(vs.length, 1); assert.equal(vs[0].i0, 301)
assert.equal(valueSearch(s, 'vibration_mm_s', { op: '>', a: 5, minMin: 1000 }).length, 0)
const d = driverScores(s, 320, 340, ['vibration_mm_s', 'motor_temperature_c']); assert.equal(d[0].signal, 'vibration_mm_s'); assert.ok(d[0].z > 5)
assert.equal(histogramBins([1, 2, 3, 4], 2).counts.join(), '2,2'); assert.equal(nearestIdx([0, 10, 20], 14), 1)
const items = [{ id: 'a', motor: 'T', signal: 'failure_probability', color: '#f00', visible: true }, { id: 'b', motor: 'T', signal: 'vibration_mm_s', color: '#00f', visible: true }]
const bands = { alert: true, watch: true, failure: true, maint: true, search: true }, events = { failures: [{ motor_id: 'T', failure_timestamp: '2026-09-01 20:30:00', failure_type: 'Bearing' }], maintenance: [] }
const meta = { signals: [{ name: 'vibration_mm_s', label: 'Vibration', unit: 'mm/s' }, { name: 'failure_probability', label: 'p', unit: '' }] }
for (const mode of ['lanes', 'overlay']) {
  const f = buildTrend({ items, series: { T: s }, meta, mode, range: null, bands, focus: 'T', caps: [...caps, ...vs], events, threshold: 0.08, dark: false })
  assert.ok(f.data.length >= 2); assert.ok(f.layout.shapes.length > 4)
  const axes = Object.keys(f.layout).filter(k => /^yaxis\d*$/.test(k)); assert.equal(axes.length, mode === 'lanes' ? 3 : 2)
  for (const k of axes) { const dm = f.layout[k].domain; if (dm) assert.ok(dm[0] >= -1e-9 && dm[1] <= 1 + 1e-9 && dm[0] < dm[1], `${mode} ${k} ${dm}`) }
}
assert.ok(fullRange(s, events, 'T')[1] > s.t[n - 1])
console.log('all logic tests passed')

import { create } from 'zustand'
import { shallow } from 'zustand/shallow'
import { api } from './api.js'
import { prepareSeries, stateCapsules } from './utils/capsules.js'
import { PALETTE } from './utils/theme.js'

// Cursor lives in its own tiny store so hovering the chart never re-renders the chart itself.
export const useCursor = create(() => ({ t: null }))

const DEFAULT_SIGNALS = ['failure_probability', 'vibration_mm_s', 'motor_temperature_c', 'motor_current_a']
let timer = null

const base = create((set, get) => ({
  boot: { loading: true, error: null },
  meta: null, motors: [], events: { failures: [], maintenance: [] }, health: null, monitor: null, monitorErr: null, feedback: [], fleet: null,
  series: {}, caps: {},                       // caps[motor] = alert/watch capsules derived from the API's alert states
  view: 'trend', mode: 'lanes', dark: localStorage.getItem('pm_dark') === '1',
  items: [], focus: null, range: null, selectedCap: null,
  bands: { alert: true, watch: true, failure: true, maint: true, search: true },
  searchCaps: [], rightTab: 'search', rightOpen: true, bottomTab: 'details', bottomH: 250,
  live: false, lastRefresh: null,

  async boot_() {
    set({ boot: { loading: true, error: null } })
    try {
      const [meta, motors, events, fleet] = await Promise.all([api.meta(), api.motors(), api.events().catch(() => ({ failures: [], maintenance: [] })), api.fleet()])
      if (!motors.length) throw new Error('empty')
      set({ meta, motors, events, fleet })
      api.health().then(health => set({ health })).catch(() => {})
      api.monitor().then(monitor => set({ monitor, monitorErr: null })).catch(e => set({ monitorErr: e.status === 404 ? 'no-report' : 'error' }))
      api.feedbackList().then(feedback => set({ feedback })).catch(() => {})
      // open on the most interesting motor: one currently in alert, otherwise the highest score
      const pick = [...motors].sort((a, b) => (b.state === 'alert') - (a.state === 'alert') || (b.proba ?? 0) - (a.proba ?? 0))[0].motor_id
      await get().focusMotor(pick)
      DEFAULT_SIGNALS.forEach(s => get().addItem(pick, s))
      set({ boot: { loading: false, error: null } })
    } catch (e) { set({ boot: { loading: false, error: e.message === 'empty' ? 'empty' : String(e.message || e) } }) }
  },

  async ensureSeries(motor, force = false) {
    if (get().series[motor] && !force) return get().series[motor]
    const s = prepareSeries(await api.series(motor))
    set(st => ({ series: { ...st.series, [motor]: s }, caps: { ...st.caps, [motor]: stateCapsules(s) } }))
    return s
  },
  async focusMotor(motor) { await get().ensureSeries(motor); set({ focus: motor, searchCaps: get().searchCaps.filter(c => c.motor === motor), selectedCap: null }) },

  // Asset swap: if every traced signal belongs to the currently focused motor, move them all to the newly picked motor.
  async switchMotor(motor) {
    const { items, focus } = get(); await get().ensureSeries(motor)
    const swap = items.length > 0 && items.every(i => i.motor === focus)
    set(st => ({ focus: motor, searchCaps: [], selectedCap: null, range: null, items: swap ? st.items.map(i => ({ ...i, motor, id: `${motor}|${i.signal}` })) : st.items }))
  },
  async addItem(motor, signal) {
    if (get().items.some(i => i.motor === motor && i.signal === signal)) return
    await get().ensureSeries(motor)
    set(st => {                                   // colour is picked inside set(): safe when several addItem() calls run concurrently
      if (st.items.some(i => i.motor === motor && i.signal === signal)) return {}
      const used = new Set(st.items.map(i => i.color)), color = PALETTE.find(c => !used.has(c)) || PALETTE[st.items.length % PALETTE.length]
      return { items: [...st.items, { id: `${motor}|${signal}`, motor, signal, color, visible: true }] }
    })
  },
  removeItem: (id) => set(st => ({ items: st.items.filter(i => i.id !== id) })),
  toggleItem: (id) => set(st => ({ items: st.items.map(i => (i.id === id ? { ...i, visible: !i.visible } : i)) })),
  moveItem: (id, dir) => set(st => { const a = [...st.items], i = a.findIndex(x => x.id === id), j = i + dir; if (j < 0 || j >= a.length) return {}; [a[i], a[j]] = [a[j], a[i]]; return { items: a } }),
  clearItems: () => set({ items: [] }),

  set: (p) => set(p),
  setBand: (k, v) => set(st => ({ bands: { ...st.bands, [k]: v } })),
  toggleDark: () => { const d = !get().dark; localStorage.setItem('pm_dark', d ? '1' : '0'); set({ dark: d }) },
  zoomTo: (start, end, padFrac = 0.25) => { const p = (end - start) * padFrac || 600000; set({ range: [start - p, end + p] }) },

  async refresh() {
    try {
      const [motors, fleet] = await Promise.all([api.motors(), api.fleet()])
      set({ motors, fleet, lastRefresh: Date.now() })
      const need = new Set([get().focus, ...get().items.map(i => i.motor)].filter(Boolean))
      await Promise.all([...need].map(m => get().ensureSeries(m, true)))
      api.feedbackList().then(feedback => set({ feedback })).catch(() => {})
    } catch { /* keep last good data */ }
  },
  setLive(on) { clearInterval(timer); set({ live: on }); if (on) timer = setInterval(() => get().refresh(), 5000) },
}))

// Selectors that return objects compare shallowly -> a panel re-renders only when its own slice changes.
export const useStore = Object.assign((sel, eq) => base(sel, eq ?? shallow), base)

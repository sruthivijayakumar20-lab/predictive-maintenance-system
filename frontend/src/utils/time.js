// All timestamps are treated as naive UTC so what the API sends is exactly what the chart shows (no browser time-zone shifts).
export const toMs = (s) => Date.parse(String(s).replace(' ', 'T').slice(0, 23) + 'Z')
export const toStr = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ')
export const fmtDur = (min) => {
  if (min == null || !isFinite(min)) return '–'
  if (min < 60) return `${Math.round(min)} min`
  const h = Math.floor(min / 60), m = Math.round(min % 60)
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : m ? `${h}h ${m}m` : `${h}h`
}
export const fmtVal = (v, d = 3) => (v == null || !isFinite(v) ? '–' : Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(d))
export const fmtTs = (ms) => (ms == null ? '–' : toStr(ms).slice(5, 16))     // "09-03 08:57"

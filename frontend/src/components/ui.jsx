import { STATE, STATE_LABEL } from '../utils/theme.js'
export const Badge = ({ state }) => <span className="badge" style={{ background: STATE[state] || '#999' }}>{STATE_LABEL[state] || state}</span>
export const Dot = ({ state }) => <span className="dot" style={{ background: STATE[state] || '#999' }} />
export const Spark = ({ v, w = 110, h = 26, color = '#e5484d' }) => {
  if (!v?.length) return null
  const pts = v.map((y, i) => `${(i / (v.length - 1 || 1)) * w},${h - 2 - (y ?? 0) * (h - 4)}`).join(' ')
  return <svg width={w} height={h}><polyline points={pts} fill="none" stroke={color} strokeWidth="1.4" /></svg>
}
export const down = (arr, n = 60) => { if (!arr || arr.length <= n) return arr; const o = []; for (let i = 0; i < n; i++) o.push(arr[Math.floor((i * (arr.length - 1)) / (n - 1))]); return o }

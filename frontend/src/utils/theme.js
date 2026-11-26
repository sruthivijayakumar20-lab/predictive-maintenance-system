export const PALETTE = ['#2f81f7', '#e5484d', '#30a46c', '#f5a524', '#8e4ec6', '#00a2c7', '#d6409f', '#7d8590', '#a0522d', '#5b6ee1']
export const STATE = { alert: '#e5484d', watch: '#f5a524', ok: '#30a46c', warmup: '#8b8d98', unscored: '#c7cad1' }
export const STATE_LABEL = { alert: 'Alert', watch: 'Watch', ok: 'OK', warmup: 'Warm-up', unscored: 'Not scored' }
export const KIND = { alert: '#e5484d', watch: '#f5a524', search: '#8e4ec6', maint: '#2f81f7' }
export const KIND_LABEL = { alert: 'Alert', watch: 'Watch', search: 'Search', maint: 'Maint.' }
export const plotTheme = (dark) => dark
  ? { paper: 'rgba(0,0,0,0)', grid: '#2a3140', text: '#c9d1d9', muted: '#8b949e', zero: '#3b4252', hoverBg: '#161b22' }
  : { paper: 'rgba(0,0,0,0)', grid: '#e6e9ef', text: '#2b3340', muted: '#6b7280', zero: '#cbd2dc', hoverBg: '#ffffff' }
export const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` }

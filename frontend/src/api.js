// Thin fetch wrapper. In dev the Vite proxy forwards /api -> :8000; in production FastAPI serves this app, so same origin.
const BASE = import.meta.env.VITE_API_URL || ''
const KEY = import.meta.env.VITE_API_KEY || ''
const headers = () => ({ 'Content-Type': 'application/json', ...(KEY ? { 'x-api-key': KEY } : {}) })

async function req(path, opts = {}) {
  const r = await fetch(BASE + path, { headers: headers(), ...opts })
  if (!r.ok) { const e = new Error(`${r.status} ${path}`); e.status = r.status; throw e }
  return r.json()
}
export const api = {
  meta: () => req('/api/meta'),
  motors: () => req('/api/motors'),
  series: (id) => req(`/api/motors/${encodeURIComponent(id)}/timeseries`),
  fleet: () => req('/api/fleet/scores'),
  events: () => req('/api/events'),
  feedbackList: () => req('/api/feedback'),
  health: () => req('/health'),
  monitor: () => req('/monitor/latest'),
  sendFeedback: (body) => req('/feedback', { method: 'POST', body: JSON.stringify(body) }),
}

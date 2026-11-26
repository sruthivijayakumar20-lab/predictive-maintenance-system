import { useStore } from '../store.js'
const TABS = [['trend', 'Trend'], ['scatter', 'Scatter'], ['histogram', 'Histogram'], ['fleet', 'Fleet overview'], ['model', 'Model & monitoring']]
export default function TopBar() {
  const { view, live, dark, health, lastRefresh } = useStore(s => ({ view: s.view, live: s.live, dark: s.dark, health: s.health, lastRefresh: s.lastRefresh }))
  const { set, setLive, toggleDark, refresh } = useStore.getState()
  return (
    <header className="topbar">
      <div className="logo">⚙ <b>PM Insight</b><span>predictive maintenance workbench</span></div>
      <nav className="tabs">{TABS.map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => set({ view: k })}>{l}</button>)}</nav>
      <div className="spacer" />
      <span className="muted small" title="model version / threshold">{health ? `${health.model} · ${health.model_version} · thr ${health.threshold}` : 'API …'}</span>
      <button className={`pill ${live ? 'live' : ''}`} onClick={() => setLive(!live)} title="Poll the API every 5 s (run simulate_feed.py to stream data)"><i />{live ? 'Live' : 'Auto-update'}</button>
      <button className="icon" title="Refresh now" onClick={refresh}>⟳</button>
      <button className="icon" title="Dark / light" onClick={toggleDark}>{dark ? '☀' : '☾'}</button>
      {lastRefresh && <span className="muted small">{new Date(lastRefresh).toLocaleTimeString()}</span>}
    </header>
  )
}

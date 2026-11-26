import { useEffect } from 'react'
import { useStore } from './store.js'
import TopBar from './components/TopBar.jsx'
import AssetTree from './components/AssetTree.jsx'
import TrendView from './components/TrendView.jsx'
import ToolsPanel from './components/ToolsPanel.jsx'
import { ScatterView, HistogramView } from './components/Analysis.jsx'
import FleetView from './components/FleetView.jsx'
import ModelView from './components/ModelView.jsx'

export default function App() {
  const { boot, view, dark, rightOpen } = useStore(s => ({ boot: s.boot, view: s.view, dark: s.dark, rightOpen: s.rightOpen }))
  useEffect(() => { useStore.getState().boot_() }, [])
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  if (boot.loading) return <div className="splash">Loading motors…</div>
  if (boot.error) return <div className="splash"><div><h2>Cannot load data from the API</h2><p className="muted">{boot.error === 'empty' ? 'The API is up but pm.db has no scored readings. Run:  python seed_all.py data/training_data.csv' : `Is the FastAPI service running on :8000?  (${boot.error})`}</p><button className="btn" onClick={() => useStore.getState().boot_()}>Retry</button></div></div>
  const wb = ['trend'].includes(view)
  return <div className="app"><TopBar />
    {wb ? <div className={`wb ${rightOpen ? '' : 'noright'}`}><AssetTree /><TrendView /><ToolsPanel /></div>
      : <main className="full">{view === 'scatter' ? <ScatterView /> : view === 'histogram' ? <HistogramView /> : view === 'fleet' ? <FleetView /> : <ModelView />}</main>}
  </div>
}

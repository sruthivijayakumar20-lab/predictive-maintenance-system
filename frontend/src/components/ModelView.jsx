import { useState } from 'react'
import Plot from './Plot.jsx'
import { useStore } from '../store.js'
import { plotTheme } from '../utils/theme.js'

const M = [['roc_auc', 'ROC AUC'], ['pr_auc', 'PR AUC'], ['recall', 'Recall'], ['precision', 'Precision'], ['specificity', 'Specificity'], ['f2', 'F2'], ['mcc', 'MCC'], ['balanced_acc', 'Balanced acc.']]
export default function ModelView() {
  const { health, monitor, monitorErr, feedback, dark, motors } = useStore(s => ({ health: s.health, monitor: s.monitor, monitorErr: s.monitorErr, feedback: s.feedback, dark: s.dark, motors: s.motors })), th = plotTheme(dark)
  const ids = monitor ? Object.keys(monitor.motors) : [], [m, setM] = useState(null), cur = m || ids[0], mm = monitor?.motors?.[cur]
  const tm = health?.test_metrics || {}, un = health?.unseen_motor_behaviour || {}
  const psi = (o, t) => o ? { type: 'bar', x: Object.keys(o).map(k => k.replace(/_/g, ' ')), y: Object.values(o), name: t, marker: { opacity: 0.8 } } : null
  return <div className="page">
    <h2>Model</h2>
    {health ? <>
      <div className="kpis">{M.map(([k, l]) => <div className="kpi" key={k}><b>{tm[k] != null ? tm[k].toFixed(3) : '–'}</b><span>{l} (held-out motors)</span></div>)}</div>
      <p className="small"><b>{health.model}</b> · {health.n_features} features · alert threshold <b>{health.threshold}</b> (cost-based, FN:FP = 10:1) · alert logic: warm-up {health.alert_cfg.warmup_rows} rows, watch ≥ {health.alert_cfg.watch_frac * 100}% / alert ≥ {health.alert_cfg.alert_frac * 100}% hot in last {health.alert_cfg.window} rows.</p>
      <div className="warn small">⚠ Only 10 motors. On a <b>new</b> motor the model is much weaker than pooled metrics suggest: never-failing motors have mean specificity {un.never_failing_specificity_mean?.toFixed(2)} (min {un.never_failing_specificity_min?.toFixed(2)}), failing motors mean recall {un.failing_recall_mean?.toFixed(2)}. Review per-motor alert rates before acting.</div>
    </> : <p className="muted">Loading /health …</p>}
    <h2>Monitoring</h2>
    {monitorErr === 'no-report' && <p className="muted">No monitor report yet. Run <code>python monitor.py</code> (or the docker compose monitor service) and refresh.</p>}
    {monitor && <>
      <p><span className={`tag ${monitor.retrain_recommended ? 'bad' : 'good'}`}>{monitor.retrain_recommended ? 'Retrain recommended' : 'No retrain trigger'}</span> <span className="muted small">report {monitor.generated_at?.slice(0, 16)} · failures reported {monitor.performance?.failures_reported} · missed {monitor.performance?.failures_missed} · alerts reviewed {monitor.performance?.alerts_reviewed}{monitor.performance?.alert_precision != null ? ` · precision ${monitor.performance.alert_precision}` : ''}</span></p>
      {[...(monitor.retrain_reasons || []), ...(monitor.flags || [])].map((f, i) => <div key={i} className="warn small">{typeof f === 'string' ? f : JSON.stringify(f)}</div>)}
      <div className="page-h"><label>Motor<select value={cur} onChange={e => setM(e.target.value)}>{ids.map(i => <option key={i}>{i}</option>)}</select></label>
        <span className="muted small">PSI &gt; {monitor.rules.psi_alert} = significant drift. Drift is informational: degrading sensors <i>should</i> drift.</span></div>
      <div className="plotbox" style={{ height: 300 }}><Plot data={[psi(mm?.psi_vs_training, 'vs training data'), psi(mm?.psi_vs_own_baseline, 'vs own baseline')].filter(Boolean)}
        layout={{ barmode: 'group', paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { size: 11, color: th.text }, margin: { l: 50, r: 10, t: 10, b: 90 }, yaxis: { title: 'PSI', gridcolor: th.grid }, legend: { orientation: 'h', y: 1.12 },
          shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: monitor.rules.psi_alert, y1: monitor.rules.psi_alert, line: { color: '#e5484d', dash: 'dash', width: 1 } }] }} /></div>
    </>}
    <h2>Feedback log</h2>
    <table className="tbl"><thead><tr><th>#</th><th>Motor</th><th>Event time</th><th>Outcome</th><th>Note</th><th>Logged</th></tr></thead>
      <tbody>{feedback.map(f => <tr key={f.id}><td>{f.id}</td><td>{f.motor_id}</td><td>{f.event_time}</td><td>{f.outcome}</td><td>{f.note}</td><td className="muted">{f.created_at}</td></tr>)}
        {!feedback.length && <tr><td colSpan="6" className="muted">No feedback yet. Open the Capsules table in the Trend view and use “Review…” on an alert.</td></tr>}</tbody></table>
  </div>
}

import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { CaptureState, SourceList } from '../shared';
import './styles.css';

const initial: CaptureState = { phase: 'idle', generation: 0, peak: 0, rms: 0, callbacks: 0,
  samples: 0, signalObserved: false, cleanupErrors: [], message: 'Listening is off. Choose a source to begin.' };
function App() {
  const [state, setState] = useState(initial);
  const [list, setList] = useState<SourceList>();
  const [selected, setSelected] = useState<number[]>([]);
  const [scope, setScope] = useState<'processes' | 'system'>('processes');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tonePID, setTonePID] = useState<number>();
  const active = ['starting', 'waiting-audio', 'listening', 'stopping'].includes(state.phase);
  async function refresh() {
    setError(''); setBusy(true);
    try {
      const result = await window.capture.listSources();
      setList(result); setSelected(previous => previous.filter(id => result.sources.some(s => s.id === id)));
    } catch { setError('Could not list audio sources. Check that the native helper was built and an output device is available.'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const unsubscribe = window.capture.subscribe(setState);
    void window.capture.getState().then(setState);
    void refresh();
    return unsubscribe;
  }, []);
  async function start() {
    setError('');
    try { setState(await window.capture.start({ scope, processIDs: scope === 'system' ? [] : selected })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not start capture.'); }
  }
  async function stop() { try { setState(await window.capture.stop()); } catch { setError('Could not stop cleanly. Quit the application to terminate its helper.'); } }
  async function testTone() {
    try { const { pid } = await window.capture.playTestTone(); setTonePID(pid); setTimeout(() => void refresh(), 500); }
    catch { setError('Could not start test playback. Check the selected macOS output.'); }
  }
  const db = state.rms > 0 ? Math.max(-60, 20 * Math.log10(state.rms)) : -60;
  const status = state.phase === 'listening' ? 'Listening' : state.phase === 'waiting-audio' ? 'Waiting for audio' :
    state.phase === 'starting' ? 'Starting' : state.phase === 'stopping' ? 'Stopping' : state.phase === 'error' ? 'Needs attention' : 'Listening off';
  return <main>
    <header><div className="eyebrow">INTERVIEW QUESTION ASSISTANT</div>
      <h1>Check your meeting audio.</h1>
      <p className="subtitle">Choose what to listen to, then verify the signal before your interview.</p>
    </header>
    <section className="panel" aria-labelledby="source-heading">
      <div className="section-heading"><h2 id="source-heading">1. Choose an audio source</h2>
        <button className="secondary" onClick={() => void refresh()} disabled={active || busy}>{busy ? 'Refreshing…' : 'Refresh sources'}</button></div>
      <fieldset disabled={active}><legend className="sr-only">Capture scope</legend>
        <label className="scope"><input type="radio" name="scope" checked={scope === 'processes'} onChange={() => setScope('processes')} /> Selected audio processes</label>
        <p className="hint">Select the processes for your meeting app. Browser processes may include other tabs. Refresh if the meeting restarts.</p>
        {scope === 'processes' && <div className="sources" aria-label="Available audio processes">
          {list?.sources.length === 0 && <p className="empty">Play audio in your meeting app, then refresh sources.</p>}
          {list?.sources.map(source => <label key={source.id} className="source" data-source-id={source.id}>
            <input type="checkbox" checked={selected.includes(source.id)} onChange={event => setSelected(ids => event.target.checked ? [...ids, source.id] : ids.filter(id => id !== source.id))} />
            <span className="source-copy"><strong>{source.name}{source.pid === tonePID ? ' · generated test tone' : ''}</strong>
              <span>{source.bundleID || 'No bundle identifier'} · PID {source.pid}</span></span>
            <span className={source.running ? 'activity playing' : 'activity'}>{source.running ? 'Playing' : 'Idle'}</span>
          </label>)}
        </div>}
        <label className="scope system"><input type="radio" name="scope" checked={scope === 'system'} onChange={() => setScope('system')} /> All system audio</label>
        <p className="hint">Includes other applications and notification sounds. Capture stays within this scope until you stop.</p>
      </fieldset>
      <div className="route">macOS default output: <strong>{list?.output.name ?? 'Checking…'}</strong><span>Meeting apps may use a different output.</span></div>
    </section>
    <section className="panel" aria-labelledby="listen-heading">
      <div className="section-heading"><h2 id="listen-heading">2. Start and check the signal</h2>
        <span className={`badge ${state.phase}`} data-testid="status">{status}</span></div>
      <p className="state-message" role="status" aria-live="polite">{state.message}</p>
      <div className="meter" role="meter" aria-label="Incoming audio level" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(db)}>
        <div className="meter-fill" style={{ transform: `scaleX(${active ? (db + 60) / 60 : 0})` }} />
      </div>
      <div className="meter-labels"><span>Quiet</span><span>{active && state.rms > 0 ? `${db.toFixed(0)} dBFS` : 'No signal'}</span><span>Loud</span></div>
      <div className="controls"><button className="primary" data-testid="start" onClick={() => void start()} disabled={active || busy || (scope === 'processes' && selected.length === 0)}>Start listening</button>
        <button className="stop" data-testid="stop" onClick={() => void stop()} disabled={!active || state.phase === 'stopping'}>Stop listening</button>
        <button className="link" onClick={() => void window.capture.openPrivacySettings()}>Open privacy settings</button></div>
      <p className="hint">Allow system-audio recording if macOS asks. No signal can also mean silence or an incorrect source. After changing permission, restart the app if macOS requests it, then press Start.</p>
      {state.stopDurationMs !== undefined && <p className="diagnostic">Last stop confirmed in {Math.round(state.stopDurationMs)} ms{state.forcedStop ? ' · forced termination' : ' · helper exited'}.</p>}
      {state.nativeStage && <p className="diagnostic">Capture stage: {state.nativeStage}{state.nativeCode !== undefined ? ` · macOS status ${state.nativeCode}` : ''}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
    <details className="panel test-panel"><summary>Try a generated test tone</summary>
      <p>Plays a quiet 440 Hz tone for up to 30 seconds. Refresh sources and select its audio process, then press Start. Adjust your output volume first.</p>
      <div className="controls"><button className="secondary" onClick={() => void testTone()} disabled={active}>Play test tone</button>
        <button className="secondary" onClick={() => { void window.capture.stopTestTone(); setTonePID(undefined); }}>Stop test tone</button></div>
    </details>
    <footer><strong>Local audio check</strong><span>Audio levels only. No recording, transcription, or cloud connection.</span>
      <span>Development prototype · macOS 14.2+ API · arm64 build</span></footer>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App />);

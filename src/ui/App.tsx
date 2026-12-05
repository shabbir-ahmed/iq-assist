import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import type { CaptureState, SourceList, SpeechSupport } from "../shared";
import "./styles.css";

const initial: CaptureState = {
	phase: "idle",
	generation: 0,
	peak: 0,
	rms: 0,
	callbacks: 0,
	samples: 0,
	signalObserved: false,
	cleanupErrors: [],
	message: "Listening is off. Choose a source to begin.",
};
function App() {
	const [state, setState] = useState(initial);
	const [list, setList] = useState<SourceList>();
	const [selected, setSelected] = useState<number[]>([]);
	const [scope, setScope] = useState<"processes" | "system">("processes");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [tonePID, setTonePID] = useState<number>();
	const [transcribe, setTranscribe] = useState(true);
	const [support, setSupport] = useState<SpeechSupport>();
	const [preparing, setPreparing] = useState(false);
	const transcriptPane = useRef<HTMLDivElement>(null);
	const followTranscript = useRef(true);
	const active = [
		"starting",
		"waiting-audio",
		"listening",
		"stopping",
	].includes(state.phase);
	async function refresh() {
		setError("");
		setBusy(true);
		try {
			const result = await window.capture.listSources();
			setList(result);
			setSelected((previous) =>
				previous.filter((id) =>
					result.sources.some((s) => s.id === id),
				),
			);
		} catch {
			setError(
				"Could not list audio sources. Check that the native helper was built and an output device is available.",
			);
		} finally {
			setBusy(false);
		}
	}
	useEffect(() => {
		const update = (next: CaptureState) =>
			setState((previous) =>
				next.generation >= previous.generation ? next : previous,
			);
		const unsubscribe = window.capture.subscribe(update);
		void window.capture.getState().then(update);
		void window.capture
			.speechSupport()
			.then(setSupport)
			.catch(() =>
				setSupport({
					available: false,
					ready: false,
					message:
						"Could not check the local model. Restart the app to retry.",
				}),
			);
		void refresh();
		return unsubscribe;
	}, []);
	async function start() {
		setError("");
		try {
			followTranscript.current = true;
			setState(
				await window.capture.start({
					scope,
					processIDs: scope === "system" ? [] : selected,
					transcribe,
				}),
			);
			if (transcribe)
				document
					.getElementById("transcript-heading")
					?.scrollIntoView({ block: "start" });
		} catch (e) {
			setError(
				e instanceof Error ? e.message : "Could not start capture.",
			);
		}
	}
	async function stop() {
		try {
			setState(await window.capture.stop());
		} catch {
			setError(
				"Could not stop cleanly. Quit the application to terminate its helper.",
			);
		}
	}
	async function testTone() {
		try {
			const { pid } = await window.capture.playTestTone();
			setTonePID(pid);
			setTimeout(() => void refresh(), 500);
		} catch {
			setError(
				"Could not start test playback. Check the selected macOS output.",
			);
		}
	}
	async function prepareSpeech() {
		setPreparing(true);
		setError("");
		try {
			setSupport(await window.capture.prepareSpeech());
		} catch (e) {
			setError(
				e instanceof Error
					? e.message
					: "Could not prepare the English model.",
			);
		} finally {
			setPreparing(false);
		}
	}
	const segments = state.transcript?.segments ?? [];
	const finalized = segments.filter((segment) => segment.final);
	const interim = segments
		.filter((segment) => !segment.final)
		.map((segment) => segment.text)
		.join(" ");
	useEffect(() => {
		if (transcriptPane.current && followTranscript.current)
			transcriptPane.current.scrollTop =
				transcriptPane.current.scrollHeight;
	}, [state.transcript]);
	const db = state.rms > 0 ? Math.max(-60, 20 * Math.log10(state.rms)) : -60;
	const status =
		state.phase === "listening"
			? "Listening"
			: state.phase === "waiting-audio"
				? "Waiting for audio"
				: state.phase === "starting"
					? "Starting"
					: state.phase === "stopping"
						? "Stopping"
						: state.phase === "error"
							? "Needs attention"
							: "Listening off";
	return (
		<main>
			<header>
				<div className="eyebrow">INTERVIEW QUESTION ASSISTANT</div>
				<h1>Follow the conversation.</h1>
				<p className="subtitle">
					Capture meeting audio and read live English transcription on
					your Mac.
				</p>
			</header>
			<section className="panel" aria-labelledby="source-heading">
				<div className="section-heading">
					<h2 id="source-heading">1. Choose an audio source</h2>
					<button
						className="secondary"
						onClick={() => void refresh()}
						disabled={active || busy || preparing}
					>
						{busy ? "Refreshing…" : "Refresh sources"}
					</button>
				</div>
				<fieldset disabled={active}>
					<legend className="sr-only">Capture scope</legend>
					<label className="scope">
						<input
							type="radio"
							name="scope"
							checked={scope === "processes"}
							onChange={() => setScope("processes")}
						/>{" "}
						Selected audio processes
					</label>
					<p className="hint">
						Select the processes for your meeting app. Browser
						processes may include other tabs. Refresh if the meeting
						restarts.
					</p>
					{scope === "processes" && (
						<div
							className="sources"
							aria-label="Available audio processes"
						>
							{list?.sources.length === 0 && (
								<p className="empty">
									Play audio in your meeting app, then refresh
									sources.
								</p>
							)}
							{list?.sources.map((source) => (
								<label
									key={source.id}
									className="source"
									data-source-id={source.id}
								>
									<input
										type="checkbox"
										checked={selected.includes(source.id)}
										onChange={(event) =>
											setSelected((ids) =>
												event.target.checked
													? [...ids, source.id]
													: ids.filter(
															(id) =>
																id !==
																source.id,
														),
											)
										}
									/>
									<span className="source-copy">
										<strong>
											{source.name}
											{source.pid === tonePID
												? " · generated test tone"
												: ""}
										</strong>
										<span>
											{source.bundleID ||
												"No bundle identifier"}{" "}
											· PID {source.pid}
										</span>
									</span>
									<span
										className={
											source.running
												? "activity playing"
												: "activity"
										}
									>
										{source.running ? "Playing" : "Idle"}
									</span>
								</label>
							))}
						</div>
					)}
					<label className="scope system">
						<input
							type="radio"
							name="scope"
							checked={scope === "system"}
							onChange={() => setScope("system")}
						/>{" "}
						All system audio
					</label>
					<p className="hint">
						Includes other applications and notification sounds.
						Capture stays within this scope until you stop.
					</p>
				</fieldset>
				<div className="route">
					macOS default output:{" "}
					<strong>{list?.output.name ?? "Checking…"}</strong>
					<span>Meeting apps may use a different output.</span>
				</div>
			</section>
			<section className="panel" aria-labelledby="listen-heading">
				<div className="section-heading">
					<h2 id="listen-heading">2. Start and check the signal</h2>
					<span
						className={`badge ${state.phase}`}
						data-testid="status"
					>
						{status}
					</span>
				</div>
				<div className="speech-setup">
					<label className="scope">
						<input
							data-testid="enable-transcription"
							type="checkbox"
							checked={transcribe}
							disabled={active || preparing}
							onChange={(event) =>
								setTranscribe(event.target.checked)
							}
						/>{" "}
						Live English transcript on this Mac
					</label>
					<p className="hint" data-testid="speech-support">
						{preparing
							? "Preparing the English model. This may download model assets from Apple…"
							: (support?.message ??
								"Checking the on-device speech model…")}
					</p>
					{support?.available && !support.ready && (
						<button
							className="secondary"
							data-testid="prepare-speech"
							disabled={active || preparing}
							onClick={() => void prepareSpeech()}
						>
							{preparing
								? "Preparing model…"
								: "Prepare free English model"}
						</button>
					)}
					<p className="hint">
						No API key or subscription. Model setup may need a
						one-time download; transcription runs locally. New
						sessions replace the current transcript.
					</p>
				</div>
				<p className="state-message" role="status" aria-live="polite">
					{state.message}
				</p>
				<div
					className="meter"
					role="meter"
					aria-label="Incoming audio level"
					aria-valuemin={-60}
					aria-valuemax={0}
					aria-valuenow={Math.round(db)}
				>
					<div
						className="meter-fill"
						style={{
							transform: `scaleX(${active ? (db + 60) / 60 : 0})`,
						}}
					/>
				</div>
				<div className="meter-labels">
					<span>Quiet</span>
					<span>
						{active && state.rms > 0
							? `${db.toFixed(0)} dBFS`
							: "No signal"}
					</span>
					<span>Loud</span>
				</div>
				<div className="controls">
					<button
						className="primary"
						data-testid="start"
						onClick={() => void start()}
						disabled={
							active ||
							busy ||
							preparing ||
							(transcribe && !support?.ready) ||
							(scope === "processes" && selected.length === 0)
						}
					>
						Start listening
					</button>
					<button
						className="stop"
						data-testid="stop"
						onClick={() => void stop()}
						disabled={!active || state.phase === "stopping"}
					>
						Stop listening
					</button>
					<button
						className="link"
						onClick={() =>
							void window.capture.openPrivacySettings()
						}
					>
						Open privacy settings
					</button>
				</div>
				<p className="hint">
					Allow system-audio recording if macOS asks. No signal can
					also mean silence or an incorrect source. After changing
					permission, restart the app if macOS requests it, then press
					Start.
				</p>
				{state.stopDurationMs !== undefined && (
					<p className="diagnostic">
						Last stop confirmed in{" "}
						{Math.round(state.stopDurationMs)} ms
						{state.forcedStop
							? " · forced termination"
							: " · helper exited"}
						.
					</p>
				)}
				{state.nativeStage && (
					<p className="diagnostic">
						Capture stage: {state.nativeStage}
						{state.nativeCode !== undefined
							? ` · macOS status ${state.nativeCode}`
							: ""}
					</p>
				)}
				{error && (
					<p className="error" role="alert">
						{error}
					</p>
				)}
			</section>
			<section className="panel" aria-labelledby="transcript-heading">
				<div className="section-heading">
					<h2 id="transcript-heading">3. Live transcript</h2>
					<div className="transcript-actions">
						{active && (
							<button
								className="stop"
								data-testid="transcript-stop"
								disabled={state.phase === "stopping"}
								onClick={() => void stop()}
							>
								Stop listening
							</button>
						)}
						<button
							className="secondary"
							data-testid="clear-transcript"
							disabled={
								active || preparing || segments.length === 0
							}
							onClick={() => {
								void window.capture
									.clearTranscript()
									.then(setState);
							}}
						>
							Clear transcript
						</button>
					</div>
				</div>
				<p className="hint" role="status">
					{state.transcription?.message ??
						"Enable live transcription, then press Start."}
				</p>
				{state.transcript?.truncated && (
					<p className="hint">
						Earlier text was removed from this bounded session view.
					</p>
				)}
				<div
					className="transcript-pane"
					ref={transcriptPane}
					onScroll={(event) => {
						const pane = event.currentTarget;
						followTranscript.current =
							pane.scrollHeight -
								pane.scrollTop -
								pane.clientHeight <
							45;
					}}
				>
					<p
						className="final-text"
						data-testid="transcript-final"
						role="log"
						aria-live="polite"
					>
						{finalized.map((segment) => (
							<span key={segment.id}>{segment.text} </span>
						))}
					</p>
					{interim && (
						<div className="interim-text" aria-live="off">
							<span className="draft-label">
								{active ? "Tentative" : "Unfinished phrase"}
							</span>
							<p data-testid="transcript-interim">{interim}</p>
						</div>
					)}
					{segments.length === 0 && (
						<p className="empty">
							Spoken words will appear here while listening.
							Tentative wording updates until it is finalized.
						</p>
					)}
				</div>
				<p className="hint">
					Text stays in memory. Stop listening before clearing it.
				</p>
			</section>
			<details className="panel test-panel">
				<summary>Try a generated test tone</summary>
				<p>
					Plays a quiet 440 Hz tone for up to 30 seconds. Refresh
					sources and select its audio process, then press Start.
					Adjust your output volume first.
				</p>
				<div className="controls">
					<button
						className="secondary"
						onClick={() => void testTone()}
						disabled={active}
					>
						Play test tone
					</button>
					<button
						className="secondary"
						onClick={() => {
							void window.capture.stopTestTone();
							setTonePID(undefined);
						}}
					>
						Stop test tone
					</button>
				</div>
			</details>
			<footer>
				<strong>On-device speech recognition</strong>
				<span>
					Audio and transcripts stay on this Mac. No saved recording
					or paid service.
				</span>
				<span>
					Development prototype · capture: macOS 14.2+ · live text:
					macOS 26+ · arm64 build
				</span>
			</footer>
		</main>
	);
}
createRoot(document.getElementById("root")!).render(<App />);

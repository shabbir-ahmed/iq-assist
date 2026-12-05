export interface AudioSource {
  id: number;
  pid: number;
  name: string;
  bundleID: string;
  running: boolean;
}
export interface SourceList {
  sources: AudioSource[];
  output: { id: number; name: string; uid: string; sampleRate: number };
}
export type CaptureSelection = { scope: 'processes' | 'system'; processIDs: number[] };
export type CapturePhase = 'idle' | 'starting' | 'waiting-audio' | 'listening' | 'stopping' | 'stopped' | 'error';
export interface CaptureState {
  phase: CapturePhase;
  message: string;
  generation: number;
  peak: number;
  rms: number;
  callbacks: number;
  samples: number;
  signalObserved: boolean;
  cleanupErrors: string[];
  stopDurationMs?: number;
  forcedStop?: boolean;
  sampleRate?: number;
  channels?: number;
  reason?: string;
  nativeStage?: string;
  nativeCode?: number;
}
export interface CaptureAPI {
  listSources(): Promise<SourceList>;
  start(selection: CaptureSelection): Promise<CaptureState>;
  stop(): Promise<CaptureState>;
  getState(): Promise<CaptureState>;
  openPrivacySettings(): Promise<void>;
  playTestTone(): Promise<{ pid: number }>;
  stopTestTone(): Promise<void>;
  subscribe(callback: (state: CaptureState) => void): () => void;
}
declare global {
  interface Window { capture: CaptureAPI }
}

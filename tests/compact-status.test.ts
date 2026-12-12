import test from "node:test";
import assert from "node:assert/strict";
import { compactStatus } from "../src/ui/compact-status";
import type { CaptureState } from "../src/shared";
const state = (patch: Partial<CaptureState> = {}): CaptureState => ({ phase:"idle",message:"Choose audio.",generation:0,peak:0,rms:0,callbacks:0,samples:0,signalObserved:false,cleanupErrors:[],...patch });
test("Stop is available during source validation before native capture starts",()=>{
    assert.equal(compactStatus(state(),true).canStop,true);assert.equal(compactStatus(state(),true).label,"Starting");
    assert.equal(compactStatus(state()).canStop,false);
});
test("transcription failure is distinct from an active audio session and still offers Stop",()=>{
    const status=compactStatus(state({phase:"listening",transcription:{status:"error",message:"Recognition failed."}}));
    assert.equal(status.label,"Transcription unavailable");assert.equal(status.detail,"Recognition failed.");assert.equal(status.canStop,true);
});
test("audio-only, waiting and stopping states do not claim successful transcription",()=>{
    assert.equal(compactStatus(state({phase:"listening",transcription:{status:"disabled",message:"Audio only."}})).label,"Listening · audio only");
    assert.equal(compactStatus(state({phase:"waiting-audio"})).label,"Waiting for audio");
    assert.equal(compactStatus(state({phase:"stopping"}),true).canStop,false);
    assert.equal(compactStatus(state({phase:"stopped"})).label,"Listening off");
});

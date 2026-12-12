import test from "node:test";
import assert from "node:assert/strict";
import { StartRequests } from "../src/start-requests";
import type { CaptureState } from "../src/shared";

function setup() {
    let state: CaptureState = { phase:"idle",message:"Off",generation:0,peak:0,rms:0,callbacks:0,samples:0,signalObserved:false,cleanupErrors:[] };
    let starts=0,stops=0,changes=0;
    const gate=new StartRequests({snapshot:()=>({...state}),start:()=>{starts++;state={...state,phase:"starting",generation:state.generation+1};return {...state};},stop:async()=>{stops++;state={...state,phase:"stopped"};return {...state};}},()=>changes++);
    return {gate,get starts(){return starts;},get stops(){return stops;},get changes(){return changes;}};
}
test("Stop cancels pending source validation; its late Start never launches a helper",async()=>{
    const s=setup(),ticket=s.gate.begin();assert.equal(s.gate.pendingStart,true);
    await s.gate.stop();const result=s.gate.start({},ticket);
    assert.equal(result.phase,"stopped");assert.equal(s.starts,0);assert.equal(s.stops,1);assert.equal(s.gate.pendingStart,false);
});
test("an old request or its cleanup cannot consume or cancel a newer explicit Start",async()=>{
    const s=setup(),old=s.gate.begin();await s.gate.stop();const next=s.gate.begin();
    s.gate.start({},old);s.gate.cancel(old);assert.equal(s.gate.pendingStart,true);assert.equal(s.starts,0);
    assert.equal(s.gate.start({},next).generation,1);assert.equal(s.starts,1);assert.equal(s.gate.pendingStart,false);
});
test("duplicate Begin and consumed tickets do not create additional capture sessions",()=>{
    const s=setup(),ticket=s.gate.begin();assert.throws(()=>s.gate.begin(),/Stop/);
    s.gate.start({},ticket);s.gate.start({},ticket);assert.equal(s.starts,1);assert.throws(()=>s.gate.begin(),/Stop/);
});
test("failed native Start releases the pending menu state and permits a later request",()=>{
    let fail=true;
    const gate=new StartRequests({snapshot:()=>({phase:"idle"} as CaptureState),start:()=>{if(fail)throw Error("invalid scope");return {} as CaptureState;},stop:async()=>({} as CaptureState)},()=>{});
    const ticket=gate.begin();assert.throws(()=>gate.start({},ticket),/scope/);assert.equal(gate.pendingStart,false);
    fail=false;gate.start({},gate.begin());assert.equal(gate.pendingStart,false);
});
test("malformed and stale cancellation requests cannot alter the active pending request",()=>{
    const s=setup(),ticket=s.gate.begin(),changes=s.changes;
    for(const bad of [null,undefined,0,-1,NaN,1.2,"1",{}]){assert.throws(()=>s.gate.start({},bad));assert.throws(()=>s.gate.cancel(bad));}
    s.gate.cancel(ticket+1);assert.equal(s.gate.pendingStart,true);assert.equal(s.changes,changes);
    s.gate.cancel(ticket);assert.equal(s.gate.pendingStart,false);
});

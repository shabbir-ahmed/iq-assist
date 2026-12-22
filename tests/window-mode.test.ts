import test from "node:test";
import assert from "node:assert/strict";
import { WindowModeController, type Bounds, type WindowPort } from "../src/window-mode";
import type { WindowView } from "../src/shared";

class FakeWindow implements WindowPort {
    bounds = { x: 100, y: 50, width: 1040, height: 720 };
    maximized = false; fullScreen = false; pinned = false;
    visible = true; minimized = false; pinCalls: boolean[] = []; onPin?: () => void; refuse = false; fail = false;
    minimum = [760, 650]; maximizable = true; fullScreenable = true; title = "";
    getNormalBounds() { return { ...this.bounds }; }
    isMaximized() { return this.maximized; }
    isFullScreen() { return this.fullScreen; }
    maximize() { this.maximized = true; }
    unmaximize() { this.maximized = false; }
    setBounds(bounds: Bounds) { this.bounds = { ...bounds }; }
    setMinimumSize(w: number, h: number) { this.minimum = [w, h]; }
    setMaximizable(value: boolean) { this.maximizable = value; }
    setFullScreenable(value: boolean) { this.fullScreenable = value; }
    setAlwaysOnTop(value: boolean) { this.pinCalls.push(value); if (this.fail) throw Error("Native pin failed"); this.pinned = this.refuse ? false : value; this.onPin?.(); }
    isVisible() { return this.visible; }
    isMinimized() { return this.minimized; }
    isAlwaysOnTop() { return this.pinned; }
    setTitle(value: string) { this.title = value; }
}
function setup() {
    let now = 0;
    const window = new FakeWindow(), events: WindowView[] = [];
    const mode = new WindowModeController(window, () => ({ x: 0, y: 0, width: 1440, height: 900 }), state => events.push(state), () => now);
    return { window, mode, events, advance: (ms: number) => now += ms };
}
test("compact switching restores full geometry, zoom state and constraints", () => {
    const { window, mode } = setup(), full = { ...window.bounds };
    window.maximized = true;
    mode.setMode("compact");
    assert.equal(window.maximized, false);assert.deepEqual(window.minimum, [320,300]);assert.equal(window.maximizable,false);
    window.bounds = { x: 30, y: 40, width: 380, height: 400 };
    mode.setMode("full");
    assert.deepEqual(window.bounds,full);assert.equal(window.maximized,true);assert.deepEqual(window.minimum,[760,650]);
    mode.setMode("compact");assert.deepEqual(window.bounds,{x:30,y:40,width:380,height:400});
});
test("pinning is explicit, native-backed and resets when returning to full view", () => {
    const { mode, window } = setup();
    assert.throws(() => mode.setPinned(true),/Compact/);
    mode.setMode("compact");assert.equal(mode.snapshot().pinned,false);
    mode.setPinned(true);assert.equal(window.pinned,true);assert.equal(mode.snapshot().pinned,true);
    mode.setMode("full");assert.equal(window.pinned,false);
    mode.setMode("compact");assert.equal(mode.snapshot().pinned,false);
});
test("duplicate and malformed IPC requests cannot overwrite geometry or pin state", () => {
    const {mode,window,events}=setup();mode.setMode("compact");mode.setPinned(true);
    const before=mode.snapshot(),bounds={...window.bounds},count=events.length;
    mode.setMode("compact");mode.setPinned(true);
    for(const value of [null,{},"true",1])assert.throws(()=>mode.setPinned(value));
    for(const value of [null,{},"mini",true])assert.throws(()=>mode.setMode(value));
    assert.deepEqual(mode.snapshot(),before);assert.deepEqual(window.bounds,bounds);assert.equal(events.length,count);
});
test("a disconnected display cannot strand the compact window off screen", () => {
    const {mode,window}=setup();window.bounds.x=5000;window.bounds.y=3000;
    mode.setMode("compact");assert.ok(window.bounds.x+window.bounds.width<=1440);assert.ok(window.bounds.y+window.bounds.height<=900);
});
test("full-screen switching rejects before changing native bounds or published state", () => {
    const {mode,window,events}=setup();window.fullScreen=true;const bounds={...window.bounds};
    assert.throws(()=>mode.setMode("compact"),/Exit full screen/);assert.deepEqual(window.bounds,bounds);assert.equal(events.length,0);assert.equal(mode.snapshot().mode,"full");
});

test("native pin drift is observable before recovery, then restored only after explicit Pin", () => {
    const {mode, window, events}=setup();mode.setMode("compact");
    mode.reconcilePin();assert.deepEqual(window.pinCalls,[false]);
    mode.setPinned(true);const before=mode.snapshot();window.pinned=false;
    assert.equal(mode.snapshot().pinned,false); // Never hide a native failure behind a cached boolean.
    assert.equal(events.length,2);mode.reconcilePin();
    assert.equal(window.pinned,true);assert.equal(mode.snapshot().pinned,true);
    assert.equal(mode.snapshot().revision,before.revision+1);assert.deepEqual(window.pinCalls,[false,true,true]);
    mode.reconcilePin();assert.deepEqual(window.pinCalls,[false,true,true]);
});
test("hidden/minimized windows keep intent without being shown, raised or focused; restore can reconcile", () => {
    const {mode,window}=setup();mode.setMode("compact");mode.setPinned(true);window.pinned=false;
    window.visible=false;mode.reconcilePin();assert.equal(window.pinned,false);
    window.visible=true;window.minimized=true;mode.reconcilePin();assert.equal(window.pinned,false);
    assert.deepEqual(window.pinCalls,[false,true]);window.minimized=false;mode.reconcilePin();assert.equal(window.pinned,true);
});
test("Unpin/full return revoke recovery before native callbacks and stale observations", () => {
    const {mode,window}=setup();mode.setMode("compact");mode.setPinned(true);
    window.onPin=()=>mode.reconcilePin();mode.setPinned(false);window.pinned=false;mode.reconcilePin();assert.equal(window.pinned,false);
    mode.setPinned(true);mode.setMode("full");assert.equal(window.pinned,false);mode.reconcilePin();assert.equal(window.pinned,false);
    mode.setMode("compact");mode.reconcilePin();assert.equal(window.pinned,false);
});
test("synchronous native pin callbacks cannot recurse into duplicate recovery", () => {
    const {mode,window}=setup();mode.setMode("compact");window.onPin=()=>mode.reconcilePin();mode.setPinned(true);window.pinned=false;mode.reconcilePin();
    assert.deepEqual(window.pinCalls,[false,true,true]);assert.equal(mode.snapshot().pinned,true);
});
test("flapping native state exhausts a bounded recovery burst; explicit retry rearms it", () => {
    const {mode,window,advance}=setup();mode.setMode("compact");mode.setPinned(true);
    for(let i=0;i<3;i++){window.pinned=false;mode.reconcilePin();advance(100);}
    window.pinned=false;assert.throws(()=>mode.reconcilePin(),/could not stay enabled/);
    const count=window.pinCalls.length;mode.reconcilePin();assert.equal(window.pinCalls.length,count);assert.equal(mode.snapshot().pinned,false);
    mode.setPinned(true);window.pinned=false;mode.reconcilePin();assert.equal(window.pinned,true);
});
test("stable time expires the recovery burst without enabling an unrequested pin", () => {
    const {mode,window,advance}=setup();mode.setMode("compact");mode.setPinned(true);
    for(let i=0;i<8;i++){window.pinned=false;mode.reconcilePin();advance(2100);}
    mode.setPinned(false);advance(2100);mode.reconcilePin();assert.equal(window.pinned,false);
});
test("native refusal/errors disarm automatic recovery and retain an honest native snapshot", () => {
    for(const failure of ["refuse","fail"] as const){const {mode,window}=setup();mode.setMode("compact");mode.setPinned(true);window.pinned=false;window[failure]=true;
        assert.throws(()=>mode.reconcilePin());const count=window.pinCalls.length;mode.reconcilePin();assert.equal(window.pinCalls.length,count);assert.equal(mode.snapshot().pinned,false);
        window[failure]=false;mode.setPinned(true);assert.equal(window.pinned,true);
    }
});

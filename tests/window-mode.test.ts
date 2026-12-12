import test from "node:test";
import assert from "node:assert/strict";
import { WindowModeController, type Bounds, type WindowPort } from "../src/window-mode";
import type { WindowView } from "../src/shared";

class FakeWindow implements WindowPort {
    bounds = { x: 100, y: 50, width: 1040, height: 720 };
    maximized = false; fullScreen = false; pinned = false;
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
    setAlwaysOnTop(value: boolean) { this.pinned = value; }
    isAlwaysOnTop() { return this.pinned; }
    setTitle(value: string) { this.title = value; }
}
function setup() {
    const window = new FakeWindow(), events: WindowView[] = [];
    const mode = new WindowModeController(window, () => ({ x: 0, y: 0, width: 1440, height: 900 }), state => events.push(state));
    return { window, mode, events };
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

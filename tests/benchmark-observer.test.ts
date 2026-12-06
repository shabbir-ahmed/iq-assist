import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
test('UI observer stamps second-frame snapshots and marks offscreen/hidden text separately', () => {
    let mutation: () => void = () => { };
    let clock = 100;
    let disconnected = false;
    const callbacks: (() => void)[] = [];
    const rect = { width: 100, height: 40, top: 10, left: 10, bottom: 50, right: 110 };
    const clip = { parentElement: null, getBoundingClientRect: () => ({ top: 0, bottom: 150, left: 0, right: 500 }) };
    const final = { textContent: '', parentElement: clip, getBoundingClientRect: () => rect };
    const interim = { textContent: 'partial words', getBoundingClientRect: () => rect };
    const document = { visibilityState: 'visible', hasFocus: () => true, body: {}, querySelector: (selector: string) => selector.includes('transcript-final') ? final : selector.includes('transcript-interim') ? interim : null };
    const window: any = {};
    const context = { window, document, getComputedStyle: () => ({ overflowY: 'hidden', overflowX: 'visible' }), innerHeight: 500, innerWidth: 500, performance: { now: () => clock }, requestAnimationFrame: (cb: () => void) => callbacks.push(cb), MutationObserver: class {
            constructor(cb: () => void) { mutation = cb; }
            observe() { }
            disconnect() { disconnected = true; }
        } };
    const code = readFileSync('scripts/benchmark-observer.mjs', 'utf8').replace('export function', 'function');
    runInNewContext(code + '\ninstallObserver();', context);
    assert.equal(window.__speechBench.records.filter((e: any) => e.surface === 'render').length, 0);
    callbacks.shift()!();
    assert.equal(window.__speechBench.records.filter((e: any) => e.surface === 'render').length, 0);
    clock = 116;
    callbacks.shift()!();
    assert.equal(window.__speechBench.records.find((e: any) => e.channel === 'interim' && e.surface === 'render').timeMs, 116);
    const flush = () => { callbacks.shift()!(); callbacks.shift()!(); };
    const before = window.__speechBench.records.length;
    final.textContent = 'DOM before paint';
    mutation();
    assert.ok(window.__speechBench.records.length > before);
    assert.equal(window.__speechBench.records.at(-1).surface, 'dom');
    flush();
    final.textContent = 'new final wording';
    rect.bottom = 600;
    mutation();
    flush();
    const finals = window.__speechBench.records.filter((e: any) => e.channel === 'final');
    assert.equal(finals.at(-1).visible, false);
    rect.bottom = 180;
    final.textContent = 'clipped by pane';
    mutation();
    flush();
    assert.equal(window.__speechBench.records.filter((e: any) => e.channel === 'final').at(-1).visible, false);
    document.visibilityState = 'hidden';
    final.textContent = 'hidden revision';
    mutation();
    flush();
    assert.equal(window.__speechBench.records.at(-1).documentVisible, false);
    window.__speechBench.dispose();
    assert.equal(disconnected, true);
});

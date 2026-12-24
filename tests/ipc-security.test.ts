import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ipcContracts, ipcLimits, trustedIPCHandler, validateIPCRequest, type IPCChannel } from '../src/ipc-security';
const url = 'file:///Applications/Test%20App.app/Contents/Resources/app.asar/build/ui/index.html';
function context() { const frame = { url }, contents = { mainFrame: frame, isDestroyed: () => false, getURL: () => frame.url }, window = { webContents: contents, isDestroyed: () => false }; return { frame, contents, window, event: { sender: contents, senderFrame: frame } }; }
function argsFor(channel: IPCChannel) { return ipcContracts[channel].map(type => type === 'object' ? (channel.endsWith(':choose') ? { epoch: 0, profileRevision: 0 } : {}) : type === 'number' ? 1 : type === 'boolean' ? false : 'value'); }
test('the reviewed contract inventory covers every registered channel and every preload invoke', () => { const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), preload = readFileSync(new URL('../src/preload.ts', import.meta.url), 'utf8'); const registered = [...main.matchAll(/handle\("([^"]+)"/g)].map(m => m[1]); assert.equal(new Set(registered).size, registered.length); assert.deepEqual([...registered].sort(), Object.keys(ipcContracts).sort()); const exposed = [...preload.matchAll(/ipcRenderer\.invoke\("([^"]+)"/g)].map(m => m[1]); assert.deepEqual([...new Set(exposed)].sort(), [...registered].sort()); });
test('every channel permits its admitted envelope only for the exact trusted main document/frame', () => { for (const channel of Object.keys(ipcContracts) as IPCChannel[]) {
    const c = context();
    let calls = 0;
    const handler = trustedIPCHandler(channel, () => c.window, url, (...args) => { calls++; return args; });
    const args = argsFor(channel);
    assert.deepEqual(handler(c.event, ...args), args, channel);
    assert.equal(calls, 1);
} });
test('every channel rejects another window, absent sender, absent frame and same-URL child frame before dispatch', () => { for (const channel of Object.keys(ipcContracts) as IPCChannel[]) {
    const c = context();
    let calls = 0;
    const handler = trustedIPCHandler(channel, () => c.window, url, () => calls++);
    for (const event of [{ sender: {}, senderFrame: c.frame }, { sender: null, senderFrame: c.frame }, { sender: c.contents, senderFrame: null }, { sender: c.contents, senderFrame: { url } }])
        assert.throws(() => handler(event, ...argsFor(channel)), /Unauthorized window/);
    assert.equal(calls, 0, channel);
} });
test('destroyed/detached window state and unreadable frame URLs fail closed without domain work', () => { for (const mode of ['missing', 'window', 'contents', 'throws']) {
    const c = context();
    let calls = 0;
    if (mode === 'window')
        c.window.isDestroyed = () => true;
    if (mode === 'contents')
        c.contents.isDestroyed = () => true;
    if (mode === 'throws')
        c.contents.getURL = () => { throw Error('Detached'); };
    const h = trustedIPCHandler('capture:stop', () => mode === 'missing' ? undefined : c.window, url, () => calls++);
    assert.throws(() => h(c.event), /Unauthorized window/);
    assert.equal(calls, 0);
} });
test('same-window unexpected local/remote/data documents, query variants and lookalike paths are denied', () => { for (const target of [url + '?extra=1', url.replace('index.html', 'other.html'), url + '.evil', 'https://example.test/index.html', 'data:text/html,test', 'file:///etc/passwd']) {
    const c = context();
    c.frame.url = target;
    let calls = 0;
    const h = trustedIPCHandler('capture:state', () => c.window, url, () => calls++);
    assert.throws(() => h(c.event), /Unauthorized window/);
    assert.equal(calls, 0);
} const c = context(); c.frame.url += '#question-heading'; assert.equal(trustedIPCHandler('capture:state', () => c.window, url, () => true)(c.event), true); });
test('authorization precedes validation and sensitive state/error oracles', () => { const c = context(), h = trustedIPCHandler('capture:start', () => c.window, url, () => assert.fail('must not dispatch')); assert.throws(() => h({ sender: {}, senderFrame: null }, 'bad'), /^Error: Unauthorized window\.$/); });
test('all channel argument counts and scalar types reject omitted/extra/wrong inputs before side effects', () => { for (const channel of Object.keys(ipcContracts) as IPCChannel[]) {
    const c = context();
    let calls = 0;
    const h = trustedIPCHandler(channel, () => c.window, url, () => calls++), args = argsFor(channel);
    assert.throws(() => h(c.event, ...args, 'extra'), /Invalid IPC/);
    if (args.length)
        assert.throws(() => h(c.event, ...args.slice(1)), /Invalid IPC/);
    for (let i = 0; i < args.length; i++) {
        const bad: unknown[] = [...args];
        bad[i] = null;
        assert.throws(() => h(c.event, ...bad), /Invalid IPC/);
    }
    assert.equal(calls, 0, channel);
} });
test('non-JSON-like objects, accessors, prototype fields, cycles, functions, symbols and non-finite numbers are rejected', () => { const cyclic: any = {}; cyclic.self = cyclic; let accessed = 0; const getter = Object.defineProperty({}, 'x', { get: () => { accessed++; return 'bad'; } }); for (const value of [new Date(), new Map(), new Set(), new Uint8Array([1]), cyclic, getter, { x: () => { } }, { x: Symbol('x') }, { x: 1n }, { x: NaN }, { x: Infinity }, JSON.parse('{"__proto__":{"x":1}}'), { constructor: 'x' }, { prototype: 'x' }])
    assert.throws(() => validateIPCRequest('practice:action', [value])); assert.equal(accessed, 0); });
test('payload byte/depth/node limits reject work before a domain handler, including sparse arrays', () => { const c = context(); let calls = 0; const h = trustedIPCHandler('practice:action', () => c.window, url, () => calls++); const deep: any = {}; let next = deep; for (let i = 0; i <= ipcLimits.depth; i++)
    next = next.x = {}; for (const v of [{ text: 'x'.repeat(ipcLimits.stringBytes + 1) }, { a: 'x'.repeat(ipcLimits.stringBytes), b: 'y'.repeat(ipcLimits.stringBytes) }, deep, { items: Array.from({ length: ipcLimits.nodes + 1 }, () => 0) }, { items: new Array(ipcLimits.nodes + 1) }])
    assert.throws(() => h(c.event, v), /Invalid IPC/); assert.equal(calls, 0); });
test('ordinary Unicode CV limits, shared plain objects, optional undefineds and shell-like data remain literal', () => { const shared = { text: 'Do not claim 50%. 🐱' }; for (const value of [{ type: 'resume-text', text: '猫'.repeat(30000) }, { a: shared, b: shared }, { type: 'draft', text: '<script>not code</script> $(not a command)', optional: undefined }])
    assert.doesNotThrow(() => validateIPCRequest('practice:action', [value])); assert.throws(() => validateIPCRequest('practice:action', [{ text: '\ud800' }]), /Invalid IPC/);
    assert.throws(() => validateIPCRequest('practice:action', [{ ['x'.repeat(ipcLimits.stringBytes + 1)]: true }]), /Invalid IPC/);
    assert.throws(() => validateIPCRequest('practice:action', [{ ['\ud800']: true }]), /Invalid IPC/);
});
test('native chooser bindings reject path injection, extra fields and invalid revisions', () => { for (const channel of ['resume-import:choose', 'guided-import:choose'] as const) {
    for (const binding of [{ epoch: 0, profileRevision: 0, path: '/outside.txt' }, { epoch: -1, profileRevision: 0 }, { epoch: 0, profileRevision: .5 }, { epoch: 0 }, { epoch: '0', profileRevision: 0 }])
        assert.throws(() => validateIPCRequest(channel, [binding]), /Invalid IPC/);
    assert.doesNotThrow(() => validateIPCRequest(channel, [{ epoch: 0, profileRevision: 0 }]));
} });
test('capture selection cannot smuggle executable/path/implicit-recovery fields through IPC', () => { for (const field of ['path', 'helper', 'command', 'restartAutomatically', 'shell'])
    assert.throws(() => validateIPCRequest('capture:start', [{ scope: 'processes', processIDs: [42], [field]: 'untrusted' }, 1]), /Invalid IPC/); assert.doesNotThrow(() => validateIPCRequest('capture:start', [{ scope: 'system', processIDs: [], transcribe: false, microphone: false }, 1])); });
test('unregistered/inherited channel names are never dispatchable', () => { for (const name of ['__proto__', 'constructor', 'fs:read', 'shell:exec']) {
    assert.throws(() => trustedIPCHandler(name as IPCChannel, () => undefined, url, () => { }), /Unregistered/);
    assert.throws(() => validateIPCRequest(name as IPCChannel, []), /Invalid IPC/);
} });
test('the guard retains handler results/errors; domain authorization and stale-state checks remain authoritative', async () => { const c = context(); const h = trustedIPCHandler('practice:action', () => c.window, url, async () => { throw Error('Stale candidate revision'); }); await assert.rejects(h(c.event, { type: 'submit' }) as Promise<unknown>, /Stale candidate revision/); });

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";

export async function waitFor(fn, milliseconds, message) {
	const end = Date.now() + milliseconds;
	let last;
	while (Date.now() < end) {
		try {
			const result = await fn();
			if (result) return result;
		} catch (error) {
			last = error;
		}
		await delay(100);
	}
	throw new Error(`${message}${last ? `: ${last.message}` : ""}`);
}
export async function openDesktop(bundle, runtimeDirectory, extraArgs = []) {
	const port = await new Promise((resolve) => {
		const server = createServer();
		server.listen(0, "127.0.0.1", () => {
			const port = server.address().port;
			server.close(() => resolve(port));
		});
	});
	const app = spawn(
		path.join(bundle, "Contents/MacOS/Interview Question Assistant"),
		[`--remote-debugging-port=${port}`, ...extraArgs],
		{
			env: { ...process.env, IQA_RUNTIME_DIR: runtimeDirectory },
			stdio: ["ignore", "pipe", "pipe"],
		},
	);
	app.stdout.resume();
	app.stderr.resume();
	let socket;
	let next = 0;
	const requests = new Map();
	try {
		const target = await waitFor(
			async () => {
				const targets = await (
					await fetch(`http://127.0.0.1:${port}/json/list`)
				).json();
				return targets.find(
					(target) =>
						target.type === "page" &&
						target.url.startsWith("file:"),
				);
			},
			20000,
			"Packaged app did not open its test window",
		);
		socket = new WebSocket(target.webSocketDebuggerUrl);
		await new Promise((resolve, reject) => {
			socket.addEventListener("open", resolve, { once: true });
			socket.addEventListener("error", reject, { once: true });
		});
		socket.addEventListener("message", (event) => {
			const message = JSON.parse(event.data),
				request = requests.get(message.id);
			if (request) {
				requests.delete(message.id);
				message.error
					? request.reject(new Error(message.error.message))
					: request.resolve(message.result);
			}
		});
	} catch (error) {
		app.kill("SIGTERM");
		throw error;
	}
	const call = (method, params = {}, timeout = 15000) =>
		new Promise((resolve, reject) => {
			const id = ++next;
			const timer = setTimeout(() => {
				requests.delete(id);
				reject(new Error(`CDP timeout: ${method}`));
			}, timeout);
			requests.set(id, {
				resolve: (value) => {
					clearTimeout(timer);
					resolve(value);
				},
				reject: (error) => {
					clearTimeout(timer);
					reject(error);
				},
			});
			socket.send(JSON.stringify({ id, method, params }));
		});
	const evaluate = async (expression, timeout) => {
		const result = await call(
			"Runtime.evaluate",
			{ expression, awaitPromise: true, returnByValue: true },
			timeout,
		);
		if (result.exceptionDetails)
			throw new Error(
				result.exceptionDetails.exception?.description ??
					result.exceptionDetails.text,
			);
		return result.result.value;
	};
	await call("Page.bringToFront");
	await waitFor(
		() =>
			evaluate(
				'Boolean(window.capture && document.querySelector("[data-testid=start]"))',
			),
		10000,
		"UI not ready",
	);
	return {
		pid: app.pid,
		call,
		evaluate,
		async close() {
			try {
				await evaluate("window.capture.stop()");
			} catch {}
			socket.close();
			app.kill("SIGTERM");
			await Promise.race([
				new Promise((resolve) => app.once("close", resolve)),
				delay(2000),
			]);
            if (app.exitCode === null && app.signalCode === null) {
                app.kill("SIGKILL");
                await Promise.race([new Promise(resolve => app.once("close", resolve)), delay(1000)]);
            }
		},
	};
}

// Follow the visible setup flow; never reach into hidden page controls.
export async function chooseProcess({ evaluate }, source) {
    await evaluate('document.querySelector("[data-testid=change-source]").click()');
    await waitFor(() => evaluate('Boolean(document.querySelector("[data-testid=process-picker]")?.open)'), 5000, 'Process picker did not open');
    await waitFor(() => evaluate('!document.querySelector("[data-testid=refresh-sources]").disabled'), 5000, 'Process refresh did not finish');
    await evaluate('document.querySelector("[data-testid=refresh-sources]").click()');
    await waitFor(() => evaluate(`!document.querySelector('[data-testid=refresh-sources]').disabled && Boolean(document.querySelector('[data-source-id="${source.id}"] input'))`), 5000, 'Fixture process not rendered');
    await evaluate(`(()=>{for(const input of document.querySelectorAll('[data-source-id] input:checked'))input.click();document.querySelector('[data-source-id="${source.id}"] input').click();})()`);
    await waitFor(() => evaluate('!document.querySelector("[data-testid=apply-processes]").disabled'), 5000, 'Apply processes unavailable');
    await evaluate('document.querySelector("[data-testid=apply-processes]").click()');
    await waitFor(() => evaluate('!document.querySelector("[data-testid=process-picker]")'), 5000, 'Process picker did not close');
}
export async function setRecognitionMode({ evaluate }, mode) {
    await evaluate('document.querySelector("[data-testid=nav-audio]").click()');
    await evaluate(`(()=>{const select=document.querySelector('[data-testid=recognition-mode]');select.value=${JSON.stringify(mode)};select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await evaluate('document.querySelector("[data-testid=nav-session]").click()');
}

// Native zoom/resize is asynchronous. Force a render/layout opportunity before
// checking CSS viewport dimensions; this is not hardware-paint evidence.
export async function settleNativeZoom(desktop, width=380) {
    await nativeLayoutOpportunity(desktop);
    await waitFor(()=>desktop.evaluate(`innerWidth === ${width}`),4000,"Native zoom layout was not acknowledged");
}

export async function nativeLayoutOpportunity(desktop) {
    await desktop.call("Page.bringToFront");
    await desktop.call("Page.getLayoutMetrics");
    await desktop.call("Page.captureScreenshot",{format:"png"});
}

// Reveal optional UI by its existing disclosure controls, never by overriding CSS.
export async function revealTestControl(desktop, selector) {
    await desktop.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return;const parents=[];for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')parents.push(p);for(const p of parents.reverse())if(!p.open)p.querySelector(':scope > summary')?.click();})()`);
}
// Legacy contract suites still test confirmation without Start. Construct only
// the current review fields and use the same documented, guarded bridge.
// The resume-first primary UI is exercised separately by qualify:mock-interview.
export async function confirmReviewedSetup(desktop) {
    return desktop.evaluate(`(async()=>{const state=await window.guided.getState(),imported=await window.guidedImport.getState(),root=document.querySelector('[data-page=guided]');const entries=[...root.querySelectorAll('.guided-fact')].map(e=>({id:e.dataset.sourceId,included:e.querySelector('input').checked,kind:e.querySelector('select').value,text:e.querySelector('textarea').value}));const review={role:'software-engineer',level:root.querySelector('[data-testid=guided-level]').value,entries,manual:[]};if(imported.phase==='ready')return window.guidedImport.confirm(imported.requestID,review);const text=root.querySelector('[data-testid=guided-source-preview]').value;return window.guided.confirmPasted({epoch:state.epoch,profileRevision:state.setup.revision},text,review)})()`);
}

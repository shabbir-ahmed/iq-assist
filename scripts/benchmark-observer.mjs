// Injected only over the local QA debugger. No references enter app inference.
export function installObserver() {
    window.__speechBench?.dispose();
    const records = [];
    let pending = false, disposed = false;
    const signatures = new Map();
    const visible = element => {
        if (!element || document.visibilityState !== 'visible' || !document.hasFocus())
            return false;
        const r = element.getBoundingClientRect();
        if (!(r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth))
            return false;
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
            const style = getComputedStyle(parent), clip = parent.getBoundingClientRect();
            if (/(auto|scroll|hidden|clip)/.test(style.overflowY) && (r.top < clip.top || r.bottom > clip.bottom))
                return false;
            if (/(auto|scroll|hidden|clip)/.test(style.overflowX) && (r.left < clip.left || r.right > clip.right))
                return false;
        }
        return true;
    };
    const sample = (surface) => {
        if (disposed)
            return;
        const final = document.querySelector('[data-testid=transcript-final]');
        const interim = document.querySelector('[data-testid=transcript-interim]');
        const card = document.querySelector('[data-testid=question-card]');
        const text = card?.querySelector('[data-testid=question-text]');
        for (const [channel, wording, signature, shown] of [
            ['interim', ((final?.textContent ?? '') + ' ' + (interim?.textContent ?? '')).trim(), (final?.textContent ?? '') + '|' + (interim?.textContent ?? ''), visible(interim ?? final)],
            ['final', final?.textContent ?? '', final?.textContent ?? '', visible(final)],
            ['card', text?.textContent ?? '', (card?.dataset.cardId ?? '') + ':' + (card?.dataset.revision ?? '') + ':' + (text?.textContent ?? ''), visible(text)]
        ]) {
            const key = surface + '/' + channel;
            if (signatures.get(key) !== signature) {
                signatures.set(key, signature);
                records.push({ surface, channel, text: wording, signature, timeMs: performance.now(), visible: shown, documentVisible: document.visibilityState === 'visible', focused: document.hasFocus() });
            }
        }
        if (records.length > 2000) {
            disposed = true;
            observer.disconnect();
        }
    };
    const schedule = () => {
        if (!pending && !disposed) {
            pending = true;
            requestAnimationFrame(() => requestAnimationFrame(() => { pending = false; sample('render'); }));
        }
    };
    const observer = new MutationObserver(() => { sample('dom'); schedule(); });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    sample('dom');
    schedule();
    window.__speechBench = { records, dispose() { disposed = true; observer.disconnect(); } };
}

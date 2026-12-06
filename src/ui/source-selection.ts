import type { AudioSource } from '../shared';
/** Core Audio object IDs may be reused after a process exits. Keep its identity too. */
export function sameSource(a: AudioSource, b: AudioSource): boolean {
    return a.id === b.id && a.pid === b.pid && a.bundleID === b.bundleID;
}
export function availableSelection(selected: AudioSource[], sources: AudioSource[]): AudioSource[] {
    return selected.flatMap(source => {
        const current = sources.find(candidate => sameSource(source, candidate));
        return current ? [current] : [];
    });
}

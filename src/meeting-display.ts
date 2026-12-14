import type { MeetingEntry } from "./meeting-history";
export interface MeetingPassage {
    id: string;
    source: MeetingEntry["source"];
    startMs: number;
    endMs: number;
    final: boolean;
    text: string;
}
/** Readability grouping only: source, wording and unfinished state remain intact. */
export function meetingPassages(entries: MeetingEntry[]): MeetingPassage[] {
    const passages: MeetingPassage[] = [];
    for (const { source, segment } of entries) {
        const previous = passages.at(-1);
        if (previous && previous.source === source && previous.final === segment.final &&
            segment.startMs >= previous.startMs && segment.startMs - previous.endMs <= 2000 &&
            segment.endMs - previous.startMs <= 60000 && previous.text.length + segment.text.length < 1600) {
            previous.text += ` ${segment.text}`;
            previous.endMs = Math.max(previous.endMs, segment.endMs);
        } else passages.push({ id: `${source}:${segment.id}`, source, startMs: segment.startMs, endMs: segment.endMs, final: segment.final, text: segment.text });
    }
    return passages;
}
export function meetingTime(ms: number): string {
    const whole = Math.floor(ms / 1000);
    return `${Math.floor(whole / 3600)}:${String(Math.floor(whole / 60) % 60).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`;
}

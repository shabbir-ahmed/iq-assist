export interface TranscriptSegment {
	id: string;
	startMs: number;
	endMs: number;
	text: string;
	final: boolean;
}
export interface TranscriptSnapshot {
	segments: TranscriptSegment[];
	truncated: boolean;
}
const overlaps = (a: TranscriptSegment, b: TranscriptSegment) =>
	a.startMs < b.endMs && b.startMs < a.endMs;

/** Range identity replaces revisions; final text is immutable within one capture generation. */
export class TranscriptStore {
	private segments: TranscriptSegment[] = [];
	private truncated = false;
	apply(raw: Record<string, unknown>): boolean {
		if (
			typeof raw.text !== "string" ||
			raw.text.length > 16384 ||
			typeof raw.final !== "boolean" ||
			typeof raw.startMs !== "number" ||
			typeof raw.endMs !== "number" ||
			!Number.isFinite(raw.startMs) ||
			!Number.isFinite(raw.endMs) ||
			raw.startMs < 0 ||
			raw.endMs <= raw.startMs
		) {
			throw new Error("Invalid transcript event.");
		}
		const incoming: TranscriptSegment = {
			id: String(raw.startMs),
			startMs: raw.startMs,
			endMs: raw.endMs,
			text: raw.text.trim(),
			final: raw.final,
		};
		if (
			this.segments.some(
				(segment) =>
					segment.final &&
					(segment.id === incoming.id || overlaps(segment, incoming)),
			)
		)
			return false;
		this.segments = this.segments.filter(
			(segment) =>
				segment.final ||
				(segment.id !== incoming.id && !overlaps(segment, incoming)),
		);
		if (incoming.text) this.segments.push(incoming);
		this.segments.sort((a, b) => a.startMs - b.startMs);
		while (
			this.segments.length > 200 ||
			this.segments.reduce((n, s) => n + s.text.length, 0) > 64000
		) {
			this.segments.shift();
			this.truncated = true;
		}
		return true;
	}
	clear(): void {
		this.segments = [];
		this.truncated = false;
	}
	snapshot(): TranscriptSnapshot {
		return {
			segments: this.segments.map((s) => ({ ...s })),
			truncated: this.truncated,
		};
	}
}

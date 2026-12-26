import type {GuidedCommand, GuidedState} from '../guided-interview';
export const guidedAnswerLimit = 4000;
export function guidedAnswerError(text: string): string {
    if (!text.trim()) return 'Type an answer or choose Skip question.';
    if (text.length > guidedAnswerLimit) return `Your answer is ${text.length.toLocaleString()} characters. Shorten it to 4,000 before confirming. Your draft is kept.`;
    return '';
}
export function guidedAction(state: GuidedState, action: GuidedCommand['action']): GuidedCommand {
    const s = state.session, turn = s?.turns.at(-1);
    return {epoch: state.epoch, setupRevision: state.setup.revision, sessionID: s?.id, sessionRevision: s?.revision, turnID: turn?.id, answerRevision: turn?.answerRevision, action};
}
/** Every step uses the previous acknowledgement. Never fetch a fresh epoch to
 * continue an old Start intent: Stop must invalidate this whole sequence. */
export async function startReviewedInterview(confirm: () => Promise<GuidedState>, send: (command: GuidedCommand) => Promise<GuidedState>, saveSession: boolean): Promise<GuidedState> {
    const confirmed = await confirm();
    const configured = await send(guidedAction(confirmed, {type: 'retention', saveSession}));
    return send(guidedAction(configured, {type: 'start'}));
}
export function guidedErrorMessage(error: unknown): string {
    const raw = error instanceof Error ? error.message : '';
    if (/older|changed|stale|stopped/i.test(raw)) return 'The interview changed. Review the current question and try again. Your confirmed answers are kept.';
    if (/nonempty|4000/.test(raw)) return 'Type an answer of up to 4,000 characters, or choose Skip question.';
    if (/Stop|competing|Finish|recording|playback|release/i.test(raw)) return 'Finish or stop the other activity, then try again. Nothing will start automatically.';
    if (/fact|excerpt|Select|Review|profile|source|supported|20|500/i.test(raw)) return 'Check the selected CV details and their wording. Choose 1–20 nonempty details, each up to 500 characters.';
    return 'This action could not finish. Try again; your confirmed wording is kept.';
}

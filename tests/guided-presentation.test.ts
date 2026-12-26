import test from 'node:test';
import assert from 'node:assert/strict';
import {GuidedInterviewController, type GuidedProfileReview} from '../src/guided-interview';
import {proposeGuidedFacts} from '../src/guided-profile';
import {startReviewedInterview, guidedAction, guidedAnswerError, guidedErrorMessage} from '../src/ui/guided-presentation';
const source = 'Software engineer\nJavaScript\nBuilt a booking interface';
function review(): GuidedProfileReview {return {role: 'software-engineer', level: 'mid', entries: proposeGuidedFacts(source).map(s => ({id: s.id, included: true, kind: s.kind, text: s.text})), manual: []};}
for (const saving of [false, true]) test(`reviewed Start confirms exact CV facts and explicitly applies saving=${saving} before starting`, async () => {
    const controller = new GuidedInterviewController(), actions: string[] = [];
    const result = await startReviewedInterview(() => Promise.resolve(controller.confirmSource({text: source}, controller.binding(), review())), async command => {actions.push(command.action.type); return controller.act(command);}, saving);
    assert.deepEqual(actions, ['retention', 'start']);
    assert.equal(result.session?.phase, 'active'); assert.equal(result.saveSession, saving);
    assert.ok(result.session?.facts.every(f => f.confirmed && source.slice(f.source!.start, f.source!.end) === f.source!.quote));
    assert.equal(result.session?.turns.length, 1); assert.equal(result.session?.turns[0].speech, undefined);
});
test('Stop between confirmation and Start invalidates the old acknowledgement rather than silently restarting', async () => {
    const controller = new GuidedInterviewController();
    await assert.rejects(startReviewedInterview(async () => {const ack = controller.confirmSource({text: source}, controller.binding(), review()); controller.stop(); return ack;}, async command => controller.act(command), false), /changed or stopped/);
    assert.equal(controller.snapshot().session, undefined);
});
test('Stop after retention acknowledgement also prevents the pending Start', async () => {
    const controller = new GuidedInterviewController();
    await assert.rejects(startReviewedInterview(async () => controller.confirmSource({text: source}, controller.binding(), review()), async command => {const ack = controller.act(command); if (command.action.type === 'retention') controller.stop(); return ack;}, true), /changed or stopped/);
    assert.equal(controller.snapshot().session, undefined);
});
test('confirmation failure cannot dispatch saving or Start', async () => {
    let dispatched = 0;
    await assert.rejects(startReviewedInterview(async () => {throw Error('Invalid selected evidence');}, async () => {dispatched++; throw Error();}, false), /Invalid selected evidence/);
    assert.equal(dispatched, 0);
});
test('competing operations are still refused at the real Start boundary after review', async () => {
    let free = true; const controller = new GuidedInterviewController(() => {}, () => free);
    await assert.rejects(startReviewedInterview(async () => controller.confirmSource({text: source}, controller.binding(), review()), async command => {if (command.action.type === 'start') free = false; return controller.act(command);}, false), /Stop other/);
    assert.equal(controller.snapshot().session, undefined);
});
test('answer validation preserves exact text and enforces the actual 4,000-character submission bound', () => {
    assert.match(guidedAnswerError(' \n'), /Type an answer/);
    const text = '猫'.repeat(4000); assert.equal(guidedAnswerError(text), ''); assert.equal(text.length, 4000);
    assert.match(guidedAnswerError(text + 'x'), /4,000/); assert.equal((text + 'x').length, 4001);
});
test('candidate errors omit Electron IPC envelopes, channel names and arbitrary exception text', () => {
    const raw = new Error("Error invoking remote method 'guided:action': Error: Use nonempty text within 4000 characters.");
    const message = guidedErrorMessage(raw); assert.match(message, /4,000/); assert.doesNotMatch(message, /guided:action|remote method|Error:/);
    assert.doesNotMatch(guidedErrorMessage(new Error('/private/secret/synthetic-file')), /private|secret/);
    const controller = new GuidedInterviewController(); assert.equal(guidedAction(controller.snapshot(), {type: 'start'}).epoch, controller.snapshot().epoch);
});

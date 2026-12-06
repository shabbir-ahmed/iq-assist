import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availableSelection } from '../src/ui/source-selection';
const source = { id: 101, pid: 404, name: 'Meeting', bundleID: 'test.meeting', running: true };
test('reused Core Audio object IDs cannot substitute a different process identity', () => {
    assert.deepEqual(availableSelection([source], [{ ...source, pid: 405 }]), []);
    assert.deepEqual(availableSelection([source], [{ ...source, bundleID: 'other.app' }]), []);
    assert.deepEqual(availableSelection([source], []), []);
    assert.equal(availableSelection([source], [{ ...source, name: 'Meeting Helper', running: false }]).length, 1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
test('reference triage finds known slot forms but excludes complete and embedded statements',()=>{
 execFileSync('/usr/bin/python3',['-c',`import importlib.util
s=importlib.util.spec_from_file_location('audit','scripts/audit-review-data.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
for text in ['And your role is ?', 'Your role.', "you 're from ?", 'The outcome was.']:
 assert m.reference_form(text), text
for text in ['Your role is engineering.', 'Tell us about your background.', "You're from London.", 'Your role is...', 'That is your role.']:
 assert not m.reference_form(text), text
assert 'ES2003a' in m.REVIEWED_MEETINGS
assert 'ES2008a' not in m.REVIEWED_MEETINGS
`]);assert.ok(true);
});

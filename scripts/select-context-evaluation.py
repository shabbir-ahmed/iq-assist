#!/usr/bin/env python3
"""Freeze fresh AMI annotated context before inspecting detector outcomes (no audio/ASR claims)."""
import argparse, hashlib, json, random, re, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--cache', type=Path, default=Path('.cache/benchmark'))
p.add_argument('--out', type=Path, default=Path('tests/fixtures/context-human.json'))
p.add_argument('--seed', type=int, default=4910)
a = p.parse_args()
if a.out.exists():
    raise FileExistsError('Use a new output path; reviewed examples are not fresh evaluation data.')
sha = lambda b: hashlib.sha256(b).hexdigest()
archive = a.cache / 'ami_public_manual_1.6.2.zip'
annotation_hash = sha(archive.read_bytes())
assert annotation_hash == 'b56e5babb2496b8795deeeda7e71178d7fbc9963f94276cf2a3f4b56ebbc9f9d'
ns = '{http://nite.sourceforge.net/}'
meeting = 'ES2004a'
with zipfile.ZipFile(archive) as z:
    all_words, acts = [], []
    for speaker in 'ABCD':
        nodes = list(ET.fromstring(z.read(f'words/{meeting}.{speaker}.words.xml')))
        ids = [n.attrib.get(ns + 'id') for n in nodes]
        by_id = {}
        for n in nodes:
            if n.tag == 'w' and n.text and re.search(r'\w', n.text) and 'starttime' in n.attrib and 'endtime' in n.attrib:
                w = dict(id=n.attrib[ns+'id'], text=n.text, startMs=round(float(n.attrib['starttime'])*1000), endMs=round(float(n.attrib['endtime'])*1000), speaker=speaker)
                by_id[w['id']] = w
                all_words.append(w)
        for act in ET.fromstring(z.read(f'dialogueActs/{meeting}.{speaker}.dialog-act.xml')):
            children = [n.attrib.get('href', '') for n in act if n.tag == ns+'child']
            if len(children) != 1:
                continue
            bounds = re.findall(r'id\(([^)]+)\)', children[0])
            selected = [by_id[i] for i in ids[ids.index(bounds[0]):ids.index(bounds[-1])+1] if i in by_id]
            if not selected:
                continue
            pointers = [n.attrib.get('href', '') for n in act if n.tag == ns+'pointer']
            label = 'question' if any('id(ami_da_5)' in x for x in pointers) else 'statement' if any('id(ami_da_4)' in x for x in pointers) else 'other'
            acts.append(dict(id=act.attrib[ns+'id'], speaker=speaker, label=label, text=' '.join(w['text'] for w in selected), startMs=min(w['startMs'] for w in selected), endMs=max(w['endMs'] for w in selected), words=selected))
    acts.sort(key=lambda x:(x['startMs'],x['endMs'],x['id']))
    pools = dict(question=[], statement=[])
    for target in acts:
        if target['label'] not in pools or not 4 <= len(target['words']) <= 50 or not 1000 <= target['endMs']-target['startMs'] <= 12000:
            continue
        if any(w['speaker'] != target['speaker'] and max(w['startMs'],target['startMs']) < min(w['endMs'],target['endMs']) for w in all_words):
            continue
        context = [x for x in acts if x['startMs'] >= target['startMs']-20000 and x['endMs'] <= target['startMs']][-3:]
        if not context or any(x['endMs'] > y['startMs'] for x,y in zip(context,context[1:])):
            continue
        pools[target['label']].append(dict(id=target['id'], label=target['label'], context=context, target=target))
    rng = random.Random(a.seed)
    cases = []
    for label,pool in pools.items():
        rng.shuffle(pool)
        assert len(pool) >= 2, (label,len(pool))
        cases.extend(pool[:8])
    source_hashes = {name:sha(Path(name).read_bytes()) for name in ['src/questions.ts','src/prompt-context.ts']}
    manifest = dict(version=1,id='ami-es2004a-context-policy-v1',license='CC-BY-4.0',attribution='AMI Consortium / University of Edinburgh; Carletta et al., The AMI Meeting Corpus: A Pre-announcement (2005).',sourceURL='https://groups.inf.ed.ac.uk/ami/download/',annotationSHA256=annotation_hash,selection=dict(seed=a.seed,meeting=meeting,eligibility='4–50 target words, 1–12 seconds, no other-speaker target lexical overlap, last up to three full nonoverlapping acts in preceding 20 seconds; seeded selection up to eight per class; no detector filtering.',frozenSourceSHA256=source_hashes),protocol='Annotated lexical text with original punctuation and dialogue-act chunks/times. No speaker IDs/labels are given to production. No ASR, prosody, microphone, audio playback or UI latency measurement.',cases=cases)
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps(dict(eligible={k:len(v) for k,v in pools.items()}, selected={k:sum(c['label']==k for c in cases) for k in pools}, frozenSourceSHA256=source_hashes)))

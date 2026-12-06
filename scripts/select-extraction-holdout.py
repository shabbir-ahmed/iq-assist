#!/usr/bin/env python3
"""Freeze an annotation-selected AMI evaluation set before running recognition."""
import argparse, hashlib, json, random, re, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--cache',type=Path,default=Path('.cache/benchmark'));p.add_argument('--out',type=Path,default=Path('tests/fixtures/extraction-holdout.json'));p.add_argument('--algorithm',type=Path,default=Path('src/questions.ts'));p.add_argument('--exclude-manifest',type=Path);p.add_argument('--questions',type=int,default=4);p.add_argument('--statements',type=int,default=4);p.add_argument('--seed',type=int,default=2909);p.add_argument('--id',default='ami-es2003a-extraction-holdout-v1');p.add_argument('--case-prefix',default='holdout');a=p.parse_args()
excluded=json.loads(a.exclude_manifest.read_text()) if a.exclude_manifest else None
excluded_acts={c['actId'] for c in excluded['cases']} if excluded else set()
if a.out.exists(): raise FileExistsError('Selection output already exists; use a new --out path. Re-examined cases are regression data, not a fresh held-out set.')
meeting='ES2003a';ns='{http://nite.sourceforge.net/}';audio=a.cache/(meeting+'.Mix-Headset.wav')
with zipfile.ZipFile(a.cache/'ami_public_manual_1.6.2.zip') as z:
    full={agent:list(ET.fromstring(z.read(f'words/{meeting}.{agent}.words.xml'))) for agent in 'ABCD'};words={}
    for agent,nodes in full.items():
        for n in nodes:
            if n.tag=='w' and 'starttime' in n.attrib and 'endtime' in n.attrib and n.text and re.search(r'\w',n.text):
                words[n.attrib[ns+'id']]=(agent,dict(id=n.attrib[ns+'id'],text=n.text,startMs=round(float(n.attrib['starttime'])*1000,2),endMs=round(float(n.attrib['endtime'])*1000,2)))
    pools={'question':[],'statement':[]}
    for agent,nodes in full.items():
        ids=[n.attrib.get(ns+'id') for n in nodes]
        for act in ET.fromstring(z.read(f'dialogueActs/{meeting}.{agent}.dialog-act.xml')):
            if act.attrib[ns+'id'] in excluded_acts:continue
            pointers=[n.attrib.get('href','') for n in act if n.tag==ns+'pointer'];kind='question' if any('id(ami_da_5)' in h for h in pointers) else 'statement' if any('id(ami_da_4)' in h for h in pointers) else None
            children=[n.attrib.get('href','') for n in act if n.tag==ns+'child']
            if not kind or len(children)!=1:continue
            bounds=re.findall(r'id\(([^)]+)\)',children[0]);first=ids.index(bounds[0]);last=ids.index(bounds[-1]);selected=[words[n.attrib[ns+'id']][1] for n in nodes[first:last+1] if n.attrib.get(ns+'id') in words]
            if not 4<=len(selected)<=50:continue
            start=min(w['startMs'] for w in selected);end=max(w['endMs'] for w in selected)
            if not 1000<=end-start<=12000:continue
            if any(s!=agent and max(start,w['startMs'])<min(end,w['endMs']) for s,w in words.values()):continue
            pools[kind].append(dict(speaker=agent,actId=act.attrib[ns+'id'],kind=kind,sourceStartMs=start,sourceEndMs=end,words=selected,expectedText=' '.join(w['text'] for w in selected)))
    print('Eligible pools:',{k:len(v) for k,v in pools.items()})
    rng=random.Random(a.seed);chosen=[]
    for kind in ['question','statement']:
        count=min(a.questions if kind=='question' else a.statements,len(pools[kind]));assert count>=2,'Need at least two eligible acts per class'
        grouped={agent:[c for c in pools[kind] if c['speaker']==agent] for agent in 'ABCD'}
        for candidates in grouped.values():rng.shuffle(candidates)
        while sum(c['kind']==kind for c in chosen)<count:
            for agent in 'ABCD':
                if grouped[agent] and sum(c['kind']==kind for c in chosen)<count:chosen.append(grouped[agent].pop())
    base=json.loads(Path('tests/fixtures/real-speech-manifest.json').read_text());base.update(id=a.id,conditions=[dict(id='original',source='headset',speed=1)],cases=[],selection=dict(seed=a.seed,excludedManifestSHA256=hashlib.sha256(a.exclude_manifest.read_bytes()).hexdigest() if a.exclude_manifest else None,sourceMeeting=meeting,questionAnnotation='ami_da_5',controlAnnotation='ami_da_4',eligibility='4–50 lexical words; 1–12 seconds; no other-speaker lexical overlap; seeded within-speaker shuffle and round-robin; up to four per class; no detector filtering.',frozenAlgorithmSHA256=hashlib.sha256(a.algorithm.read_bytes()).hexdigest(),purpose='Independent meeting/speaker/utterance set; frozen before recognition; no tuning against outcomes.'))
    people={n.attrib[ns+'id']:n for n in ET.fromstring(z.read('corpusResources/participants.xml'))};session=next(n for n in ET.fromstring(z.read('corpusResources/meetings.xml')) if n.attrib.get('observation')==meeting);base['speakers']={}
    for speaker in session:
        agent=speaker.attrib['nxt_agent'];person=people[speaker.attrib['global_name']];language=person.find('english_language');base['speakers'][agent]=dict(id=meeting+'.'+agent,region=language.attrib.get('region','Not specified') if language is not None else 'Not specified',nativeLanguage=person.attrib.get('native_language','Not specified'))
    for i,c in enumerate(chosen):
        tokens=re.sub(r'[^\w\s]',' ',c['expectedText'].lower()).split();anchor=r'\b'+r'\s+'.join(re.escape(w) for w in tokens[-3:])+r'\b'
        c.update(id=a.case_prefix+'-'+c['speaker'].lower()+'-'+str(i+1),split='held-out',checks=[],forbidden=[],latencyAnchorPattern=anchor,boundaryReviewed=False,preRollMs=300,overlapWords=[],referenceTimingQuality='corpus-forced-alignment-not-audited');base['cases'].append(c)
    base['sources']=[dict(id='headset',url=f'https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/{meeting}/audio/{meeting}.Mix-Headset.wav',sha256=hashlib.sha256(audio.read_bytes()).hexdigest())]
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(base,indent=2)+'\n')
    for c in chosen:print(c['id'],c['kind'],c['expectedText'])

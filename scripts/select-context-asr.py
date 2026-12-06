#!/usr/bin/env python3
"""Select and freeze human exchanges without consulting ASR or the production classifier."""
from pathlib import Path
import argparse, hashlib, json, random, re, zipfile
import xml.etree.ElementTree as ET

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--out',type=Path,default=Path('tests/fixtures/context-asr.json'))
a=p.parse_args()
if a.out.exists():raise FileExistsError('Manifest is already frozen. Use a new path; reviewed cases are not unseen data.')
sha=lambda b:hashlib.sha256(b).hexdigest()
archive=Path('.cache/benchmark/ami_public_manual_1.6.2.zip');annotation_hash=sha(archive.read_bytes())
assert annotation_hash=='b56e5babb2496b8795deeeda7e71178d7fbc9963f94276cf2a3f4b56ebbc9f9d'
ns='{http://nite.sourceforge.net/}'
with zipfile.ZipFile(archive) as z:
 def parse(meeting):
  words=[];acts=[]
  for speaker in 'ABCD':
   nodes=list(ET.fromstring(z.read(f'words/{meeting}.{speaker}.words.xml')));ids=[n.attrib.get(ns+'id') for n in nodes];lookup={}
   for n in nodes:
    if n.tag=='w' and n.text and 'starttime' in n.attrib and 'endtime' in n.attrib:
     w=dict(id=n.attrib[ns+'id'],text=n.text,startMs=round(float(n.attrib['starttime'])*1000,2),endMs=round(float(n.attrib['endtime'])*1000,2),speaker=speaker)
     lookup[w['id']]=w;words.append(w)
   for act in ET.fromstring(z.read(f'dialogueActs/{meeting}.{speaker}.dialog-act.xml')):
    child=[n.attrib['href'] for n in act if n.tag==ns+'child']
    if len(child)!=1:continue
    bounds=re.findall(r'id\(([^)]+)\)',child[0]);selected=[lookup[i] for i in ids[ids.index(bounds[0]):ids.index(bounds[-1])+1] if i in lookup]
    lexical=[w for w in selected if re.search(r'\w',w['text'])]
    if not lexical:continue
    labels=[n.attrib.get('href','') for n in act if n.tag==ns+'pointer']
    kind='question' if any('id(ami_da_5)' in x for x in labels) else 'statement' if any('id(ami_da_4)' in x for x in labels) else 'other'
    acts.append(dict(id=act.attrib[ns+'id'],kind=kind,speaker=speaker,text=' '.join(w['text'] for w in selected),startMs=min(w['startMs'] for w in lexical),endMs=max(w['endMs'] for w in lexical),words=selected))
  return sorted(words,key=lambda w:(w['startMs'],w['endMs'],w['id'])),sorted(acts,key=lambda c:(c['startMs'],c['endMs'],c['id']))
 data={m:parse(m) for m in ['ES2006a','ES2003a','ES2004a']}
 def window(meeting,target,split,shape,policy):
  words,acts=data[meeting]
  prior=[c for c in acts if c['startMs']>=target['startMs']-20000 and c['endMs']<=target['startMs']]
  start=max(0,(prior[0]['startMs'] if prior else target['startMs'])-300)
  following=[c for c in acts if c['startMs']>=target['endMs'] and c['endMs']<=target['endMs']+6000]
  end=(following[-1]['endMs'] if following else target['endMs'])+300
  included=[w for w in words if w['startMs']>=start and w['endMs']<=end]
  return dict(id=split+'-'+target['id'].replace('.','-'),meeting=meeting,split=split,kind=target['kind'],shape=shape,expectedPolicy=policy,target=target,windowStartMs=start,windowEndMs=end,preRollMs=500,referenceWords=included,contextActs=[{k:c[k] for k in ['id','speaker','kind','text','startMs','endMs']} for c in acts if c['startMs']>=start and c['endMs']<=end],boundaryReviewed=False,boundaryProvenance='Pinned manual orthography / forced-aligned word times; annotation consistency checked, audible word ends not independently audited.')
 requested=[('ES2006a.C.dialog-act.s9553330.67','direct','automatic-direct'),('ES2006a.C.dialog-act.s9553330.19','elliptical','manual-only-unsupported-form'),('ES2006a.C.dialog-act.s9553330.71','elliptical','manual-only-unsupported-form'),('ES2006a.B.dialog-act.s9553330.77','declarative','manual-only-ambiguous-proposal')]
 cases=[window('ES2006a',next(c for c in data['ES2006a'][1] if c['id']==id),'fresh',shape,policy) for id,shape,policy in requested]
 rng=random.Random(7106)
 pool=[c for c in data['ES2006a'][1] if c['kind']=='statement' and 5<=len(re.findall(r'\w+',c['text']))<=25 and 1000<=c['endMs']-c['startMs']<=7000]
 rng.shuffle(pool)
 for recent in [True,True,False,False]:
  for target in pool:
   preceded=any(c['kind']=='question' and 0<=target['startMs']-c['endMs']<=15000 for c in data['ES2006a'][1])
   if preceded!=recent:continue
   candidate=window('ES2006a',target,'fresh','statement-after-question' if recent else 'ordinary-statement','no-target-card')
   if any(max(candidate['windowStartMs'],c['windowStartMs'])<min(candidate['windowEndMs'],c['windowEndMs']) for c in cases):continue
   cases.append(candidate);pool.remove(target);break
  else:raise ValueError('Not enough nonoverlapping control windows; do not silently shrink the denominator.')
 known=json.loads(Path('tests/fixtures/extraction-holdout.json').read_text())
 old=next(c for c in known['cases'] if c['kind']=='question' and 'your role is' in c['expectedText'].lower())
 target=next(c for c in data['ES2003a'][1] if c['id']==old['actId'])
 cases.append(window('ES2003a',target,'regression','elliptical','conditional-context-with-final-question-mark-and-anchor'))
 target=next(c for c in data['ES2004a'][1] if c['id']=='ES2004a.B.dialog-act.s9553330.23')
 cases.append(window('ES2004a',target,'regression','unpunctuated-contamination-control','no-target-card'))
 for c in cases:
  tokens=re.findall(r'[\w]+',c['target']['text'].lower())
  c['latencyAnchorPattern']=r'\b'+r'\s+'.join(re.escape(w) for w in tokens[-3:])+r'\b'
 sources=[]
 for meeting in data:
  file=Path('.cache/benchmark')/(meeting+'.Mix-Headset.wav')
  sources.append(dict(id=meeting,url=f'https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/{meeting}/audio/{file.name}',sha256=sha(file.read_bytes()),bytes=file.stat().st_size))
 participants={x.attrib[ns+'id']:x for x in ET.fromstring(z.read('corpusResources/participants.xml'))}
 sessions=list(ET.fromstring(z.read('corpusResources/meetings.xml')));speakers={}
 for meeting in data:
  session=next(x for x in sessions if x.attrib.get('observation')==meeting)
  for person in session:
   item=participants[person.attrib['global_name']];lang=item.find('english_language')
   speakers[meeting+'.'+person.attrib['nxt_agent']]=dict(participantId=person.attrib['global_name'],nativeLanguage=item.attrib.get('native_language','Not specified'),region=lang.attrib.get('region','Not specified') if lang is not None else 'Not specified')
 frozen={f:sha(Path(f).read_bytes()) for f in ['src/questions.ts','src/prompt-context.ts','src/controller.ts','src/recognition.ts','native/CaptureHelper.swift','native/Meter.c']}
 app_version=json.loads(Path('package.json').read_text())['version']
 bundle=Path(f'dist/v{app_version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app')
 artifacts={f:sha((bundle/f).read_bytes()) for f in ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper']}
 manifest=dict(version=1,id='ami-context-asr-v1',license='CC-BY-4.0',attribution='AMI Consortium / University of Edinburgh; Carletta et al., The AMI Meeting Corpus: A Pre-announcement (2005).',sourceURL='https://groups.inf.ed.ac.uk/ami/download/',consentURL='https://groups.inf.ed.ac.uk/ami/corpus/ethicsandconsent.shtml',annotationURL='https://groups.inf.ed.ac.uk/ami/AMICorpusAnnotations/ami_public_manual_1.6.2.zip',annotationSHA256=annotation_hash,sources=sources,speakers=speakers,selection=dict(seed=7106,questionSelection='Purpose-selected from source question acts by reference form before ASR; four ES2006a strata; no production detector filtering.',controlSelection='Seeded statements, two after recent source questions and two general; fresh windows nonoverlapping.',frozenSourceSHA256=frozen,frozenArtifactsSHA256=artifacts),cases=cases)
 a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(manifest,indent=2)+'\n')
 print(json.dumps([dict(id=c['id'],kind=c['kind'],shape=c['shape'],text=c['target']['text'],seconds=round((c['windowEndMs']-c['windowStartMs'])/1000,2)) for c in cases],indent=2))

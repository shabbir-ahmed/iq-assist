#!/usr/bin/env python3
"""Collect a fixed CORAAL boundary pilot. References never enter production inference."""
import argparse, hashlib, json, re, subprocess, tarfile, urllib.request, wave
from datetime import datetime, timezone
from pathlib import Path

BASE = 'https://lingtools.uoregon.edu/coraal/'
ARCHIVES = {
 'DCB': ('dcb/2018.10.06/DCB_textfiles_2018.10.06.tar.gz', '77331dd56ed5ab1b3d9ae5a4833cdf5fd8174e8c1752439d817124e787fe22d5'),
 'ROC': ('roc/2020.05/ROC_textfiles_2020.05.tar.gz', '3b05701bc1f65c41047b3050c58ced0a54dae834ae1ec1b15739921b44d66961'),
}
# Selected by publisher transcript/context before any tested ASR. Each pair shares
# lexical content, not identical wording, timing or speaker/context conditions.
CASES = [
 dict(id='location-prompt', pairId='location', meeting='DCB_se2_ag2_f_01_1', targetUnits=[3], boundaryUnit=6, windowStartMs=0, kind='question', shape='declarative-confirmation', latencyAnchorPattern='from dc', audioSHA256='98b1a2c7137e0289c86a36345c9814fc1f446525d7994274b1a3535edbe8034e', policyLimit='Complete location predicate, no preceding direct anchor; outside narrow review templates.'),
 dict(id='location-statement', pairId='location', meeting='DCB_se2_ag3_f_01_1', targetUnits=[419], boundaryUnit=423, windowStartMs=590398.1, kind='statement', shape='unfinished-conditional', latencyAnchorPattern='from dc', audioSHA256='87d888cf5cc9198d83a2c62f8a0d0ef8af47aa5850cbc534dc0712bdeb8c6c00', policyLimit='Conditional prefix with natural completion; different speaker and anchor conditions from paired prompt.'),
 dict(id='experience-prompt', pairId='experience', meeting='ROC_se0_ag2_m_01_4', targetUnits=[272], boundaryUnit=283, windowStartMs=318751.5, kind='question', shape='question-elaboration', latencyAnchorPattern='rochester in general', audioSHA256='ac7286ce86415d44222f47c1c499e4005142be1a9fed04dcf85f9557fd1abd0b', policyLimit='Elaborates an immediately preceding direct question; longer than narrow nominal review slot. A combined card may fail strict whole-card matching.'),
 dict(id='experience-statement', pairId='experience', meeting='ROC_se0_ag1_f_01_1', targetUnits=[1473], boundaryUnit=1475, windowStartMs=2119496.4, kind='statement', shape='unfinished-assertion', latencyAnchorPattern='experience with', audioSHA256='07209123ea5c57cc720b6d6d18e84e0962d9dab74c9d7b933f8c285eb6e67ac0', policyLimit='Embedded experience phrase in a reply to a recent direct question; preserves following completion.'),
]
PRODUCTION = ['src/questions.ts','src/prompt-context.ts','src/controller.ts','src/recognition.ts','native/CaptureHelper.swift','native/Meter.c']
ARTIFACTS = ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper']
ATTRIBUTION = 'Kendall, Tyler and Charlie Farrington. 2023. The Corpus of Regional African American Language. Version 2023.06. Eugene, OR: The Online Resources for African American Language Project. https://doi.org/10.7264/1ad5-6t35. DCB v2018.10.06; ROC v2020.05.'

def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def fetch(url, expected, cache, offline):
 p=cache/url.rsplit('/',1)[-1]
 if not p.exists():
  if offline: raise FileNotFoundError(p)
  p.write_bytes(urllib.request.urlopen(url,timeout=90).read())
 if digest(p)!=expected: raise ValueError('Source hash mismatch: '+p.name)
 return p
def spoken(text):
 if re.fullmatch(r'\(pause [\d.]+\)',text): return ''
 text=re.sub(r'<[^>]+>|\([^)]*\)', '', text)
 return re.sub(r'\s+', ' ',text.replace('[','').replace(']','')).strip()
def units(archive, name):
 with tarfile.open(archive) as t:
  lines=t.extractfile('./'+name+'.txt').read().decode('utf-8-sig').splitlines()[1:]
 return [dict(id=int(a[0]),speaker=a[1],startMs=float(a[2])*1000,rawText=a[3],text=spoken(a[3]),endMs=float(a[4])*1000) for a in (line.split('\t') for line in lines) if len(a)==5]
def reference_words(name, selected):
 # These are utterance boundaries repeated per token, NOT word alignment.
 return [dict(id=f'{name}:{u["id"]}:{i}',text=text,speaker=u['speaker'],startMs=u['startMs'],endMs=u['endMs']) for u in selected for i,text in enumerate(u['text'].split())]
def prepare_pcm(source, case, dest):
 with wave.open(str(source)) as src:
  rate=src.getframerate()
  if src.getnchannels()!=1 or src.getsampwidth()!=2 or src.getcomptype()!='NONE': raise ValueError('Expected decoded mono 16-bit PCM')
  first=round(case['windowStartMs']*rate/1000);last=round(case['windowEndMs']*rate/1000)
  if not 0<=first<last<=src.getnframes(): raise ValueError('Invalid source crop')
  src.setpos(first);pcm=src.readframes(last-first)
 pre=round(case['preRollMs']*rate/1000);tail=8*rate
 with wave.open(str(dest),'wb') as out:
  out.setparams((1,2,rate,0,'NONE','not compressed'));out.writeframes(b'\0'*(pre*2)+pcm+b'\0'*(tail*2))
 return dict(caseId=case['id'],path=dest.name,sha256=digest(dest),sampleRate=rate,sourceFrames=last-first,sourcePCM_SHA256=hashlib.sha256(pcm).hexdigest(),sourceFirstFrame=first,sourceLastFrame=last,preRollFrames=pre,tailFrames=tail,targetStartMs=case['preRollMs']+case['target']['startMs']-case['windowStartMs'],targetEndMs=case['preRollMs']+case['target']['endMs']-case['windowStartMs'],windowEndMs=case['preRollMs']+case['windowEndMs']-case['windowStartMs'])
def collect(root, cache, out, offline=False):
 if out.exists(): raise FileExistsError('Choose a new output directory; preserve earlier freezes.')
 cache.mkdir(parents=True,exist_ok=True);out.mkdir(parents=True)
 archives={k:fetch(BASE+url,sha,cache,offline) for k,(url,sha) in ARCHIVES.items()}
 version=json.loads((root/'package.json').read_text())['version'];bundle=root/f'dist/v{version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app'
 manifest=dict(version=1,id='coraal-review-boundary-v1',license='CC-BY-NC-SA-4.0',attribution=ATTRIBUTION,sourceURL=BASE,referenceTiming='Publisher utterance times; per-token boundaries not aligned or independently audited. MP3 decode timing not independently audited.',sourceDescription='Continuous publisher CORAAL MP3 interview excerpts, decoded with macOS afconvert; natural pauses and completions retained; no reference injection.',studyScope='Fresh lexical boundary pilot, not the intended identical-word, policy-eligible recovery study.',selection=dict(frozenAt=datetime.now(timezone.utc).isoformat(),questionSelection='Two purpose-selected publisher-labeled question forms, selected by transcript/context before ASR; outside narrow review templates.',controlSelection='Two natural unfinished statements paired by location/experience lexical content. Different speakers and context; no identical-word or context match claim.',frozenSourceSHA256={p:digest(root/p) for p in PRODUCTION},frozenArtifactsSHA256={p:digest(bundle/p) for p in ARTIFACTS}),sources=[],cases=[])
 clips=[]
 for config in CASES:
  c=dict(config);name=c['meeting'];audio=fetch(BASE+'explorer/files/MP3s/'+name+'.mp3',c.pop('audioSHA256'),cache,offline);wav=cache/(name+'.wav')
  if not wav.exists(): subprocess.run(['/usr/bin/afconvert','-f','WAVE','-d','LEI16',str(audio),str(wav)],check=True,capture_output=True)
  all_units=units(archives[name[:3]],name);lookup={u['id']:u for u in all_units};target=[lookup[i] for i in c['targetUnits']];boundary=lookup[c['boundaryUnit']]
  c.update(split='fresh',preRollMs=500,replyOrCompletionEndMs=boundary['endMs'],interactionSourceMs=boundary['endMs']+2000,windowEndMs=boundary['endMs']+5000,expectedPolicy='boundary-case-no-review-expansion',evidenceRole='fresh-boundary-pilot-not-policy-eligible-recovery')
  selected=[u for u in all_units if u['text'] and u['startMs']>=c['windowStartMs'] and u['endMs']<=c['windowEndMs']]
  c['referenceUnits']=selected;c['referenceWords']=reference_words(name,selected)
  c['target']=dict(text=' '.join(u['text'] for u in target),kind=c['kind'],startMs=target[0]['startMs'],endMs=target[-1]['endMs'],words=reference_words(name,target))
  if not {w['id'] for w in c['target']['words']} <= {w['id'] for w in c['referenceWords']}: raise ValueError('Target missing from continuous reference')
  if c['windowEndMs']-c['windowStartMs']>60000: raise ValueError('Window too long')
  manifest['cases'].append(c);manifest['sources'].append(dict(id=name,url=BASE+'explorer/files/MP3s/'+audio.name,sha256=digest(audio),decodedSHA256=digest(wav),annotationSHA256=digest(archives[name[:3]])))
  clips.append(prepare_pcm(wav,c,out/(c['id']+'.wav')))
 file=out/'manifest.json';file.write_text(json.dumps(manifest,indent=2)+'\n')
 (out/'prepared.json').write_text(json.dumps(dict(version=1,manifestSHA256=digest(file),clips=clips),indent=2)+'\n')
 (out/'ATTRIBUTION.txt').write_text(ATTRIBUTION+'\n'+BASE+'\nCC BY-NC-SA 4.0. Local noncommercial research only; not MIT application fixtures. Changes: MP3 decode, continuous crop, outer padding only.\n')
 print(json.dumps(dict(manifest=str(file),manifestSHA256=digest(file),cases=len(clips),scope=manifest['studyScope'])))

if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--cache',type=Path,default=Path('.cache/review-datasets'));p.add_argument('--out',type=Path,required=True);p.add_argument('--offline',action='store_true');a=p.parse_args();collect(Path.cwd(),a.cache,a.out,a.offline)

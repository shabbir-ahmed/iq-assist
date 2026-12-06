#!/usr/bin/env python3
"""Prepare continuous attributed PCM windows; never synthesize gaps inside a conversation."""
import argparse, hashlib, importlib.util, json, wave, zipfile
from pathlib import Path
import xml.etree.ElementTree as ET
spec=importlib.util.spec_from_file_location('prep',Path(__file__).with_name('prepare-speech-benchmark.py'));prep=importlib.util.module_from_spec(spec);spec.loader.exec_module(prep)

def prepare(manifest_path,cache,out,offline=False):
 m=json.loads(manifest_path.read_text());out.mkdir(parents=True,exist_ok=True);cache.mkdir(parents=True,exist_ok=True)
 if (out/'prepared.json').exists():raise FileExistsError('Use a new preparation output directory.')
 annotation=prep.fetch(m['annotationURL'],m['annotationSHA256'],cache,offline)
 sources={s['id']:prep.fetch(s['url'],s['sha256'],cache,offline) for s in m['sources']}
 with zipfile.ZipFile(annotation) as z:
  lookup={}
  for meeting in sources:
   for speaker in 'ABCD':
    for n in ET.fromstring(z.read(f'words/{meeting}.{speaker}.words.xml')):
     if n.tag=='w' and n.text and 'starttime' in n.attrib:
      lookup[n.attrib['{http://nite.sourceforge.net/}id']]=(n.text,float(n.attrib['starttime'])*1000,float(n.attrib['endtime'])*1000)
  for c in m['cases']:
   if not 0<=c['windowStartMs']<c['target']['startMs']<c['target']['endMs']<=c['windowEndMs'] or c['windowEndMs']-c['windowStartMs']>60000:raise ValueError('Invalid context/target boundaries')
   assert set(w['id'] for w in c['target']['words'])<=set(w['id'] for w in c['referenceWords'])
   for w in c['referenceWords']:
    original=lookup[w['id']]
    if original[0]!=w['text'] or abs(original[1]-w['startMs'])>.02 or abs(original[2]-w['endMs'])>.02:raise ValueError('Reference differs from pinned annotation')
  (out/'SOURCE-LICENCE.txt').write_bytes(z.read('LICENCE.txt'))
 clips=[]
 for c in m['cases']:
  if not all(x.isalnum() or x in '-_' for x in c['id']):raise ValueError('Unsafe case ID')
  with wave.open(str(sources[c['meeting']])) as src:
   rate=src.getframerate();assert src.getnchannels()==1 and src.getsampwidth()==2 and src.getcomptype()=='NONE'
   first=round(c['windowStartMs']*rate/1000);last=round(c['windowEndMs']*rate/1000)
   assert 0<=first<last<=src.getnframes();src.setpos(first);pcm=src.readframes(last-first)
  pre=round(c['preRollMs']*rate/1000);tail=8*rate;file=out/(c['id']+'.wav')
  with wave.open(str(file),'wb') as dst:
   dst.setnchannels(1);dst.setsampwidth(2);dst.setframerate(rate);dst.writeframes(b'\0'*(pre*2)+pcm+b'\0'*(tail*2))
  clips.append(dict(caseId=c['id'],path=file.name,sha256=prep.digest(file),sampleRate=rate,sourceFrames=last-first,sourcePCM_SHA256=hashlib.sha256(pcm).hexdigest(),sourceFirstFrame=first,sourceLastFrame=last,preRollFrames=pre,tailFrames=tail,targetStartMs=c['preRollMs']+c['target']['startMs']-c['windowStartMs'],targetEndMs=c['preRollMs']+c['target']['endMs']-c['windowStartMs'],windowEndMs=c['preRollMs']+c['windowEndMs']-c['windowStartMs']))
 (out/'ATTRIBUTION.txt').write_text(m['attribution']+'\n'+m['sourceURL']+'\nCC BY 4.0; changes: continuous crops and leading/trailing zero padding only.\n')
 result=dict(version=1,manifestSHA256=prep.digest(manifest_path),clips=clips)
 (out/'prepared.json').write_text(json.dumps(result,indent=2)+'\n');print(out/'prepared.json');return result
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--manifest',type=Path,default=Path('tests/fixtures/context-asr.json'));p.add_argument('--cache',type=Path,default=Path('.cache/benchmark'));p.add_argument('--out',type=Path,default=Path('qualification/local/context-asr/prepared'));p.add_argument('--offline',action='store_true');a=p.parse_args();prepare(a.manifest,a.cache,a.out,a.offline)

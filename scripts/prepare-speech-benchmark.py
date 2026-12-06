#!/usr/bin/env python3
"""Prepare attributed AMI excerpts; standard library only, no speech synthesis."""
import argparse, array, hashlib, json, math, random, sys, urllib.request, wave, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def fetch(url, sha, cache, offline):
    if not url.startswith('https://'): raise ValueError('HTTPS sources required')
    p = cache / url.rsplit('/', 1)[-1]
    if not p.exists():
        if offline: raise ValueError('Missing offline source: '+str(p))
        temporary = p.with_suffix(p.suffix+'.partial')
        try:
            with urllib.request.urlopen(url, timeout=60) as response, temporary.open('wb') as out:
                total=0
                while True:
                    block=response.read(1024*1024)
                    if not block: break
                    total+=len(block)
                    if total>64*1024*1024: raise ValueError('Source exceeds 64 MiB download limit')
                    out.write(block)
            if digest(temporary)!=sha: raise ValueError('Source SHA256 mismatch: '+url)
            temporary.replace(p)
        finally:
            temporary.unlink(missing_ok=True)
    if digest(p)!=sha: raise ValueError('Cached source SHA256 mismatch: '+str(p))
    return p

def transform(samples, speed=1, snr=None, seed=0):
    if not .75<=speed<=1.5: raise ValueError('Speed outside supported range')
    if speed != 1:
        samples=[samples[min(int(i*speed),len(samples)-1)]*(1-(i*speed)%1)+samples[min(int(i*speed)+1,len(samples)-1)]*((i*speed)%1) for i in range(round(len(samples)/speed))]
    signal_rms=math.sqrt(sum(x*x for x in samples)/max(1,len(samples)))
    noise_rms=0
    if snr is not None:
        if not 0<=snr<=60 or not signal_rms: raise ValueError('Invalid noise condition or silent reference')
        rng=random.Random(seed); noise=[rng.uniform(-1,1) for _ in samples]
        raw_rms=math.sqrt(sum(x*x for x in noise)/len(noise));noise_rms=signal_rms/10**(snr/20)
        samples=[s+n*noise_rms/raw_rms for s,n in zip(samples,noise)]
    peak=max(map(abs,samples),default=0);gain=min(1,32760/peak) if peak else 1
    values=[round(s*gain) for s in samples]
    return values,dict(signalRms=signal_rms,noiseRms=noise_rms,commonGain=gain,clippedSamples=sum(abs(s)>32767 for s in values),achievedSnrDb=20*math.log10(signal_rms/noise_rms) if noise_rms else None)

def prepare(manifest_path,cache,out,offline=False):
    m=json.loads(manifest_path.read_text())
    # Full schema validation is also performed by the JS runner before capture.
    if m['version']!=1 or not all(m.get(k) for k in ['license','attribution','consentURL','timingProvenance']): raise ValueError('Missing provenance')
    cache.mkdir(parents=True,exist_ok=True);out.mkdir(parents=True,exist_ok=True)
    annotation=fetch(m['annotationURL'],m['annotationSHA256'],cache,offline)
    sources={s['id']:fetch(s['url'],s['sha256'],cache,offline) for s in m['sources']}
    with zipfile.ZipFile(annotation) as z:
        license_text=z.read('LICENCE.txt').decode()
        words={}
        for speaker in m['speakers']:
            tree=ET.fromstring(z.read('words/'+m['speakers'][speaker]['id']+'.words.xml'))
            for w in tree:
                if w.tag=='w' and 'starttime' in w.attrib:
                    words[w.attrib['{http://nite.sourceforge.net/}id']]=dict(speaker=speaker,text=w.text,startMs=float(w.attrib['starttime'])*1000,endMs=float(w.attrib['endtime'])*1000)
        for c in m['cases']:
            overlap=[word_id for word_id,w in words.items() if w['speaker']!=c['speaker'] and max(w['startMs'],c['sourceStartMs'])<min(w['endMs'],c['sourceEndMs'])]
            if sorted(overlap)!=sorted(c.get('overlapWords',[])): raise ValueError('Other-speaker overlap differs from manifest: '+c['id'])
            for w in c['words']:
                original=words[w['id']]
                if original['text']!=w['text'] or any(abs(original[t]-w[t])>.02 for t in ['startMs','endMs']): raise ValueError('Reference differs from pinned AMI annotation: '+w['id'])
            if c['expectedText']!=' '.join(w['text'] for w in c['words']): raise ValueError('Expected text must preserve annotated words')
    (out/'SOURCE-LICENCE.txt').write_text(license_text)
    (out/'ATTRIBUTION.txt').write_text(m['attribution']+'\n'+m['sourceURL']+'\nLicense: '+m['license']+'\nChanges: excerpts, silence padding, optional deterministic noise / rate resampling.\n')
    rows=[]
    for condition in m['conditions']:
        with wave.open(str(sources[condition['source']])) as audio:
            rate=audio.getframerate()
            if audio.getsampwidth()!=2 or audio.getnchannels()!=1 or audio.getcomptype()!='NONE': raise ValueError('Expected PCM16 mono source')
            for c in m['cases']:
                if not all(ch.isalnum() or ch in '-_' for ch in c['id']+condition['id']): raise ValueError('Unsafe case ID')
                first=round(c['sourceStartMs']*rate/1000);last=round(c['sourceEndMs']*rate/1000)
                if first<0 or last<=first or last>audio.getnframes() or last-first>60*rate: raise ValueError('Invalid or out-of-source crop boundaries')
                audio.setpos(first);samples=array.array('h',audio.readframes(last-first))
                if sys.byteorder!='little': samples.byteswap()
                speed=condition['speed'];values,stats=transform(samples,speed,condition.get('noiseSnrDb'),condition.get('seed',0))
                pre=round(c['preRollMs']*rate/1000);tail=8*rate
                pcm=array.array('h',[0]*pre+values+[0]*tail)
                if sys.byteorder!='little': pcm.byteswap()
                name=c['id']+'-'+condition['id']+'.wav';p=out/name
                with wave.open(str(p),'wb') as target:
                    target.setnchannels(1);target.setsampwidth(2);target.setframerate(rate);target.writeframes(pcm.tobytes())
                rows.append(dict(caseId=c['id'],condition=condition['id'],path=name,sha256=digest(p),sampleRate=rate,frames=len(pcm),durationMs=len(pcm)/rate*1000,referenceEndMs=c['preRollMs']+(c['sourceEndMs']-c['sourceStartMs'])/speed,referenceWords=[dict(w,startMs=c['preRollMs']+(w['startMs']-c['sourceStartMs'])/speed,endMs=c['preRollMs']+(w['endMs']-c['sourceStartMs'])/speed) for w in c['words']],transformation=stats))
    result=dict(version=1,manifestId=m['id'],manifestSHA256=digest(manifest_path),clips=rows)
    (out/'prepared.json').write_text(json.dumps(result,indent=2)+'\n')
    print(str(out/'prepared.json'))
    return result
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--manifest',type=Path,default=Path('tests/fixtures/real-speech-manifest.json'))
    p.add_argument('--cache',type=Path,default=Path('.cache/benchmark'))
    p.add_argument('--out',type=Path,default=Path('qualification/local/real-speech-v1'))
    p.add_argument('--offline',action='store_true');a=p.parse_args();prepare(a.manifest,a.cache,a.out,a.offline)

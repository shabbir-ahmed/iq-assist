#!/usr/bin/env python3
"""Reference-side corpus coverage screen, not an ASR or recovery-accuracy evaluation."""
from pathlib import Path
import argparse,hashlib,json,re,zipfile
import xml.etree.ElementTree as ET

REVIEWED_MEETINGS={'ES2002a','ES2003a','ES2004a','ES2006a'}
SLOT=r'(?:your (?:role|responsibilities|contribution|approach|reasoning|experience|background)|the (?:outcome|result|trade[- ]?offs?|alternatives))'
MENTION=re.compile(r'\b(?:'+SLOT+r'|you(?:[\s\x27’]*re| are| were) from)\b',re.I)
LEAD=re.compile(r'^(?:i mean|so|well|okay|ok|right|now|please|um|uh|erm|er|hmm|mm|and|but|also)[,.:]?\s+',re.I)
def reference_form(text):
 text=re.sub(r"\s*['’]\s*","'",text).strip()
 for _ in range(6):
  new=LEAD.sub('',text)
  if new==text:break
  text=new
 if '...' in text or '…' in text:return False
 text=re.sub(r'[.!?]\s*$','',text).strip()
 return bool(re.fullmatch(SLOT+r'(?: (?:is|was|are|were))?',text,re.I) or re.fullmatch(r"you(?:'re| are| were) from",text,re.I))
def clauses(text):return [x.strip() for x in re.split(r'(?<=[.!?])\s+',text) if x.strip()]
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def ami_screen(path):
 ns='{http://nite.sourceforge.net/}';counts=dict(actFiles=0,singleSpanActs=0,noncontiguousActsSkipped=0,freshLexicalCandidates=0,freshFormCandidates=0,reviewedFormControls=0)
 candidates=[];positive_controls=[];meetings=set()
 with zipfile.ZipFile(path) as z:
  for name in sorted(z.namelist()):
   if not name.startswith('dialogueActs/') or not name.endswith('.dialog-act.xml'):continue
   meeting,speaker=name.split('/')[-1].split('.')[:2];word_file=f'words/{meeting}.{speaker}.words.xml'
   try:nodes=list(ET.fromstring(z.read(word_file)))
   except KeyError:continue
   counts['actFiles']+=1;meetings.add(meeting);ids=[n.attrib.get(ns+'id') for n in nodes]
   for act in ET.fromstring(z.read(name)):
    children=[n.attrib['href'] for n in act if n.tag==ns+'child']
    if len(children)!=1:counts['noncontiguousActsSkipped']+=1;continue
    bounds=re.findall(r'id\(([^)]+)\)',children[0])
    if not bounds:continue
    text=' '.join(n.text for n in nodes[ids.index(bounds[0]):ids.index(bounds[-1])+1] if n.tag=='w' and n.text)
    counts['singleSpanActs']+=1
    label_refs=[n.attrib.get('href','') for n in act if n.tag==ns+'pointer']
    kind='question' if any('id(ami_da_5)' in x for x in label_refs) else 'statement' if any('id(ami_da_4)' in x for x in label_refs) else 'other'
    forms=[c for c in clauses(text) if reference_form(c)]
    record=dict(meeting=meeting,speaker=speaker,actId=act.attrib[ns+'id'],sourceLabel=kind,referenceFormMatch=bool(forms))
    if meeting in REVIEWED_MEETINGS:
     if forms:counts['reviewedFormControls']+=1;positive_controls.append(dict(record,matchedForms=forms))
    elif MENTION.search(re.sub(r"\s*['’]\s*","'",text)):
     counts['freshLexicalCandidates']+=1;counts['freshFormCandidates']+=int(bool(forms));candidates.append(dict(record,referenceText=text))
 counts['meetings']=len(meetings)
 return dict(counts=counts,excludedMeetings=sorted(REVIEWED_MEETINGS),candidates=candidates,knownPositiveControls=positive_controls)
def additional_screen(cache):
 results=[]
 for name in ['SBCorpus.zip','dailytalk-train-frame.txt','dailytalk-val-frame.txt']:
  p=cache/name
  if not p.exists():continue
  units=[]
  if p.suffix=='.zip':
   with zipfile.ZipFile(p) as z:
    for file in z.namelist():
     if file.lower().endswith('.trn'):
      for line in z.read(file).decode('utf8',errors='replace').splitlines():
       match=re.match(r'^\s*\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+(.*)',line)
       if match:units.append(re.sub(r'^\s*[A-Z][A-Z0-9_-]*:\s*','',match[1]).strip())
  else:
   units=[line.split('|')[3] for line in p.read_text().splitlines() if len(line.split('|'))>=4]
  # Aggregate metadata only: no alternative-corpus transcript text is redistributed.
  results.append(dict(file=name,sha256=digest(p),units=len(units),lexicalCandidateUnits=sum(bool(MENTION.search(x)) for x in units),referenceFormUnits=sum(any(reference_form(c) for c in clauses(x)) for x in units)))
 return results
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--ami',type=Path,default=Path('.cache/benchmark/ami_public_manual_1.6.2.zip'));p.add_argument('--additional-cache',type=Path,default=Path('.cache/review-datasets'));p.add_argument('--out',type=Path,default=Path('qualification/local/review-recovery/data-screen.json'));a=p.parse_args()
 if a.out.exists():raise FileExistsError('Use a new audit output path; retain earlier screens.')
 result=dict(schemaVersion=1,scope='Reference clause-form triage only; not exhaustive semantic search, ASR prediction, annotation adjudication or proof of absent eligible audio. No recordings were synthesized or re-labeled.',amiAnnotationSHA256=digest(a.ami),ami=ami_screen(a.ami),additional=additional_screen(a.additional_cache),decision='Suitable fresh matched recordings require reference/intent/context review before ASR. Zero form candidates is insufficient data, not zero recovery accuracy.')
 a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(dict(ami=result['ami']['counts'],additional=result['additional']),indent=2));print(a.out)

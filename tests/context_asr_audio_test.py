import importlib.util,json,tempfile,unittest,wave,zipfile
from pathlib import Path
spec=importlib.util.spec_from_file_location('contextprep',Path(__file__).resolve().parents[1]/'scripts/prepare-context-asr.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class ContextAudioTests(unittest.TestCase):
 def fixture(self,root):
  wav=root/'source.wav'
  pcm=b''.join(int(i%257-128).to_bytes(2,'little',signed=True) for i in range(2400))
  with wave.open(str(wav),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(pcm)
  archive=root/'annotations.zip'
  with zipfile.ZipFile(archive,'w') as z:
   z.writestr('LICENCE.txt','CC BY 4.0 test fixture')
   for speaker in 'ABCD':z.writestr(f'words/test.{speaker}.words.xml','<root xmlns:n="http://nite.sourceforge.net/"><w n:id="w" starttime="0.1" endtime="0.15">role</w></root>' if speaker=='A' else '<root/>')
  word=dict(id='w',text='role',startMs=100,endMs=150)
  m=dict(annotationURL='zip',annotationSHA256='unused',sources=[dict(id='test',url='audio',sha256='unused')],attribution='Synthetic preparation test',sourceURL='fixture',cases=[dict(id='test',meeting='test',windowStartMs=50,windowEndMs=250,preRollMs=500,target=dict(startMs=100,endMs=150,words=[word]),referenceWords=[word])])
  manifest=root/'manifest.json';manifest.write_text(json.dumps(m));module.prep.fetch=lambda url,*args:archive if url=='zip' else wav
  return manifest,pcm,m
 def test_continuous_pcm_and_natural_gaps_are_not_stitched_or_resampled(self):
  with tempfile.TemporaryDirectory() as d:
   root=Path(d);manifest,pcm,_=self.fixture(root);out=root/'out';result=module.prepare(manifest,root,out,True)
   with wave.open(str(out/'test.wav'),'rb') as w:actual=w.readframes(w.getnframes())
   self.assertEqual(actual,b'\0'*(4000*2)+pcm[400*2:2000*2]+b'\0'*(8*8000*2));self.assertEqual(result['clips'][0]['targetEndMs'],600)
   with self.assertRaises(FileExistsError):module.prepare(manifest,root,out,True)
 def test_annotation_mismatch_fails_before_preparing_audio(self):
  with tempfile.TemporaryDirectory() as d:
   root=Path(d);manifest,_,m=self.fixture(root);m['cases'][0]['referenceWords'][0]['text']='job';manifest.write_text(json.dumps(m))
   with self.assertRaises(ValueError):module.prepare(manifest,root,root/'out',True)

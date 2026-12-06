import importlib.util, tempfile, unittest, wave
from pathlib import Path

spec=importlib.util.spec_from_file_location('reviewprep',Path(__file__).resolve().parents[1]/'scripts/collect-review-boundary.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)

class ReviewBoundaryAudioTests(unittest.TestCase):
 def test_continuous_crop_keeps_every_sample_and_only_pads_outside(self):
  with tempfile.TemporaryDirectory() as directory:
   p=Path(directory);source=p/'source.wav';pcm=b''.join((i-1200).to_bytes(2,'little',signed=True) for i in range(2400))
   with wave.open(str(source),'wb') as w:
    w.setparams((1,2,8000,0,'NONE','not compressed'));w.writeframes(pcm)
   case=dict(id='test',windowStartMs=50,windowEndMs=250,preRollMs=500,target=dict(startMs=100,endMs=150))
   result=module.prepare_pcm(source,case,p/'clip.wav')
   with wave.open(str(p/'clip.wav')) as w: actual=w.readframes(w.getnframes())
   self.assertEqual(actual,b'\0'*8000+pcm[800:4000]+b'\0'*128000)
   self.assertEqual(result['sourceFrames'],1600)
   self.assertEqual(result['targetEndMs'],600)

 def test_annotation_cleanup_does_not_rewrite_spoken_words_or_invent_word_alignment(self):
  self.assertEqual(module.spoken("[If you're from DC,] <laugh>"),"If you're from DC,")
  self.assertEqual(module.spoken('(pause 0.29)'), '')
  u=dict(id=1,text='your experience with',speaker='A',startMs=100,endMs=1000)
  words=module.reference_words('file',[u])
  self.assertEqual([w['text'] for w in words],['your','experience','with'])
  self.assertTrue(all(w['startMs']==100 and w['endMs']==1000 for w in words))

 def test_collection_refuses_to_replace_a_previous_reference_freeze(self):
  with tempfile.TemporaryDirectory() as directory:
   p=Path(directory)
   with self.assertRaises(FileExistsError):module.collect(p,p,p,True)

if __name__=='__main__':unittest.main()

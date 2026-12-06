import importlib.util, math, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('prep',Path(__file__).resolve().parents[1]/'scripts/prepare-speech-benchmark.py');prep=importlib.util.module_from_spec(spec);spec.loader.exec_module(prep)
class PreparationTests(unittest.TestCase):
    def test_deterministic_noise_snr_and_no_clipping(self):
        values=[30000*math.sin(i*.1) for i in range(16000)]
        a,stats=prep.transform(values,1,15,371);b,_=prep.transform(values,1,15,371)
        self.assertEqual(a,b);self.assertAlmostEqual(stats['achievedSnrDb'],15);self.assertEqual(stats['clippedSamples'],0)
        self.assertLess(stats['commonGain'],1)
    def test_original_preserves_pcm(self):
        values=[1,-200,0,25000];actual,stats=prep.transform(values);self.assertEqual(actual,values);self.assertEqual(stats['commonGain'],1)
    def test_rate_transform_and_invalid_conditions(self):
        self.assertEqual(len(prep.transform([0,100]*100,1.25)[0]),160)
        with self.assertRaises(ValueError):prep.transform([10],0)
        with self.assertRaises(ValueError):prep.transform([0]*100,1,15)
if __name__=='__main__':unittest.main()

import { packager } from '@electron/packager';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';

const identity = process.env.IQA_SIGN_IDENTITY;
execFileSync(process.execPath, ['scripts/install-electron.mjs'], { stdio: 'inherit' });
const appPaths = await packager({
  dir: '.', out: 'dist', name: 'Interview Question Assistant',
  executableName: 'Interview Question Assistant', appBundleId: 'io.interviewquestionassistant.desktop',
  platform: 'darwin', arch: 'arm64', overwrite: true,
  download: { cacheRoot: path.resolve('.cache/electron-download') },
  appVersion: '0.3.0', buildVersion: '3', darwinDarkModeSupport: true,
  extendInfo: {
    LSMinimumSystemVersion: '14.2',
    NSAudioCaptureUsageDescription: 'Show the audio level of the meeting source you select after you press Start. Audio stays on this Mac and is not recorded.'
  },
  extraResource: [path.resolve('build/native/InterviewAudioHelper.app')],
  ignore: [/^\/\.cache($|\/)/, /^\/dist($|\/)/, /^\/docs($|\/)/, /^\/tests($|\/)/,
    /^\/native($|\/)/, /^\/scripts($|\/)/, /^\/src($|\/)/, /^\/qualification($|\/)/,
    /^\/build\/native($|\/)/, /^\/build\/Meter\.o$/, /\.map$/],
  ...(identity ? { osxSign: { identity, hardenedRuntime: true,
    optionsForFile: () => ({ entitlements: path.resolve('native/Entitlements.plist') }) } } : {})
});
if (!identity) {
  for (const directory of appPaths) {
    const app = path.join(directory, 'Interview Question Assistant.app');
    for (const attribute of ['com.apple.FinderInfo', 'com.apple.ResourceFork']) {
      spawnSync('xattr', ['-dr', attribute, app], { stdio: 'ignore' });
    }
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  }
}
for (const directory of appPaths) {
  const app = path.join(directory, 'Interview Question Assistant.app');
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  console.log(app);
}
console.log(identity ? 'Developer ID signed. Notarization is a separate required release step.' :
  'LOCAL DEVELOPMENT BUILD: ad-hoc signed, not Developer ID signed or notarized.');

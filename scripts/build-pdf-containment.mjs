import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {execFileSync,spawnSync} from 'node:child_process';
import path from 'node:path';
export async function buildPDFContainment(out, probe=false) {
 if(process.platform!=='darwin'||process.arch!=='arm64')throw Error('Prototype qualification requires an arm64 Mac.');
 const root=process.cwd(),cache=path.join(root,'.cache/pdf-containment-modules'),source=path.join(root,'prototypes/pdf-containment'),app=path.join(out,'PDFContainment.app/Contents'),service=path.join(app,'XPCServices/PDFWorker.xpc/Contents');
 await mkdir(path.join(service,'MacOS'),{recursive:true});await mkdir(path.join(app,'MacOS'),{recursive:true});await mkdir(cache,{recursive:true});
 const workerID='io.interviewquestionassistant.pdf-containment.'+(probe?'probe':'worker');
 const plist=(id,executable,type,extra='')=>`<?xml version="1.0"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>${executable}</string><key>CFBundlePackageType</key><string>${type}</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>0.1</string><key>LSBackgroundOnly</key><true/>${extra}</dict></plist>\n`;
 await writeFile(path.join(app,'Info.plist'),plist('io.interviewquestionassistant.pdf-containment.'+(probe?'probe-host':'host'),'PDFBroker','APPL'));
 await writeFile(path.join(service,'Info.plist'),plist(workerID,'PDFWorker','XPC!','<key>XPCService</key><dict><key>ServiceType</key><string>Application</string><key>RunLoopType</key><string>dispatch_main</string></dict>'));
 const ent=path.join(out,'worker-entitlements.plist');await writeFile(ent,'<?xml version="1.0"?><plist version="1.0"><dict><key>com.apple.security.app-sandbox</key><true/></dict></plist>\n');
 const sdk=execFileSync('xcrun',['--show-sdk-path'],{encoding:'utf8'}).trim(),swiftc=execFileSync('xcrun',['--find','swiftc'],{encoding:'utf8'}).trim();
 const args=['-parse-as-library','-swift-version','5','-warnings-as-errors','-O','-target','arm64-apple-macos14.2','-sdk',sdk,'-module-cache-path',cache];
 // Same narrow CLT duplicate-module workaround as the application build.
 const includes=path.resolve(path.dirname(swiftc),'../include/swift');
 try{const old=await readFile(path.join(includes,'module.modulemap'),'utf8'),current=await readFile(path.join(includes,'bridging.modulemap'),'utf8');if(/module SwiftBridging\s*\{/.test(old)&&/module SwiftBridging\s*\{/.test(current)){const empty=path.join(out,'empty.modulemap'),overlay=path.join(out,'swift-overlay.json');await writeFile(empty,'// Obsolete duplicate hidden for this compiler invocation.\n');await writeFile(overlay,JSON.stringify({version:0,roots:[{type:'file',name:path.join(includes,'module.modulemap'),'external-contents':empty}]}));args.push('-vfsoverlay',overlay);}}catch{}
 if(probe)args.push('-D','CONTAINMENT_PROBE');
 execFileSync(swiftc,[...args,path.join(source,'Protocol.swift'),path.join(source,'Service.swift'),...(probe?[path.join(source,'ProbeWorkloads.swift')]:[]),'-framework','PDFKit','-o',path.join(service,'MacOS/PDFWorker')],{stdio:'inherit'});
 execFileSync(swiftc,[...args,path.join(source,'Protocol.swift'),path.join(source,'Broker.swift'),'-o',path.join(app,'MacOS/PDFBroker')],{stdio:'inherit'});
 for(const attr of ['com.apple.FinderInfo','com.apple.ResourceFork'])spawnSync('xattr',['-dr',attr,path.dirname(app)],{stdio:'ignore'});
 execFileSync('codesign',['--force','--sign','-','--entitlements',ent,path.dirname(service)],{stdio:'inherit'});
 execFileSync('codesign',['--force','--sign','-',path.dirname(app)],{stdio:'inherit'});
 execFileSync('codesign',['--verify','--deep','--strict',path.dirname(app)],{stdio:'inherit'});
 return {broker:path.join(app,'MacOS/PDFBroker'),worker:path.join(service,'MacOS/PDFWorker'),bundle:path.dirname(app),entitlements:ent};
}
if(process.argv[1]===new URL(import.meta.url).pathname){const out=path.resolve(process.argv[2]??'qualification/local/pdf-containment/build');console.log(await buildPDFContainment(out,process.argv.includes('--probe')));}

const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
// The game provides these five 0.98a-RC8 reference sprites at runtime.
// Check content as well as the explicit file list so a renamed stock PNG fails.
const stockImages = new Set([
 '61ec148b93fb6969061b079c956df9541ff10f22dfedb1c1cc2c5d0eb6030235',
 'b79bb7c13ba4c836844fb44cdfa479868ead7e453e54c270523bba515b91775a',
 '54c67a9a6bb54297beb17bb5cce68d8c8cbeb18f6a6a11c17a914b732c871e4f',
 'e9ed43f56cb3c6ac731c46effaba6117f705096629fd2709482a4c95575b3d96',
 '982665f67483c6e254825921fa0aa850d7f8bea736055f14b8161ac629d01903',
]);
(async()=>{
 const root=path.resolve(__dirname,'..'),pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
 const release=path.resolve(process.env.SHIPWRIGHT_RELEASE_OUTPUT||path.join(root,'release-v'+pkg.version));
 await fs.mkdir(release,{recursive:false});
 const stage=path.join(release,'runtime-source');await fs.mkdir(stage);
 const projectLicense='LICENSE';
 assert.equal(pkg.license,'SEE LICENSE IN '+projectLicense,'Package license must reference the bundled project terms');
 const files=[projectLicense,'app.js','core-node.cjs','index.html','main.cjs','preload.cjs','import-service.cjs','package-service.cjs','save-service.cjs','style.css','studio.css',
  'explorer.js','explorer.css','native/layout-review.cjs','native/publication.cjs','picker-path.js','native/picker-places.cjs','picker-places.js','native/picker-details.cjs','native/compat492.cjs','native/picker-preview.cjs','picker-art.js','picker-views.js','native/picker-scan.cjs','picker-restore.js','native/picker-recovery.cjs','picker-info.js','native/picker-info.cjs','native/explorer.cjs','native/destinations.cjs','native/inventory.cjs','native/defense.cjs','native/assets.cjs','native/file-io.cjs','native/import-ipc.cjs','native/location-service.cjs','native/ship-format.cjs','native/ship-library.cjs','native/ship-source.cjs','native/workspace-service.cjs',
  'assets/class-references.json','assets/hammerhead-reference.json','assets/verdant.png','assets/verdant.ship','assets/ui/select-folder-guide.png','assets/ui/CREDITS.txt','docs/mascot-provenance.md',
  'assets/ui/state-artwork-2026-11-22/manifest.json','assets/ui/state-artwork-2026-11-22/wink-144.png','assets/ui/state-artwork-2026-11-22/salute-goodbye-smile-v4-160.png','assets/ui/state-artwork-2026-11-22/salute-goodbye-smile-v4-110.png'];
 files.push('appearance-start.js','appearance.css','density.css','file-actions.css','native/catalog431.cjs','native/fitting-check.cjs','native/system-index.cjs','native/phase-glow.cjs','native/skin-diff.cjs','native/compatibility.cjs','inspection.css','native/game-catalog.cjs','native/skin.cjs','browser.css','lab.css','assembly-export.cjs','assembly-table.json','assembly.css','references.css','precision.css','scan.css','tools.css','Hold.java.txt','Vane.java.txt','Flight.java.txt','assembly-example.json');
 const source=[];
 for(const name of files){
  const bytes=await fs.readFile(path.join(root,name)),dest=path.join(stage,name);
  const digest=hash(bytes);
  assert(!stockImages.has(digest),'A stock game sprite cannot be included in the package: '+name);
  await fs.mkdir(path.dirname(dest),{recursive:true});
  await fs.writeFile(dest,bytes);
  source.push({file:name,sha256:digest,bytes:bytes.length});
 }
 const runtimePackage={name:pkg.name,productName:pkg.productName,version:pkg.version,description:pkg.description,main:pkg.main,type:pkg.type,license:pkg.license};
 await fs.writeFile(path.join(stage,'package.json'),JSON.stringify(runtimePackage,null,2)+'\n');
 await fs.writeFile(path.join(release,'runtime-source-manifest.json'),JSON.stringify({version:pkg.version,source,package:runtimePackage},null,2));
 const {packager}=await import('@electron/packager');
 const destinations=await packager({dir:stage,name:pkg.productName,platform:'win32',arch:'x64',electronVersion:pkg.devDependencies.electron,appVersion:pkg.version,buildVersion:pkg.version,win32metadata:{CompanyName:"Kayn's Workshop"},out:path.join(release,'portable'),asar:true,overwrite:false,prune:true,tmpdir:path.join(release,'packager-temp')});
 assert.equal(destinations.length,1);
 const portableLicense=path.join(destinations[0],'LICENSE-Shipwright.txt');
 await fs.copyFile(path.join(stage,projectLicense),portableLicense,fs.constants.COPYFILE_EXCL);
 assert.equal(hash(await fs.readFile(portableLicense)),source.find(entry=>entry.file===projectLicense).sha256);
 const asar=await import('@electron/asar'),archive=path.join(destinations[0],'resources/app.asar'),entries=[];
 for(const entry of asar.listPackage(archive)){const raw=entry.replace(/^[/\\]+/,''),name=raw.replaceAll('\\','/'),stat=asar.statFile(archive,raw);if(stat.files)continue;assert(!stat.link&&!stat.unpacked);const bytes=asar.extractFile(archive,raw);entries.push({file:name,sha256:hash(bytes),bytes:bytes.length});if(name!=='package.json'){const expected=source.find(x=>x.file===name);assert(expected,'Undeclared packaged file: '+name);assert.equal(hash(bytes),expected.sha256);}}
 assert.equal(entries.length,source.length+1);
 const actualPackage=JSON.parse(asar.extractFile(archive,'package.json'));assert.equal(actualPackage.version,pkg.version);assert.equal(actualPackage.main,pkg.main);assert.equal(actualPackage.name,pkg.name);assert.equal(actualPackage.license,pkg.license);
 const result={passed:true,version:pkg.version,root,release,stage,packageDirectory:destinations[0],executable:path.join(destinations[0],pkg.productName+'.exe'),archive,archiveSha256:hash(await fs.readFile(archive)),entries};
 await fs.writeFile(path.join(release,'package-receipt.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});

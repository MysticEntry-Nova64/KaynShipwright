'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {boundedRead}=require('./file-io.cjs'),{tableRows}=require('./defense.cjs');
const {systems,specials,cloakHint}=require('../core-node.cjs');
const own=(o,id)=>Object.hasOwn(o,id);
const contracts={
 ammofeed:['STAT_MOD','data.shipsystems.scripts.AmmoFeedStats'],
 lidararray:['STAT_MOD','com.fs.starfarer.api.impl.combat.LidarArrayStats'],
 canister_flak:['WEAPON'],
 burndrive:['ENGINE_MOD','data.shipsystems.scripts.BurnDriveStats'],
 maneuveringjets:['ENGINE_MOD','data.shipsystems.scripts.ManeuveringJetsStats'],
 plasmajets:['ENGINE_MOD','com.fs.starfarer.api.impl.combat.PlasmaJetsStats'],
 temporalshell:['STAT_MOD','com.fs.starfarer.api.impl.combat.TemporalShellStats'],
 displacer:['DISPLACER'],damper:['STAT_MOD','com.fs.starfarer.api.impl.combat.DamperFieldStats'],
 phasecloak:['PHASE_CLOAK','com.fs.starfarer.api.impl.combat.PhaseCloakStats'],
};
const fallback={
 traveldrive:'Full Burn is a travel drive. It prevents normal maneuvering and combat actions during use.',
 skimmer_drone:'Drone movement system with charges and short phase jumps. Intended for a drone hull.',
 cryoflux:'Toggled flux system with a capacity-based activation cost. Inspect the Cryoflux Transducer script for its special behavior.',
 energy_conversion:'Uses the displacer family with zero movement range. Do not assume it performs a Phase Skimmer jump.',
 chiral_figment:'Scripted special ability with a long cooldown. Its effects depend on the linked Chiral Figment script.',
 dynamic_stabilizer:'Engine modifier controlled by its own stabilizer script. Check the ship-specific movement behavior.',
 inferniuminjector:'A toggled movement boost that restricts other ship actions. Check the engine script before use.',
};
const notes={
 phasecloak:'Export creates highlight and diffuse textures from the base sprite. RC10 trials passed shots, a beam and a missile through the hull and blocked blast damage. Ships passed through early in phase. With added hard flux they separated without collision damage. No universal threshold established.',
 damper:'RC10 reduced the hull damage multiplier to 0.5 while collision stayed active. Takes the defense slot.',
 canister_flak:'Choose either slot. Requires dedicated small hidden system emitters on the base hull. Find → Add system emitter. Placement and orientation are part of the layout.',
 displacer:'Phase Skimmer occupies the primary slot. The jump is brief. Sustained Phase Cloak uses the separate defense slot.',
 fortressshield:'Requires a compatible shield. Check its emitter and shield behavior before integration.',
 reservewing:'Depends on a working flight deck and fitted wings. Check the carrier configuration.',
 lidararray:'Uses rotating decorative dishes, separate from Canister Flak emitters. Invictus has four. Find → Add Lidar dish.',
};
async function readSystems(installation){
 if(!installation){return null;}
 const root=await fs.realpath(path.join(installation,'starsector-core'));
 async function local(file){
  const f=path.resolve(root,file);
  if(!f.startsWith(root+path.sep)||await fs.realpath(f)!==f){throw Error('Use a folder inside the game installation.');}
  return f;
 }
 async function text(f,max=4000000){return (await boundedRead(await local(f),max)).toString('utf8');}
 const dir='data/shipsystems/';
 const [header,...rows]=tableRows(await text(dir+'ship_systems.csv'))||[];
 if(!header?.includes('id')||!header.includes('name')){throw Error('Cannot read ship_systems.csv. Check the selected installation.');}
 const descriptions=new Map(),refs=new Map();
 try{for(const r of tableRows(await text('data/strings/descriptions.csv'))||[]){if(r[1]==='SHIP_SYSTEM'){descriptions.set(r[0],r[2]);}}}catch{}
 try{
  const [cols,...ships]=tableRows(await text('data/hulls/ship_data.csv'));
  for(const r of ships){
for(const slot of ['system id','defense id']){
   const id=r[cols.indexOf(slot)];
   if(!id||!r[0]||r[0].startsWith('#')){continue;}
   if(!refs.has(id)){refs.set(id,new Set());}
   refs.get(id).add(r[0]+(slot==='defense id'?' (defense)':''));
  }
}
 }catch{}
 const ids=new Map(),duplicates=new Set();
 for(const row of rows){
  const o=Object.fromEntries(header.map((k,i)=>[k,row[i]||'']));
  if(!/^[a-zA-Z0-9_-]+$/.test(o.id)||row[0].startsWith('#')){continue;}
  if(ids.has(o.id)){duplicates.add(o.id);}
  ids.set(o.id,o);
 }
 for(const f of await fs.readdir(await local(dir))){if(/^[\w-]+\.system$/.test(f)&&!ids.has(f.slice(0,-7))){ids.set(f.slice(0,-7),{});}}
 if(ids.size>512){throw Error('Too many definitions to inspect.');}
 const list=[];
 for(const [id,r] of ids){
  const issues=[],files=[dir+id+'.system'];
  let raw='';
  try{raw=await text(files[0],128000);}catch{issues.push('Missing or unreadable '+id+'.system');}
  // Read only simple, explicit metadata. Never execute referenced scripts.
  const fields=Object.fromEntries([...raw.matchAll(/^\s*"([\w]+)"\s*:\s*(?:"([^"\r\n]*)"|([\d.\-]+|true|false)|\[([^\]\r\n]+)\])/gm)].map(m=>[m[1],m[2]??m[3]??m[4]]));
  if(!r.id){issues.push('Missing ship_systems.csv row');}
  if(duplicates.has(id)){issues.push('Duplicate system ID');}
  if(raw&&(fields.id!==id||!fields.type)){issues.push('Check the ID and type in '+id+'.system');}
  if(own(contracts,id)){
   const [kind,script]=contracts[id];
   if(fields.type!==kind||fields.statsScript!==script){issues.push('System definition differs from the supported stock implementation');}
   if(id==='phasecloak'&&(fields.phaseHighlight!=='_glow1'||fields.phaseDiffuse!=='_glow2')){issues.push('This cloak uses different texture names');}
   if(id==='displacer'&&Number(fields.range)!==300){issues.push('Unexpected jump range');}
  }
  if(/^data\.shipsystems\.scripts\.\w+$/.test(fields.statsScript)){files.push(fields.statsScript.replaceAll('.','/')+'.java');}
  if(r.icon){files.push(r.icon);}
  if(fields.weaponDataId){files.push(dir+'wpn/'+fields.weaponDataId+'.wpn');}
  if(id==='canister_flak'&&fields.weaponDataId!=='canister_flak'){issues.push('Missing Canister Flak mapping');}
  if(id==='canister_flak'){files.push('data/weapons/proj/canister_flak.proj');}
  if(id==='lidararray'){
   files.push('data/weapons/lidardish.wpn','graphics/weapons/decorative/lidar.png','data/weapons/weapon_data.csv');
   try{
    const rows=tableRows(await text('data/weapons/weapon_data.csv'));
    const dish=rows.filter(r=>r[1]==='lidardish');
    if(dish.length!==1||!dish[0].includes('lidar')){issues.push('Missing Lidar dish tag');}
   }catch{issues.push('Cannot verify dish metadata');}
  }
  for(const f of files.slice(1)){try{const info=await fs.stat(await local(f));if(!info.isFile()||!info.size){throw Error();}}catch{issues.push('Check '+f);}}
  const slot=own(systems,id)?'Ship system':own(specials,id)?'Defense':'';
  const facts={};
  for(const [k,v] of Object.entries(r)){if(v&&!['id','name','icon','tags'].includes(k)){facts[k]=v;}}
  const behavior={};
  for(const [k,v] of Object.entries(fields)){if(/type|script|range|variant|drone|color|sprite|weapon|phase|speed|turn|sound|teleport|duration|flux|damage/i.test(k)){behavior[k]=v;}}
  list.push({id,name:r.name||id,slot,type:fields.type||'Unknown',tags:r.tags||'',files,issues,facts,behavior,
   ships:[...(refs.get(id)||[])],summary:id==='phasecloak'?cloakHint:descriptions.get(id)||(own(fallback,id)?fallback[id]:'')||(own(systems,id)?systems[id][1]:'No local description. Inspect the definition before use.'),
   note:(own(notes,id)?notes[id]:'')||(slot?'Tested on the standalone base hull.':'Inspect only. This exporter has no verified mapping for this system.')});
 }
 return list.sort((a,b)=>a.name.localeCompare(b.name));
}
async function preflight(installation,p){
 await require('./fitting-check.cjs').checkFittings(installation,p);
 const ids=[p?.systemId,p?.specialDefense?.id].filter(Boolean);
 if(!ids.length||!installation){return;}
 const rows=await readSystems(installation);
 for(const id of ids){
  const row=rows.find(r=>r.id===id);
  if(!row?.slot||row.issues.length){throw Error((row?.issues.join(' · ')||'Unsupported system '+id)+'. Check the game folder or select another system.');}
 }
}
module.exports={readSystems,preflight};

'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {boundedRead}=require('./file-io.cjs');
const {tableRows}=require('./defense.cjs');
const tables={weapon:'weapons/weapon_data.csv',mod:'hullmods/hull_mods.csv',wing:'hulls/wing_data.csv',system:'shipsystems/ship_systems.csv'};
async function inventory(installation){
 if(!installation){return null;}
 const root=await fs.realpath(installation),rows=[],notes=[],counts=new Map();
 let remaining=24000000;
 async function read(file,max){
  const at=path.join(root,file);
  if(await fs.realpath(at)!==at){throw Error('Linked file');}
  const bytes=await boundedRead(at,Math.min(max,remaining));
  remaining-=bytes.length;
  return bytes.toString('utf8').replace(/^\uFEFF/,'');
 }
 async function collect(folder,source){
  for(const [kind,file] of Object.entries(tables)){
   try{
    const [head,...records]=tableRows(await read(folder+'/data/'+file,4000000));
    if(!head.includes('id')){throw Error('Missing id');}
    for(const row of records){
     const get=key=>row[head.indexOf(key)]?.trim()||'';
     const id=get('id');
     if(!id||id.startsWith('#')||get('name').startsWith('#')){continue;}
     if(rows.length>=15000){throw Error('Too many entries');}
     const key=kind+':'+id;
     counts.set(key,(counts.get(key)||0)+1);
     const restricted=['hidden','hiddenEverywhere'].some(k=>/^(true|1)$/i.test(get(k)))||/restricted|hidden|no_refit|built_in|fighter_only/i.test(get('tags'));
     rows.push({kind,id,name:get('name')||id,source,restricted,range:Number(get('range'))||0});
    }
   }catch(error){if(!source||error.code!=='ENOENT'){notes.push((source||'Core')+' · '+kind+' table unavailable or incomplete');}}
  }
 }
 await collect('starsector-core','');
 try{
  const enabled=new Set(JSON.parse(await read('mods/enabled_mods.json',200000)).enabledMods);
  const folders=(await fs.readdir(path.join(root,'mods'),{withFileTypes:true})).filter(d=>d.isDirectory());
  if(folders.length>300){notes.push('Mod scan limited to 300 folders.');}
  for(const dir of folders.slice(0,300)){
   if(!enabled.size){break;}
   const folder='mods/'+dir.name;
   try{
    const {id}=JSON.parse(await read(folder+'/mod_info.json',200000));
    if(typeof id==='string'&&enabled.delete(id)){await collect(folder,id);}
   }catch{ /* Unresolved enabled IDs are reported below. */ }
  }
  if(enabled.size){notes.push(enabled.size+' enabled mod manifests unresolved.');}
 }catch{notes.push('Enabled mods could not be checked.');}
 return {rows:rows.map(r=>({...r,duplicate:counts.get(r.kind+':'+r.id)>1})),notes};
}
module.exports={inventory};

const fs=require('node:fs/promises'),path=require('node:path')
const {boundedRead}=require('./file-io.cjs')
const {tableRows}=require('./defense.cjs')
const {rank,costFor,equipment,supportedMods}=require('../core-node.cjs')
async function checkFittings(installation,p){
 if(!installation||!p?.variants)return
 const ids=new Set(p.variants.entries.flatMap(a=>a.fits.map(f=>f.item)))
 const mods=new Set([...(p.variants.builtIns??[]),...p.variants.entries.flatMap(a=>[...(a.hullMods??[]),...(a.permaMods??[]),...(a.sMods??[])])])
 const root=await fs.realpath(path.join(installation,'starsector-core'))
 if(mods.size){
  const at=path.join(root,'data','hullmods','hull_mods.csv')
  if(await fs.realpath(at)!==at)throw Error('Use the selected installation.')
  const rows=tableRows((await boundedRead(at,4000000)).toString('utf8'))
  for(const id of mods){
   const spec=supportedMods.find(x=>x.id===id),matches=rows?.filter(r=>r[1]===id&&!r[0].startsWith('#'))
   if(!spec||matches?.length!==1||matches[0][11+rank(p)]!==String(costFor(p,id))||matches[0][15]!==spec.script)throw Error('Missing or changed hull modification · '+id+'. Check game files or remove it in Loadouts.')
  }
 }
 if(!ids.size)return
 async function read(file){
  const at=path.join(root,'data','weapons',file)
  if(await fs.realpath(at)!==at)throw Error('Use the selected installation.')
  return (await boundedRead(at,4000000)).toString('utf8')
 }
 const rows=tableRows(await read('weapon_data.csv'))
 for(const id of ids){
  if(typeof id!=='string'||!Object.hasOwn(equipment,id))throw Error('Unknown stock fitting. Review Loadouts.')
  const spec=equipment[id],data=rows.filter(r=>r[1]===id)
  const text=await read(id+'.wpn').catch(()=>{throw Error('Missing '+id+'.wpn. Check the game folder or change the loadout.')})
  const fields=Object.fromEntries([...text.matchAll(/^\s*"(\w+)"\s*:\s*"([^"]+)"/gm)].map(m=>[m[1],m[2]]))
  if(data.length!==1||+data[0][11]!==spec.op||fields.id!==id||fields.size!==spec.size||fields.type!==spec.type||!fields.specClass||(fields.specClass==='beam')!==spec.beam)
   throw Error('Stock definition changed for '+spec.name+'. Review Loadouts or choose a matching game folder.')
 }
}
module.exports={checkFittings}

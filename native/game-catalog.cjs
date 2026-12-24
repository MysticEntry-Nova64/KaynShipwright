'use strict'
const fs=require('node:fs/promises'),path=require('node:path')
const {boundedRead}=require('./file-io.cjs')
const {parseRecord}=require('./compat492.cjs')
const {tableRows}=require('./defense.cjs')

async function readCatalog(installation){
 if(!installation)throw Error('Choose a Starsector installation first.')
 const core=path.join(await fs.realpath(installation),'starsector-core')
 const records=new Map(),notes=[],stats=new Map()
 let remaining=48000000,visited=0
 async function local(file){
  const absolute=path.resolve(core,file)
  if(!absolute.startsWith(core+path.sep)||await fs.realpath(absolute)!==absolute)throw Error('Outside the selected game folder')
  return absolute
 }
 async function text(file){
  const b=await boundedRead(await local(file),Math.min(remaining,4000000))
  remaining-=b.length
  return b.toString('utf8').replace(/^\uFEFF/,'')
 }
 function add(kind,id,file,data){
  if(typeof id!=='string'||!id.trim())throw Error('Missing ID')
  const first=records.get(kind+'/'+id)
  const key=kind+'/'+id+(first?'#'+file:'')
  if(records.has(key))throw Error('Repeated row '+id)
  const row={key,kind,id,file,data,links:[],issues:[]}
  if(first){
   const note='Shared ID · inspect the source filenames'
   if(!first.duplicates){first.duplicates=[];first.issues.push(note);notes.push(kind+' · '+id+' appears in multiple files')}
   first.duplicates.push(row);row.issues.push(note)
  }
  records.set(key,row)
 }
 async function walk(folder,depth=0){
  if(depth>8)throw Error('Folder nesting limit')
  const entries=await fs.readdir(await local(folder),{withFileTypes:true})
  for(const entry of entries){
   if(++visited>12000)throw Error('Directory limit reached')
   const file=folder+'/'+entry.name
   if(entry.isDirectory()){await walk(file,depth+1);continue}
   if(!entry.isFile()||!/\.(ship|skin|variant)$/i.test(file))continue
   try{
    const kind=file.endsWith('.variant')?'variant':file.endsWith('.skin')?'skin':'hull'
    const raw=await text(file),data=parseRecord(raw,kind)
    add(kind,data[{variant:'variantId',skin:'skinHullId',hull:'hullId'}[kind]],file,data)
   }catch(e){notes.push(file+' · '+e.message.slice(0,100))}
  }
 }
 for(const source of ['ship','wing']){
  const file='data/hulls/'+source+'_data.csv'
  try{
   const [header,...rows]=tableRows(await text(file))
   for(const row of rows){
    const data=Object.fromEntries(header.flatMap((name,i)=>name?[[name,row[i]||'']]:[]))
    if(!data.id||row[0].startsWith('#'))continue
    if(source==='ship')stats.set(data.id,data)
    else try{add('wing',data.id,file,data)}catch(e){notes.push(e.message)}
   }
  }catch{notes.push('Could not read '+file)}
 }
 for(const dir of ['data/hulls','data/variants']){
  try{await walk(dir)}catch(e){notes.push(dir+' · '+e.message)}
 }
 const get=(kind,id)=>records.get(kind+'/'+id)
 function link(r,to,role,reverse,id){
  if(!to){r.issues.push('Missing '+role+' · '+id);return}
  if(to.duplicates){
   r.issues.push('Multiple matches for '+id)
   for(const other of to.duplicates)link(r,other,role,reverse,id)
  }
  for(const [a,b,name] of [[r,to,role],[to,r,reverse]]){
   const old=a.links.find(x=>x.key===b.key&&x.role===name)
   if(old)old.count++
   else a.links.push({key:b.key,role:name,count:1})
  }
 }
 const list=x=>Array.isArray(x)?x:[]
 for(const r of records.values()){
  const a=r.data
  if(r.kind==='skin')link(r,get('hull',a.baseHullId),'Base hull','Skin',a.baseHullId)
  if(r.kind==='variant')link(r,get('skin',a.hullId)||get('hull',a.hullId),'Design','Variant',a.hullId)
  if(r.kind==='wing')link(r,get('variant',a.variant),'Craft variant','Wing',a.variant)
  for(const id of list(a.wings))if(id)link(r,get('wing',id),'Fitted wing','Fitted on',id)
  for(const id of list(a.builtInWings))if(id)link(r,get('wing',id),'Built-in wing','Built into',id)
 }
 const summary=[]
 for(const r of records.values()){
  const {kind,key,id,file,links,issues,data:a}=r
  const v=kind==='wing'?get('variant',a.variant)?.data:kind==='variant'?a:null
  const skin=kind==='skin'?a:get('skin',v?.hullId)?.data
  const parent=get('hull',skin?.baseHullId??v?.hullId)
  const h=kind==='hull'?a:parent?.duplicates?undefined:parent?.data
  const base=skin?.hullName||h?.hullName||v?.hullId||id
  const name=kind==='variant'?base+' · '+(a.displayName||id):kind==='wing'?(h?.hullName||id.replace(/_wing$/,'').replaceAll('_',' ')):base
  const s=stats.get(h?.hullId)||{}
  r.sprite=skin?.spriteName||h?.spriteName
  const fields=kind==='wing'?{'Role':a['role desc']||a.role,'Craft':a.num,'OP cost':a['op cost'],'Range':a.range,'Formation':a.formation,'Refit time':a.refit}
   :kind==='variant'?{'Hull ID':a.hullId,'Vents':a.fluxVents,'Capacitors':a.fluxCapacitors,'Fitted wings':list(a.wings).filter(Boolean).length,'Hull mods':list(a.hullMods).length,'Permanent mods':list(a.permaMods).length}
   :kind==='skin'?{'Base hull':a.baseHullId,'Tech override':a.tech,'OP override':a.ordnancePoints,'Fleet points':a.fleetPoints,'Removed mounts':list(a.removeWeaponSlots).length,'Base size':h?.hullSize}
   :{'Class':a.hullSize,'Designation':s.designation,'Hull points':s.hitpoints,'Armor':s['armor rating'],'Wing capacity':s['fighter bays']||'0','Physical bays':list(a.weaponSlots).filter(w=>w?.type==='LAUNCH_BAY').length,'Shield type':s['shield type'],'System':s['system id'],'Defense ID':s['defense id'],'Phase cost':s['phase cost'],'Phase upkeep':s['phase upkeep']}
  summary.push({kind,key,id,name,file,links,issues,fields})
  if(kind==='hull')r.stats=stats.get(id)
 }
 summary.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
 async function preview(r,nativeImage){
  let image=''
  if(typeof r.sprite==='string'&&/^graphics\/.*\.png$/i.test(r.sprite))try{
   const bytes=await boundedRead(await local(r.sprite),8000000)
   if(bytes.readUInt32BE(16)<=4096&&bytes.readUInt32BE(20)<=4096){
    const img=nativeImage.createFromBuffer(bytes)
    if(!img.isEmpty())image=img.resize(img.getSize().width>img.getSize().height?{width:280}:{height:280}).toDataURL()
   }
  }catch{}
  return image
 }
 return {summary,notes,async detail(key,nativeImage,review=false){
  const r=records.get(key)
  if(!r)throw Error('Refresh the game index.')
  const image=nativeImage?await preview(r,nativeImage):''
  let inspection,comparison,problem
  if(review)try{
   if(r.kind==='hull'){
    inspection=await require('./compatibility.cjs').inspectLayout(await local(r.file),r.data,bytes=>{
     if(nativeImage&&nativeImage.createFromBuffer(bytes).isEmpty())throw Error('Sprite PNG could not be decoded.')
    })
   }else if(r.kind==='skin'){
    const base=get('hull',r.data.baseHullId)
    if(!base||base.duplicates)throw Error('Comparison requires one unambiguous base hull.')
    comparison={...require('./skin-diff.cjs').compareSkin(base.data,base.stats||{},r.data),
     name:base.data.hullName,id:base.id,image:nativeImage?await preview(base,nativeImage):'',file:base.file,
     sprite:base.sprite,skinSprite:r.sprite}
   }
  }catch(e){problem=e.message}
  return {image,inspection,comparison,problem,raw:JSON.stringify(r.stats?{hull:r.data,ship_data:r.stats}:r.data,null,2)}
 }}
}
module.exports={readCatalog}

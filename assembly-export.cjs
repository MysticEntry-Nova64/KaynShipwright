'use strict';
const fs=require('node:fs/promises'), path=require('node:path'), assert=require('node:assert/strict');
const {sizeOf,exportStats,variantPlan,attachmentIssue,dishes,trialMounts,emitters,parseProject,toShip,flightExport,systemFields}=require('./core-node.cjs');
const {randomUUID}=require('node:crypto');
const styles=new Set(['midlineFlare','LOW_TECH','MIDLINE','HIGH_TECH','OMEGA','COBRA_BOMBER','ATTACK_SWARM','THREAT','ONSLAUGHT_MKI','DWELLER']);
function engine({location,angle,width,length,contrailSize,style='HIGH_TECH'}){
 check(styles.has(style),'Standalone ship needs a stock engine style. Check '+style+'.');
 return {location,angle,width,length,contrailSize,style};
}
const table=require('./assembly-table.json');
const json=x=>JSON.stringify(x,null,2);
const csvRow=values=>values.map(v=>/[,"\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':v).join(',');
function check(ok,msg){if(!ok){throw Error(msg);}}
async function compile(input,nativeImage){
 const {name,parts,base,effects}=input;
 check(typeof name==='string'&&/^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/.test(name),'Use 1–40 letters, numbers, spaces, underscores or dashes for the ship name.');
 check(input.version===1&&typeof effects==='boolean'&&Array.isArray(parts)&&parts.length<=require('./core-node.cjs').sectionLimit,'Attach up to '+require('./core-node.cjs').sectionLimit+' sections in this lab build.');
 const ns='sw_'+randomUUID().replaceAll('-','').slice(0,16);
 const files=new Map(),rows=[csvRow(table.columns)],seen=new Set(),links=[];
 const planStorage=require('./core-node.cjs').storagePlan(base,parts);
 const link=require("./core-node.cjs").parentPlan(base,parts);
 const hasStorage=link.banks.length>0||link.capacity>0||link.guns>0||link.arc>0||link.power>0||Object.values(planStorage).some(plan=>plan.allocated);
 const hold='Hold_'+ns;
 const fx='FX_'+ns;
 const taken=new Set();
 const slots=parts.map(({key,x,y,angle=0})=>{
  check(Number.isFinite(angle)&&angle>=0&&angle<360,'Invalid section rotation.');
  check(Number.isInteger(key)&&key>0&&key<=999999&&!seen.has(key),'Each section needs a unique attachment.');seen.add(key);
  check([x,y].every(v=>Number.isFinite(v)&&Math.abs(v)<10000),'Enter finite positions within 10,000 units.');
  const point=x+','+y;
  check(!taken.has(point),'Two sections share a position. Move one before exporting.');taken.add(point);
  const id='VANE_'+key;
  links.push({[id]:ns+'_p'+key+'_Trial'});
  return {id,type:'STATION_MODULE',mount:'TURRET',size:'SMALL',arc:90,angle:angle===0?0:360-angle,locations:[y,-x]};
 });
 for(const [index,entry] of [{project:base},...parts].entries()){
  const p=parseProject(json(entry.project)),h=toShip(p),child=index>0;
  check(h.bounds?.length>=6,'Each hull needs a collision outline.');
  check(p.image.startsWith('data:image/png;base64,'),'Use a PNG sprite for each hull.');
  const png=Buffer.from(p.image.split(',')[1],'base64');
  check(png.length>=33&&png.subarray(0,8).toString('hex')==='89504e470d0a1a0a','Invalid PNG sprite.');
  check(png.toString('ascii',12,16)==='IHDR'&&png.readUInt32BE(16)>0&&png.readUInt32BE(20)>0&&png.toString('ascii',png.length-8,png.length-4)==='IEND','The sprite is incomplete. Use a valid PNG.');
  const id=ns+(child?'_p'+entry.key:'_hull'),title=child?'Section '+entry.key:name;
  const sprite='graphics/ships/'+ns+'/'+id+'.png';
  const sys=emitters(p),issue=attachmentIssue(p);
  check(!issue,issue||'Invalid emitter layout');
  check(!child||!p.statistics,'Custom statistics apply to standalone hulls only. Use a section project without a statistics profile.');
  check(!child||!sys.length,'Section system emitters are unsupported. Use a base hull or remove the section emitters.');
  check(!sys.some(s=>slots.some(slot=>slot.id===s.id)),'An emitter ID conflicts with an attachment. Rename the emitter.');
  const bays=(h.weaponSlots||[]).filter(s=>s.type==='LAUNCH_BAY');
  check(!child||!p.lidarTrialId,'Remove Lidar trial fittings from this section.');
  check(!p.variants||!p.lidarTrialId,'Review duplicate trial fitting in Loadouts.');
  const plan=variantPlan(p);
  check(!child||!plan?.builtIns.length&&!plan?.variants.some(a=>a.hullMods.length||a.permaMods.length),'Configure hull modifications on the base hull only.');
  const dish=dishes(p),trial=plan?plan.slots:p.systemId==='lidararray'?trialMounts(p).filter(s=>s.id===p.lidarTrialId):[];
  check(!child||!dish.length,'Lidar dishes require the base hull.');
  const ids=[...slots,...bays,...sys,...dish,...trial].map(s=>s.id);
  check(ids.length===new Set(ids).size,'Attachment IDs must be unique.');
  const deck=flightExport(p),count=deck.capacity;
  check(!count||bays.length,'Add a physical launch bay or set wing capacity to zero.');
  check(!child||!count,'Flight-test wings are supported on the base hull only.');
  const ship={hullId:id,hullName:title,hullSize:child?'FRIGATE':sizeOf(p),style:['MIDLINE','LOW_TECH','HIGH_TECH'].includes(h.style)?h.style:'HIGH_TECH',...(/^\d{1,3}(,\d{1,3}){3}$/.test(h.coversColor)&&typeof h.coversColor==='string'?{coversColor:h.coversColor}:{}),spriteName:sprite,width:h.width,height:h.height,center:h.center,collisionRadius:h.collisionRadius,shieldCenter:h.shieldCenter,shieldRadius:h.shieldRadius,viewOffset:Number.isFinite(h.viewOffset)?h.viewOffset:0,bounds:h.bounds,
   builtInMods:child?['reduced_explosion','always_detaches']:[...(effects&&parts.length?[fx]:[]),...(hasStorage?[hold]:[]),...(plan?.builtIns??[])],
   engineSlots:(h.engineSlots||[]).map(engine),
   weaponSlots:child?trial:[...slots,...bays,...sys,...dish,...trial]};
  if(dish.length){ship.builtInWeapons=Object.fromEntries(dish.map(s=>[s.id,'lidardish']));}
  if(deck.fixed.length){ship.builtInWings=deck.fixed.slice();}
  toShip({version:1,image:p.image,hull:ship});
  const variantId=id+'_Trial';
  const variant={displayName:title,hullId:id,variantId,fluxVents:0,fluxCapacitors:0,goalVariant:true,hullMods:[],permaMods:[],weaponGroups:[]};
  if(!plan&&trial.length){variant.weaponGroups.push({autofire:false,mode:'LINKED',weapons:{[trial[0].id]:'lightac'}});}
  if(!plan&&deck.wings.length){variant.wings=deck.wings;}
  if(!child&&parts.length){variant.modules=links;}
  if(plan){
plan.variants.forEach((preset,i)=>{
   const key=i?id+'_Loadout'+i:variantId;
   const out={...variant,...preset,variantId:key};
   if(!out.wings.length){delete out.wings;}
   if(i){files.set('data/variants/'+key+'.variant',json(out));} else {Object.assign(variant,out);}
  });
}
  files.set('data/hulls/'+id+'.ship',json(ship));files.set('data/variants/'+variantId+'.variant',json(variant));files.set(sprite,png);
  const values={...table[child?'child':'base'],...child?{}:exportStats(p),id,name:title,'codex variant id':child?'':variantId};
  if(child){Object.assign(values,require('./core-node.cjs').durability(entry));}
  if(!child&&!parts.length){values.hints='';}
  if(count){
   values['fighter bays']=count;
   values['ordnance points']=Math.max(Number(values['ordnance points']),deck.op);
   values.hints=[parts.length?'SHIP_WITH_MODULES':'','CARRIER'].filter(Boolean).join(', ');
  }
  check(!p.unmappedSystems?.length,'Review imported systems in Systems & defenses before exporting: '+p.unmappedSystems?.join(', '));
  check(!child||(!p.systemId&&!p.specialDefense),'Systems and special defenses are supported on the base hull only.');
  if(plan){values['ordnance points']=plan.op;}
  if(!child){Object.assign(values,systemFields(p));}
  if(p.specialDefense?.id==='phasecloak'){
   const masks=require('./native/phase-glow.cjs').phaseImages(png,nativeImage);
   masks.forEach((mask,i)=>files.set(sprite.slice(0,-4)+'_glow'+(i+1)+'.png',mask));
  }
  if(child&&(trial.length||p.defense)){Object.assign(values,require('./core-node.cjs').sectionFlux(entry));}
  if(p.defense){
   const d=p.defense;
   Object.assign(values,{'shield type':d.type,'shield arc':d.arc,'shield efficiency':d.efficiency,'shield upkeep':d.upkeep});

  }
  rows.push(csvRow(table.columns.map(k=>values[k]??'')));
 }
 files.set('data/hulls/ship_data.csv',rows.join('\n')+'\n');
 if(effects&&parts.length){
  files.set('data/hullmods/'+fx+'.java',(await fs.readFile(path.join(__dirname,'Vane.java.txt'),'utf8')).replaceAll('FX_NAMESPACE',fx));
  files.set('data/hullmods/hull_mods.csv',table.fx+'\nVane effects,'+fx+',,,,,,,,TRUE,TRUE,0,0,0,0,data.hullmods.'+fx+',Section damage effects.,,,graphics/hullmods/detach_always.png\n');
 }
 if(hasStorage){
  const mapping=key=>parts.filter(p=>p[key]).map(p=>'if("VANE_'+p.key+'".equals(slot))return '+p[key]+';').join('\n  ');
  const source=await fs.readFile(path.join(__dirname,'Hold.java.txt'),'utf8');
  files.set('data/hullmods/'+hold+'.java',source.replaceAll('NAMESPACE',ns).replace('CAP_MAP',mapping('capacityShare')).replace('GUN_MAP',mapping('gunShare')).replace('BACK_MAP',parts.filter(p=>p.backupKey).map(p=>'if("VANE_'+p.backupKey+'".equals(slot))return "VANE_'+p.key+'";').join(' ')).replaceAll('CAP_TOTAL',String(link.capacity)).replaceAll('GUN_TOTAL',String(link.guns)).replace('ARC_MAP',mapping('arcShare')).replace('POWER_MAP',mapping('powerShare')).replaceAll('ARC_TOTAL',String(link.arc)).replaceAll('POWER_TOTAL',String(link.power)).replace('SLOT_MAP',mapping('cargo')).replace('FUEL_MAP',mapping('fuel')) .replace('BERTH_MAP',mapping('berths')).replace('DRIVE_MAP',mapping('thrust')).replaceAll('DRIVE_TOTAL',String(planStorage.thrust.allocated)).replaceAll('BANK_COUNT',String(link.banks.length)).replace('BANK_ROWS',link.banks.map(b=>'if("'+b.slot+'".equals(slot))return live(ship,"VANE_'+b.key+'")?100:'+(b.backup?'live(ship,"VANE_'+b.backup+'")?'+b.reserve+':0':b.reserve)+';').join(' ')));
  const csv='data/hullmods/hull_mods.csv';
  files.set(csv,(files.get(csv)??table.fx+'\n')+'Section storage,'+hold+',,,,,,,,TRUE,TRUE,0,0,0,0,data.hullmods.'+hold+',Capacity follows attached sections.,,,graphics/hullmods/detach_always.png\n');
 }
 if(input.mission===true){
  const folder='data/missions/'+ns+'/';
  files.set('data/missions/mission_list.csv','mission,\n'+ns+',\n');
  files.set(folder+'MissionDefinition.java',(await fs.readFile(path.join(__dirname,'Flight.java.txt'),'utf8')).replaceAll('NAMESPACE',ns));
  files.set(folder+'descriptor.json',json({title:name+' · Flight '+ns.slice(-5),difficulty:'EASY',icon:'icon.png',background:'graphics/backgrounds/background4.jpg'}));
  files.set(folder+'icon.png',files.get('graphics/ships/'+ns+'/'+ns+'_hull.png'));
  files.set(folder+'mission_text.txt','Fly the ship through the patrol and escape. This flight leaves your campaign untouched.');
 }
 files.set('mod_info.json',json({id:ns,name:name+' · '+ns.slice(-5),author:'Shipwright',version:'1.0.0',gameVersion:'0.98.5a-RC10',description:parts.length?'Standalone ship with '+parts.length+' detachable sections.':'Standalone ship.'}));
 return {ns,files};
}
async function publish(parent,input,nativeImage){
 const {ns,files}=await compile(input,nativeImage);
 const dir=path.join(parent,ns);
 await fs.mkdir(dir);
 // Keep registration separate even when the file map gains more entries.
 const manifest=files.get('mod_info.json');
 assert.equal(typeof manifest,'string');
 files.delete('mod_info.json');
 for(const [key,data] of files){
  const file=path.join(dir,key);
  await fs.mkdir(path.dirname(file),{recursive:true});
  await fs.writeFile(file,data,{flag:'wx'});
  assert.deepEqual(await fs.readFile(file),Buffer.from(data));
 }
 await require('./save-service.cjs').saveFile(path.join(dir,'mod_info.json'),manifest,null);
 return dir;
}
module.exports={compile,publish};

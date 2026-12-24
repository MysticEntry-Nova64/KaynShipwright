'use strict'
const {isDeepStrictEqual}=require('node:util')
const stats={tech:'tech/manufacturer',hullDesignation:'designation',ordnancePoints:'ordnance points',fleetPoints:'fleet pts',fighterBays:'fighter bays',systemId:'system id',suppliesToRecover:'supplies/rec',suppliesPerMonth:'supplies/mo',shieldEfficiency:'shield efficiency',maxSpeed:'max speed','parts/dmod':'parts/dmod',salMult:'salMult',tags:'tags',hitpoints:'hitpoints',armor:'armor rating',fluxCapacity:'max flux',fluxDissipation:'flux dissipation',shieldType:'shield type',shieldArc:'shield arc'}
const title=k=>({tech:'Technology',ordnancePoints:'Ordnance points',fleetPoints:'Fleet points',fighterBays:'Wing capacity',suppliesToRecover:'Recovery supplies',suppliesPerMonth:'Monthly supplies',systemId:'Ship system',hitpoints:'Hull points'}[k])||k.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,s=>s.toUpperCase())
const array=v=>Array.isArray(v)?v:[]
const text=v=>v==null||v===''?'—':Array.isArray(v)?v.map(text).join(', ')||'None':typeof v==='object'?JSON.stringify(v):String(v)
function compareSkin(h,s,a){
 const rows=[],notes=[]
 function row(field,base,value,group='Properties',key=field){
  const before=text(base),after=text(value)
  rows.push({field,before,after,group,key,changed:before!==after&&!isDeepStrictEqual(base,value)})
 }
 const slot=id=>array(h.weaponSlots).filter(w=>w?.id===id)
 function target(kind,id){
  const matches=kind==='Mount'?slot(id):[array(h.engineSlots)[id]].filter(Boolean)
  if(matches.length!==1){notes.push(kind+' '+id+(matches.length?' has multiple base matches.':' was not found on the base hull.'));return}
  return matches[0]
 }
 for(const [key,col] of Object.entries(stats)){
  if(s[col]||Object.hasOwn(a,key))row(title(key),s[col],Object.hasOwn(a,key)?a[key]:s[col],'Properties',key)
 }
 for(const [key,v] of Object.entries(a)){
  if(Object.hasOwn(stats,key)||['baseHullId','skinHullId','hullName','spriteName'].includes(key))continue
  if(key==='baseValueMult'){row('Value multiplier','1×',text(v)+'×','Properties',key);continue}
  if(key==='removeWeaponSlots'||key==='removeEngineSlots'){
   const kind=key==='removeWeaponSlots'?'Mount':'Engine'
   for(const id of array(v)){
    const entry=target(kind,id)
    row(kind+' '+id,entry?(entry.type||entry.style||'Present'):'Unresolved','Remove','Layout',key)
   }
  }else if(key==='weaponSlotChanges'||key==='engineSlotChanges'){
   const kind=key==='weaponSlotChanges'?'Mount':'Engine'
   for(const [id,changes] of Object.entries(v??{})){
    const entry=target(kind,id)
    for(const [k,val] of Object.entries(changes??{}))row(kind+' '+id+' · '+k,entry?entry[k]:'Unresolved',val,'Layout',key)
   }
  }else if(key==='builtInWeapons'||key==='removeBuiltInWeapons'){
   const remove=key.startsWith('remove')
   for(const id of remove?array(v):Object.keys(v??{})){
    target('Mount',id)
    row('Built-in · '+id,h.builtInWeapons?.[id],remove?'Remove':v[id],'Equipment',key)
   }
  }else if(['builtInMods','removeBuiltInMods','removeHints','addHints'].includes(key)){
   const hints=key.endsWith('Hints'),prior=hints?String(s.hints||'').split(',').map(x=>x.trim()):array(h.builtInMods)
   for(const id of array(v)){
    const remove=key.startsWith('remove'),exists=prior.includes(id)
    row(hints?'Hint':'Hull mod',exists?id:'—',remove?'Remove '+id:'Add '+id,'Equipment',key)
    if(remove&&!exists)notes.push('The skin removes '+id+', which is absent from the base file. Check the original entries before treating this as a change.')
   }
  }else if(key==='builtInWings')row('Built-in wings',h.builtInWings,v,'Equipment',key)
  else row(title(key),h[key],v,'Other declarations',key)
 }
 return {rows,notes}
}
module.exports={compareSkin}

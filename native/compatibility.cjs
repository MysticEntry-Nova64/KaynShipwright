'use strict'
const {inspect}=require('./ship-source.cjs')
const {outlineErrors,validate}=require('../core-node.cjs')
const {isDeepStrictEqual}=require('node:util')

async function inspectLayout(file,expected,verifyImage){
 const {issues,project}=await inspect(file,[],null,verifyImage)
 const hull=project.hull
 if(!isDeepStrictEqual(hull,require('../core-node.cjs').fromShip(expected,project.image).hull))throw Error('The hull changed. Refresh game data.')
 const warnings=validate(project).warnings
 const ids=new Map(),duplicates=[],edges=[]
 for(const [i,s] of hull.weaponSlots.entries()){
  if(!s?.id)continue
  if(!ids.has(s.id))ids.set(s.id,[])
  ids.get(s.id).push({number:i+1,at:s.locations?.slice(0,2)})
 }
 for(const [id,slots] of ids)if(slots.length>1)duplicates.push({id,slots})
 if(issues.includes('bounds: edges intersect or touch.'))outlineErrors(hull.bounds,(a,b,cross)=>edges.push({a,b,cross}))
 return {issues,warnings,duplicates,edges}
}
module.exports={inspectLayout}

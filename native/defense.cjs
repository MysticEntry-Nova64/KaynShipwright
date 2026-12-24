// Read only the table belonging to this hull. Never guess across mod roots.
const {boundedRead}=require('./file-io.cjs')
const fs=require('node:fs/promises'),path=require('node:path')
function tableRows(text){
 const rows=[];let row=[],cell='',quote=false
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n'
  if(c==='"'){
   if(quote&&text[i+1]==='"'){cell+='"';i++}else quote=!quote
  }else if(!quote&&(c===','||c==='\n')){
   row.push(cell.trim());cell=''
   if(c==='\n'){if(row.length>1)rows.push(row);row=[]}
  }else cell+=c
  if(rows.length>20000||row.length>512)return
 }
 if(quote||!rows.length)return
 return rows
}
function rowFor(text,id){
 const rows=tableRows(text);if(!rows)return
 const header=rows.shift(),col=k=>header.indexOf(k)
 const matches=rows.filter(r=>r[col('id')]===id&&!r[0].startsWith('#'))
 if(matches.length!==1)return
 return k=>matches[0][col(k)]
}
function parseDefense(text,id){return shieldFor(rowFor(text,id))}
function shieldFor(row){
 if(!row)return
 const get=k=>row('shield '+k)
 if(!['FRONT','OMNI'].includes(get('type'))||!['arc','efficiency','upkeep'].every(k=>get(k)&&Number.isFinite(Number(get(k)))))return
 return {type:get('type'),arc:Number(get('arc')),efficiency:Number(get('efficiency')),upkeep:Number(get('upkeep'))}
}
async function loadDefense(root,project){
 if(!root)return
 const file=path.join(root,'data','hulls','ship_data.csv')
 try{
  if(await fs.realpath(file)!==file)return
  const row=rowFor((await boundedRead(file,4000000)).toString('utf8'),project.hull.hullId)
  if(row){
   require('../core-node.cjs').readSystems(project,row)
   const ids=[row('system id'),row('defense id')].filter(id=>id&&id!==project.systemId&&id!==project.specialDefense?.id)
   if(ids.length)project.unmappedSystems=ids
  }
  const d=shieldFor(row),slots=row?.('fighter bays')
  if(slots&&/^[1-6]$/.test(slots))project.flightDeck={capacity:Number(slots),wing:''}
  if(d&&!require('../core-node.cjs').defenseError(d,project.hull.shieldRadius))project.defense=d
 }catch(e){if(e.code!=='ENOENT')console.warn('Optional shield data unavailable',e.code)}
}
module.exports={loadDefense,parseDefense,tableRows}

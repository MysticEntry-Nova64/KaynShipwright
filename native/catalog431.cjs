const fs=require('node:fs/promises'),path=require('node:path')
const {boundedRead}=require('./file-io.cjs')
const {tableRows}=require('./defense.cjs')
async function discover(core){
 const root=await fs.realpath(core)
 async function read(file){
  const at=path.join(root,'data','weapons',file)
  if(await fs.realpath(at)!==at)throw Error('Use files within the installation.')
  return (await boundedRead(at,4000000)).toString('utf8')
 }
 const [head,...rows]=tableRows(await read('weapon_data.csv'))
 const col=k=>{const i=head.indexOf(k);if(i<0)throw Error('Missing column '+k);return i}
 const idCol=col('id'),op=col('OPs'),tags=col('tags'),name=col('name')
 const entries={},duplicates=new Set(),seen=new Set()
 for(const row of rows){
  const id=row[idCol]
  if(!id||!row[name]||!(/^[a-zA-Z0-9_-]+$/).test(id)||Object.hasOwn(Object.prototype,id))continue
  if(seen.has(id)){duplicates.add(id);continue}
  seen.add(id)
  if(/SYSTEM|BOMB/i.test(row[col('hints')])||/_(fighter|bomber)$/.test(id))continue
  if(!Number.isInteger(+row[op])||+row[op]<=0||/restricted|no_drop|no_sell|no_refit|hidden|fighter|built_in|^system$/i.test(row[tags]))continue
  let text
  try{text=await read(id+'.wpn')}catch{continue}
  const f=Object.fromEntries([...text.matchAll(/^\s*"(\w+)"\s*:\s*"([^"]+)"/gm)].map(m=>[m[1],m[2]]))
  if(f.id!==id||!['BALLISTIC','ENERGY','MISSILE'].includes(f.type)||!['SMALL','MEDIUM','LARGE'].includes(f.size)||!['projectile','beam'].includes(f.specClass))continue
  entries[id]={name:row[name],type:f.type,size:f.size,op:+row[op],beam:f.specClass==='beam'}
 }
 for(const id of duplicates)delete entries[id]
 return entries
}
module.exports={discover}

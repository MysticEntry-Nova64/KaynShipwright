'use strict'
// Windows Electron supplies premultiplied BGRA. Derive two monochrome phase masks.
// The original sprite remains byte-for-byte unchanged.
function masks(src,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>16777216||src.length!==4*width*height)throw Error('Invalid phase bitmap dimensions.')
 // Restrict highlights to isolated chromatic or luminous details. Fall back
 // to strong light/dark transitions on monochrome art. All distances in pixels.
 const count=width*height, accents=new Uint8Array(count)
 let solid=0, marked=0
 for(let k=0;k<count;k++){
  const i=k*4,a=src[i+3]
  if(a<128)continue
  solid++
  const hi=Math.max(src[i],src[i+1],src[i+2]),lo=Math.min(src[i],src[i+1],src[i+2])
  if(hi>=.75*a&&hi-lo>=.36*a||lo>=.88*a){accents[k]=1;marked++}
 }
 const selective=marked>0&&marked<=solid*.28
 const distance=new Uint8Array(count).fill(255)
 const light=i=>(src[i]+2*src[i+1]+src[i+2])/4
 for(let k=0;k<count;k++){
  const i=k*4
  if(src[i+3]<128||selective&&!accents[k])continue
  const x=k%width
  const edge=j=>j<0||j>=count||src[j*4+3]<128||
   (selective?!accents[j]:light(i)-light(j*4)>60)
  if(!x||x===width-1||edge(k-1)||edge(k+1)||edge(k-width)||edge(k+width))distance[k]=0
 }
 // Two-pass chamfer transform. Orthogonal steps cost 3, diagonals 4.
 for(const dir of [1,-1]){
  for(let k=dir===1?0:count-1;k>=0&&k<count;k+=dir){
   const x=k%width,row=k-dir*width
   let v=distance[k]
   if(dir===1?x>0:x<width-1)v=Math.min(v,distance[k-dir]+3)
   if(row>=0&&row<count){
    v=Math.min(v,distance[row]+3)
    if(x)v=Math.min(v,distance[row-1]+4)
    if(x<width-1)v=Math.min(v,distance[row+1]+4)
   }
   distance[k]=v
  }
 }
 const radius=Math.min(60,Math.max(3,Math.min(width,height)*.04))
 const rim=Buffer.alloc(src.length),fill=Buffer.alloc(src.length)
 for(let k=0;k<count;k++){
  const i=4*k,a=src[i+3],r=distance[k]/(3*radius)
  if(!a||r>=1)continue
  rim.fill(Math.round(a*Math.max(0,1-4*r)),i,i+4)
  fill.fill(Math.round(a*.68*(1-r)**2),i,i+4)
 }
 return [rim,fill]

}
function phaseImages(png,api){
 const width=png.readUInt32BE(16),height=png.readUInt32BE(20)
 if(width*height>16777216)throw Error('Phase effects support up to 16 megapixels.')
 if(!api?.createFromBuffer)throw Error('Use the desktop exporter for phase glow textures.')
 const decoded=api.createFromBuffer(png)
 if(decoded.isEmpty())throw Error('Cannot read the phase sprite.')
 return masks(decoded.toBitmap(),width,height).map(bitmap=>{
  const result=api.createFromBitmap(bitmap,{width,height}).toPNG()
  if(result.length<33||result.readUInt32BE(16)!==width||result.readUInt32BE(20)!==height)throw Error('Phase glow generation failed.')
  return result
 })
}
module.exports={masks,phaseImages}

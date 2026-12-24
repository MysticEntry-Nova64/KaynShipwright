// Diagnostic adapter for stock skins only. Skip comments and strings.
function decimals(text){
 return text.replace(/"(?:\\.|[^"\\])*"|#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\/|([:\[,]\s*)(-?)\.(?=\d)|([:\[,]\s*)(SYNERGY|CIVILIAN)(?=\s*[,}\]])/g,(m,lead,sign,prefix,value)=>prefix?prefix+JSON.stringify(value):lead?lead+sign+'0.':m)
}
module.exports={decimals}
if(require.main===module){
 const a=require('node:assert/strict')
 a.equal(decimals('{"a":.8,"b":[-.3, .7],"c":"x: .6"} # :.2'),'{"a":0.8,"b":[-0.3, 0.7],"c":"x: .6"} # :.2')
 a.equal(decimals('/* :.9 */ [1.1,2.4]'),'/* :.9 */ [1.1,2.4]')
}
if(require.main===module)require('node:assert/strict').equal(decimals('[CIVILIAN,"x:SYNERGY",OTHER]'),'["CIVILIAN","x:SYNERGY",OTHER]')

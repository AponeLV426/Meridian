const path=require('node:path');
const sources=['recipe','fields','terrain','surface','cities','weather','gas','rings','exotic','structures','terraform','batch','engine','files','integration','stellar','plasma','star-files'];
for(const name of sources) {
  const file=path.resolve(__dirname,'../src/'+name+'.js');
  require(file);
}
module.exports=Object.assign(globalThis.Meridian,{sources});

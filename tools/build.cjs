'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const M=require('./load.cjs');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,'src',f),'utf8');
const core=M.sources.map(f=>read(f+'.js')).join('\n');
const sample=path.join(root,'examples','Seabright');
function unpack(name){
  const png=fs.readFileSync(path.join(sample,'Textures',name+'.png'));
  const stride=2048*(name==='day'?3:1),channels=stride/2048;
  const raw=zlib.inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  const bytes=Buffer.alloc(stride*1024);
  for(let y=0;y<1024;y++){
    const start=(stride+1)*y;
    if(raw[start]!==1)throw Error('Re-export starter with tools/export.cjs first');
    for(let i=0;i<stride;i++)bytes[y*stride+i]=raw[start+1+i]+(i<channels?0:bytes[y*stride+i-channels]);
  }
  return bytes;
}
const sampleRecipe=JSON.parse(fs.readFileSync(path.join(sample,'recipe.json')));
if(JSON.stringify(sampleRecipe)!==JSON.stringify(M.defaults))throw Error('Sample recipe differs from defaults');
const starter=zlib.deflateSync(Buffer.concat(M.mapNames.map(unpack))).toString('base64');
const scripts=['worker','objects','prominences','star-render','render','controls','star-controls','review','animation','gallery','timeline','charts','app'].map(f=>read(f+'.js')).join('\n');
new (require('node:vm').Script)(core+'\n'+scripts,{filename:'Meridian.js'});
// Embed the same licence in the portable file and the source distribution.
function licenceHTML(){
  const text=fs.readFileSync(path.join(root,'LICENSE'),'utf8').trim().replace(/\r\n/g,'\n');
  return text.split('\n\n').slice(1).map(block=>{
    const tag=block.length<30?'h3':'p';
    return '<'+tag+'>'+block.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</'+tag+'>';
  }).join('\n');
}
const src=read('index.html').replace('/*LICENCE*/',licenceHTML).replace('/*STYLE*/',()=>read('theme.css'))
  .replace('/*CORE*/',()=>core).replace('/*SHADER*/',()=>read('globe.frag'))
  .replace('/*STAR_SHADER*/',()=>read('star.frag'))
  .replace('/*STARTER*/',()=>starter).replace('/*APP*/',()=>scripts);
const output=path.resolve(root,process.argv[2]||'Meridian.html');
fs.writeFileSync(output,src);
console.log(path.basename(output),Math.round(src.length/1024)+' KiB');

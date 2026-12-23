'use strict';
// Runs with Node alone.
const assert=require('node:assert/strict'),zlib=require('node:zlib'),fs=require('node:fs'),path=require('node:path');
const M=require('./load.cjs'),base=M.starDefaults;
const read=bytes=>JSON.parse(new TextDecoder().decode(bytes));
const digest=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
function unpack(bytes,w,c){
  const buf=Buffer.from(bytes),h=w/2;
  assert.equal(buf.readUInt32BE(16),w);assert.equal(buf.readUInt32BE(20),h);assert.equal(buf[24],8);
  assert.equal(buf[25],({1:0,3:2,4:6})[c]);
  const chunks=[];
  for(let i=8;i<buf.length;){
    const n=buf.readUInt32BE(i);
    if(buf.toString('ascii',i+4,i+8)==='IDAT')chunks.push(buf.subarray(i+8,i+8+n));
    i+=n+12;
  }
  const stride=w*c,out=new Uint8Array(stride*h),raw=zlib.inflateSync(Buffer.concat(chunks));
  assert.equal(raw.length,h*(stride+1));
  for(let y=0;y<h;y++){
    const start=y*(stride+1);assert.equal(raw[start],1);
    for(let i=0;i<stride;i++)out[y*stride+i]=raw[start+1+i]+(i>=c?out[y*stride+i-c]:0);
  }
  return out;
}
function checkPacked(maps,bytes){
  const data=unpack(bytes,maps.width,4);
  for(const [i,name] of M.starMapNames.slice(1).entries()){
    const raw=maps[name],d=new Uint8Array(raw.length);
    for(let n=0;n<raw.length;n++)d[n]=data[n*4+i];
    assert.equal(digest(d),digest(raw),'Packed channel '+name);
  }
}
function checkExport(files,r,maps){
  const manifest=read(files['manifest.json']);
  assert.equal(manifest.format,'meridian.star-visual');assert.equal(manifest.textureId,r.textureId);
  assert.equal(manifest.width,2048);assert.equal(manifest.height,1024);
  assert.deepEqual(read(files['recipe.json']),r);
  assert.deepEqual(read(files[manifest.effects]).regions,M.starRegions(r));
  assert.deepEqual(manifest.textures,{emissive:'Textures/photosphere.png',data:'Packed/StarData.png'});
  assert.deepEqual(manifest.dataRGBA,M.starMapNames.slice(1));
  assert.equal(Object.keys(manifest.checksumsSHA256).length,Object.keys(files).length-1);
  for(const [name,sha] of Object.entries(manifest.checksumsSHA256)){
    assert.equal(digest(files[name]),sha,'Checksum '+name);
  }
  for(const key of M.starMapNames){
    const decoded=unpack(files['Textures/'+key+'.png'],2048,key==='photosphere'?3:1);
    assert.equal(digest(decoded),digest(maps[key]),key);
  }
  checkPacked(maps,files[manifest.textures.data]);
  if(r.companion!=='none'){
    const sub=Object.fromEntries(Object.entries(files).filter(([f])=>f.startsWith('Companion/')).map(([f,v])=>[f.slice(10),v]));
    const other=M.companionOf(r);
    assert.notEqual(other.textureId,r.textureId);assert.notEqual(other.seed,r.seed);
    assert.equal(manifest.orbit.radiusRatio,r.radiusRatio);
    checkExport(sub,other,maps.companion);
  }
}
function discontinuity(m,w){
  let typical=0,seam=0;
  for(let j=0;j<w/2;j++){
    const start=j*w;
    seam+=Math.abs(m[start]-m[start+w-1]);
    for(let k=1;k<w;k++)typical+=Math.abs(m[start+k]-m[start+k-1]);
  }
  return seam*(w-1)/Math.max(1,typical);
}
async function main(){
  const engine=M.engine(),samples=M.starSamples();
  const presets=Object.keys(M.starPresets);
  assert.equal(samples.length,presets.length+1);
  const hashes=new Set();
  for(const name of presets){
    const r=M.starPreset(name),other=structuredClone(r);
    assert.deepEqual(M.validateVisual(other),r);
    const m=engine.generate(r,256);
    hashes.add(digest(m.photosphere));
    for(const k of M.starMapNames)assert.equal(m[k].length,256*128*(k==='photosphere'?3:1));
    assert.equal(m.starspots.some(v=>v>0),r.spots>0);
    for(const k of ['convection','streamers']){
      assert(m[k].some(v=>v<65)&&m[k].some(v=>v>192));
      assert(discontinuity(m[k],256)<1.9,'Possible seam in '+name+' '+k);
    }
    for(const g of m.regions){
      assert(Math.abs(Math.hypot(...g.centre)-1)<1e-10);
      assert(Math.abs(Math.hypot(...g.tangent)-1)<1e-10);
      assert(Math.abs(g.centre.reduce((n,v,i)=>n+v*g.tangent[i],0))<1e-10);
    }
  }
  assert.equal(hashes.size,presets.length);
  for(const k of ['seed','activitySeed','companionSeed','period','tint','customColour','name','textureId','version','format','contrast']){
    const bad={...base};delete bad[k];assert.throws(()=>M.validateStar(bad));
  }
  for(const patch of [{seed:-1},{seed:2.2},{temperature:200000},{temperature:2000.9},{companion:'toString'},
      {preset:'constructor'},{radiusRatio:3},{customColour:1},{flow:Infinity},{spin:NaN},{exposure:null},{arcs:101},
      {binding:{}},{name:' '},{name:'a'.repeat(61)},{textureId:'../temp'},{tint:'#ff!fff'},{bad:0}]){
    assert.throws(()=>M.validateStar({...base,...patch}));
  }
  assert.throws(()=>M.validate(base));assert.throws(()=>M.validateStar(M.defaults));
  console.log('PASS  '+presets.length+' distinct stellar presets, map sizes, seams, 3D footpoints and recipe validation');
  const same=(a,b)=>digest(a)===digest(b),a=engine.generate(base,512);
  const verifyChange=(settings,keys)=>{
    const b=engine.generate({...base,...settings},512);
    for(const k of M.starMapNames)assert.equal(!same(a[k],b[k]),keys.includes(k),k+' '+JSON.stringify(settings));
  };
  verifyChange({seed:0},['photosphere','convection','activity','streamers']);
  verifyChange({activitySeed:0},['photosphere','starspots','activity']);
  verifyChange({spots:0},['photosphere','starspots']);
  verifyChange({activity:0},['photosphere','activity']);
  verifyChange({temperature:15000},['photosphere']);
  verifyChange({customColour:true,tint:'#00ff75'},['photosphere']);
  verifyChange({exposure:123,spin:11,roll:43,flow:1,beams:0,period:20,arcs:99,latitude:90,disc:37},[]);
  const repeat=M.engine().generate(base,512);
  for(const k of M.starMapNames)assert.equal(digest(a[k]),digest(repeat[k]));
  assert.deepEqual(repeat.regions,a.regions);
  assert.throws(()=>engine.generate(base,128));await assert.rejects(M.starFiles(base,a));
  console.log('PASS  Independent surface and magnetic seeds, repeatable masks, preview-only settings and full-resolution guard');
  const opts={count:100,seed:1,spread:100},pair=samples.at(-1),list=M.starVariants(pair,opts);
  assert.deepEqual(list,M.starVariants(pair,opts));
  assert.equal(new Set(list.map(r=>r.textureId)).size,100);
  assert.equal(new Set(list.map(M.starKey)).size,100);
  const fixed=M.starVariants(pair,{...opts,locks:['magnetic','colour','pair']});
  fixed.forEach((v,i)=>{
    for(const k of ['spots','activitySeed','activity','temperature','companionSeed','radiusRatio','phase'])assert.equal(v[k],pair[k]);
    for(const k of ['spin','seed','corona','reach','textureId','granules'])assert.equal(v[k],list[i][k]);
  });
  assert.throws(()=>M.starVariants(pair,{count:101}));
  const locked=M.starVariants(pair,{...opts,locks:['magnetic','plasma','pair','colour','outer','timing']});
  assert.equal(new Set(locked.map(M.starKey)).size,1);
  console.log('PASS  100 deterministic binary variations, independent locks, unique texture IDs and size limits');
  const system={name:'Alpha Centauri',kind:'gold',id:'alpha',primary:'Rigil Kentaurus',seed:-2147483648,
    companions:['Toliman','Proxima Centauri']};
  const originals=structuredClone(system);
  const trio=await M.chartStars(system,'test');
  assert.deepEqual(trio.map(r=>r.preset),['solar','orange','red']);
  assert.deepEqual(trio.map(r=>r.binding.bodyId),['primary','companion-1','companion-2']);
  assert.equal(new Set(trio.map(r=>r.textureId)).size,3);
  assert.deepEqual(await M.chartStars(system,'test'),trio);
  assert.notEqual((await M.chartStars(system,'another'))[0].textureId,trio[0].textureId);
  assert.deepEqual(await M.chartStars({...system,kind:'rogue'},'test'),[]);
  assert.equal(trio[0].binding.gameSeed,-2147483648);assert.equal(trio[0].seed,M.visualSeed(-2147483648));
  assert.deepEqual(system,originals);assert(!M.starVariants(trio[0])[0].binding);
  await assert.rejects(M.chartStars({...system,id:'../../temp'},'test'));
  for(const [kind,preset] of Object.entries(M.chartTypes)){
    const [item]=await M.chartStars({...system,kind},'test');assert.equal(item.preset,preset);
  }
  if(process.env.MERIDIAN_CHART){
    const real=JSON.parse(fs.readFileSync(path.resolve(process.env.MERIDIAN_CHART),'utf8'));
    const stars=(await Promise.all(real.systems.map(s=>M.chartStars(s,'full-chart')))).flat();
    assert.equal(stars.length,new Set(stars.map(r=>r.textureId)).size);
    assert.equal(stars.length,real.systems.reduce((n,s)=>n+(s.kind==='rogue'?0:1+(s.companions?.length||0)),0));
    console.log('PASS  '+real.systems.length+' chart systems, '+stars.length+' unique stars');
  }
  console.log('PASS  Primary colours, named companions, signed seeds, campaign isolation and sunless systems');
  if(!process.argv.includes('--quick')){
    const m=engine.generate(pair),files=await M.starFiles(pair,m);
    checkExport(files,pair,m);
    assert.equal(Object.keys(files).length,18);
    const reloaded=M.validateStar(read(files['recipe.json']));
    const fresh=M.engine().generate(reloaded,2048);
    for(const star of ['primary','companion'])for(const k of M.starMapNames){
      const x=star==='primary'?m:m.companion,y=star==='primary'?fresh:fresh.companion;
      assert.equal(digest(x[k]),digest(y[k]));
    }
    console.log('PASS  Binary 2048 × 1024 export, 10 decoded textures, both packed RGBA maps, both manifests and repeat generation');
  }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={checkExport,unpack};

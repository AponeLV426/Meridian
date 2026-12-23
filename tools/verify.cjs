'use strict';
// Standard library only. Compare decoded pixels even if PNG compression differs.
const {strict:assert}=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const zlib=require('node:zlib'),crypto=require('node:crypto'),M=require('./load.cjs');
const root=path.join(__dirname,'..','examples','Seabright');
function decode(png,w,c){
  const u32=k=>png.readUInt32BE(k);
  assert.equal(u32(16),w);assert.equal(u32(20),w/2);
  assert.equal(png[24],8);assert.equal(png[25],({1:0,3:2,4:6})[c]);
  const chunks=[];
  for(let i=8;i<png.length;i+=u32(i)+12)if(png.toString('ascii',i+4,i+8)==='IDAT')chunks.push(png.subarray(i+8,i+8+u32(i)));
  const raw=zlib.inflateSync(Buffer.concat(chunks)),stride=c*w;
  const pixels=Buffer.alloc(stride*w/2);
  for(let y=0;y<w/2;y++){
    const offset=y*(stride+1);assert.equal(raw[offset],1);
    for(let i=0;i<stride;i++)pixels[y*stride+i]=raw[offset+i+1]+(i>=c?pixels[y*stride+i-c]:0);
  }
  return pixels;
}
const equal=(a,b)=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(b);
function checkMaps(m,r){
  const n=m.width*m.width/2;
  for(const name of M.mapNames)assert.equal(m[name].length,name==='day'?n*3:n);
  if(!M.gas(r)){
    let wet=0,area=0;
    for(let j=0;j<m.width/2;j++){
      const weight=Math.sin((j+.5)*M.tau/m.width);
      for(let i=j*m.width;i<(j+1)*m.width;i++){
        if(m.land[i]!==255)assert.equal(m.cities[i],0);
        if(m.land[i]===0)assert.equal(m.height[i],0);
        wet+=weight*(1-m.land[i]/255);area+=weight;
      }
    }
    assert(Math.abs(100*wet/area-r.water)<.4,'Liquid area differs from target');
  }
  if(!r.water)assert(m.land.every(b=>b===255));
  if(!r.clouds)assert(m.clouds.every(b=>b===0));
  if(!r.settlement||M.moon(r))assert(m.cities.every(b=>b===0));
}
function changed(a,b,names){
  for(const k of M.mapNames)assert.equal(!equal(a[k],b[k]),names.includes(k),'Unexpected change or missing change: '+k);
}
async function main(){
  const engine=M.engine(),r=M.defaults;
  const m=engine.generate(r,512);
  changed(m,engine.generate({...r,weatherSeed:9001},512),['clouds']);
  changed(m,engine.generate({...r,clouds:0},512),['clouds']);
  changed(m,engine.generate({...r,warmth:17},512),['day']);
  changed(m,engine.generate({...r,settlement:0},512),['cities']);
  changed(m,engine.generate({...r,water:85},512),['day','height','land','cities']);
  changed(m,engine.generate({...r,cities:0,haze:0,rings:true,light:121,spin:11},512),[]);
  console.log('PASS  Layer isolation, weather-only regeneration and preview-only controls');
  for(const p of Object.keys(M.presets)){
    const recipe=M.preset(p),maps=engine.generate(recipe,512);
    checkMaps(maps,recipe);
    if(M.exotic(recipe)){
      assert(maps.emission.some(x=>x>0),p+' needs an independent glow mask');
      if(['crystal','shattered'].includes(p))assert(M.geometry(recipe,maps).items.length>0);
      if(p==='luminous'){
        assert(maps.emission.some((x,i)=>x>0&&maps.land[i]===0));
        assert(maps.emission.some((x,i)=>x>0&&maps.land[i]===255));
      }
      const replay=M.engine().generate(M.validate(JSON.parse(JSON.stringify(recipe))),512);
      changed(maps,replay,[]);
      assert(equal(maps.emission,replay.emission)&&equal(maps.reflect,replay.reflect));
    }
    if(M.gas(recipe)){
      const velocity=M.velocity(recipe,512);
      assert(velocity.some(x=>x<128)&&velocity.some(x=>x>128));
      assert(maps.vortices.some(x=>x>0));
      assert(M.velocity({...recipe,wind:0},512).every(x=>x===128));
    }
  }
  for(const water of [0,1,50,99,100]){const recipe={...r,water};checkMaps(engine.generate(recipe,256),recipe);}
  for(const s of M.options.style)for(const material of M.options.material){
    const rgba=M.ringStrip({...r,style:s,material});assert.equal(rgba.length,8192);
    assert(rgba.some((v,i)=>i%4===3&&v>0));
  }
  console.log('PASS  All presets, water coverage, quiet seas, coastal lighting, gas flow and 16 ring combinations');
  const plan=M.newPlan(r),stages=M.stages(plan);
  let prior;
  for(const stage of stages){
    for(const k of M.fixedKeys)assert.equal(stage[k],r[k]);
    const maps=engine.generate(stage,512);checkMaps(maps,stage);
    if(prior){
      assert(maps.land.every((val,i)=>val<=prior.land[i]));
      assert(maps.cities.every((v,i)=>v>=prior.cities[i]));
    }
    prior=maps;
  }
  assert(prior.cities.some(v=>v>0));
  for(const years of [101,243,501,4999]){
    const labels=M.stages({...plan,years}).map(v=>v.evolution.stage);
    assert.deepEqual(labels,M.milestones.map(m=>m[2]));
  }
  assert.throws(()=>M.validatePlan({...plan,at:1.04}));
  assert.throws(()=>M.validatePlan({...plan,years:0}));
  console.log('PASS  Eight exotic map replays, land and sea glow, crystal and debris geometry, six stable terrain stages and city growth');
  const batch=M.variants(r,{seed:725,count:100});
  assert.equal(new Set(batch.map(x=>x.textureId)).size,100);
  assert.deepEqual(batch,M.variants(r,{seed:725,count:100}));
  const locked=M.variants(r,{seed:725,count:100,locks:['terrain','rings']});
  locked.forEach((v,i)=>{
    for(const k of ['seed','scale','water','relief','ringSeed','tilt','roll'])assert.equal(v[k],r[k]);
    assert.equal(v.weatherSeed,batch[i].weatherSeed);
  });
  assert.throws(()=>M.validate({...r,textureId:'../wrong'}));assert.throws(()=>M.validate({...r,seed:-1}));
  assert.throws(()=>M.variants(r,{count:101}));
  console.log('PASS  100 deterministic batch recipes, unique IDs, lock independence and input validation');
  if(process.argv.includes('--quick'))return;
  const sample=M.validate(JSON.parse(fs.readFileSync(path.join(root,'recipe.json'))));
  assert.deepEqual(sample,r);
  const a=M.engine().generate(sample),b=M.engine().generate(sample);
  checkMaps(a,sample);
  const exportA=await M.files(sample,a),exportB=await M.files(sample,b);
  for(const k of [...M.mapNames.map(key=>'Textures/'+key+'.png'),'Packed/PlanetDay.png','Packed/PlanetData.png']){
    const channels=k.includes('Data')?4:k.toLowerCase().includes('day')?3:1;
    const px=decode(Buffer.from(exportA[k]),2048,channels);
    assert(px.equals(decode(Buffer.from(exportB[k]),2048,channels)),k+' differs on replay');
    assert(px.equals(decode(fs.readFileSync(path.join(root,k)),2048,channels)),k+' differs from example');
    console.log('PASS ',k,crypto.createHash('sha256').update(px).digest('hex'));
  }
  console.log('PASS  Two independent 2048 × 1024 exports match the delivered sample pixel for pixel');
}
main().catch(e=>{console.error(e);process.exitCode=1;});

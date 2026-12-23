'use strict';
(() => {
  const M=Meridian,encode=str=>new TextEncoder().encode(str);
  const table=Uint32Array.from({length:256},(_,n)=>{
    for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n>>>0;
  });
  function crc(data){
    let c=0xffffffff;
    for(let i=0;i<data.length;i++)c=table[(c^data[i])&255]^(c>>>8);
    return (c^0xffffffff)>>>0;
  }
  function concat(...parts){
    const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;
    for(const p of parts){out.set(p,at);at+=p.length;}
    return out;
  }
  const int=n=>Uint8Array.of(n>>>24,n>>>16,n>>>8,n);
  function chunk(name,data){
    const body=concat(encode(name),data);
    return concat(int(data.length),body,int(crc(body)));
  }
  async function compress(bytes){
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function png(w,h,data,c) {
    // Encode unassociated bytes directly. A browser canvas would erase RGB
    // under zero alpha in the packed data texture.
    if(data.length!==w*h*c||![1,3,4].includes(c))throw Error('Invalid PNG buffer');
    const stride=w*c,raw=new Uint8Array(data.length+h);
    for(let y=0;y<h;y++){
      const offset=y*(stride+1),start=y*stride;
      raw[offset]=1;
      for(let j=0;j<stride;j++)raw[offset+1+j]=data[start+j]-(j<c?0:data[start+j-c]);
    }
    return concat(Uint8Array.of(137,80,78,71,13,10,26,10),
      chunk('IHDR',concat(int(w),int(h),Uint8Array.of(8,c===1?0:c===3?2:6,0,0,0))),
      chunk('IDAT',await compress(raw)),chunk('IEND',new Uint8Array()));
  }
  // Already-compressed PNGs are stored as-is in a conventional UTF-8 ZIP.
  function archive(){
    const items=[],index=[];let offset=0;
    function write(path,bytes){
      const name=encode(path),header=new Uint8Array(30),v=new DataView(header.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,2048,true);
      v.setUint16(12,33,true);v.setUint32(14,crc(bytes),true);
      v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,name.length,true);
      const record=new Uint8Array(46),d=new DataView(record.buffer);
      d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);record.set(header.subarray(4),6);
      d.setUint32(42,offset,true);index.push(concat(record,name));
      items.push(header,name,new Blob([bytes]));offset+=header.length+name.length+bytes.length;
      if(offset>=0xffffffff)throw Error('ZIP is too large. Export fewer worlds together.');
    }
    function finish(){
      const end=new Uint8Array(22),v=new DataView(end.buffer);
      v.setUint32(0,0x06054b50,true);v.setUint16(8,index.length,true);v.setUint16(10,index.length,true);
      v.setUint32(12,index.reduce((n,a)=>n+a.length,0),true);v.setUint32(16,offset,true);
      return new Blob([...items,...index,end],{type:'application/zip'});
    }
    return {write,finish};
  }
  const json=data=>encode(JSON.stringify(data,null,2)+'\n');
  const slug=r=>(r.name.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'World')+'-'+r.textureId;
  const generatorVersion='3.0.0';
  async function sha256(bytes){
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function files(r,maps,revision={}) {
    revision={...r.binding,...revision};
    if(maps.width!==2048)throw Error('Planet export requires the full map set');
    const w=maps.width,h=w/2,out={'recipe.json':json(r)};
    for(const key of M.mapNames)out['Textures/'+key+'.png']=await png(w,h,maps[key],key==='day'?3:1);
    // Store colour separately from the four linear channels.
    out['Packed/PlanetDay.png']=out['Textures/day.png'];
    out['Packed/PlanetData.png']=await png(w,h,M.packed(maps),4);
    if(M.gas(r)){
      out['Extras/flow-base.png']=await png(w,h,maps.flowBase,3);
      out['Extras/bands.png']=await png(w,h,maps.bands,1);
      out['Extras/velocity.png']=await png(w,h,M.velocity(r,w),1);
      out['Extras/storms.png']=await png(w,h,maps.vortices,1);
      out['Extras/motion.json']=json(M.motion(r,maps));
    }else if(r.volcanism||r.liquid==='lava')out['Extras/heat.png']=await png(w,h,maps.heat,1);
    if(r.rings)out['Extras/rings.png']=await png(2048,1,M.ringStrip(r),4);
    if(maps.emission){
      out['Extras/emission.png']=await png(w,h,maps.emission,1);
      if(maps.reflect.some(x=>x))out['Extras/reflectivity.png']=await png(w,h,maps.reflect,1);
      const objects=M.geometry(r,maps);
      if(objects)out['Extras/geometry.json']=json(objects);
    }
    const checksums=Object.fromEntries(await Promise.all(Object.entries(out).map(async([path,bytes])=>[path,await sha256(bytes)])));
    const visualRevision=revision.visualRevision??1;
    out['manifest.json']=json({format:'meridian.planet-visual',version:1,generatorVersion,recipeVersion:r.version,
      campaignId:revision.campaignId??null,systemId:revision.systemId??null,bodyId:revision.bodyId??null,
      gameSeed:revision.gameSeed??null,textureId:r.textureId,name:r.name,
      visualRevision,parentRevision:revision.parentRevision??null,restoredFrom:revision.restoredFrom??null,
      preset:r.preset,fallbackKind:r.evolution?.habitat>.5?'temperate':M.kind(r),terrainSeed:r.seed,terrainScale:r.scale,relief:r.relief,
      terraformStage:r.evolution?.stage??null,terraformYear:r.evolution?.age??null,
      recipe:'recipe.json',textures:{day:'Packed/PlanetDay.png',data:'Packed/PlanetData.png'},
      atmosphere:{strength:r.haze/100,colour:r.tint,cloudDriftDegreesPerSecond:r.cloudSpeed},
      rings:r.rings?{style:r.style,material:r.material,tilt:r.tilt,roll:r.roll,inner:r.inner,outer:r.outer}:null,
      effects:M.exotic(r)?{colour:r.accent,power:r.power/100,coverage:r.extent/100,starlight:(r.starlight??100)/100}:null,
      checksumsSHA256:checksums,
      kind:M.kind(r),moon:M.moon(r),seed:r.seed,width:w,height:h,orientation:'north up, +Z at u=0, +X at u=0.25',
      dataRGBA:['height','land','cities','clouds'],colour:'day sRGB, data linear, straight alpha',
      note:'Use the day texture as sRGB. Treat the packed texture as linear data and preserve its alpha channel.'});
    return out;
  }
  Object.assign(M,{encode,compress,png,archive,json,slug,files,sha256,generatorVersion});
})();

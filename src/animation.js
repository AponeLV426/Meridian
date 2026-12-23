'use strict';
(() => {
  const M=Meridian,{$}=M;
  const u24=n=>Uint8Array.of(n,n>>>8,n>>>16);
  const u32=n=>Uint8Array.of(n,n>>>8,n>>>16,n>>>24);
  // Lossy frames are encoded by the local browser. Assemble whole, opaque
  // WebP frames with a fixed time step so slow GPUs do not drop frames.
  function chunk(name,...parts){
    const body=new Blob(parts);
    return new Blob([name,u32(body.size),body,body.size%2?Uint8Array.of(0):new Uint8Array()]);
  }
  async function animation(maps,r,mode,update,signal,plan){
    const size=512,frames=plan?151:mode==='spin'?300:240,step=plan?80:50;
    const c=document.createElement('canvas');c.width=size;c.height=size;
    const ctx=c.getContext('2d',{alpha:false});
    const parts=[chunk('VP8X',Uint8Array.of(2,0,0,0),u24(size-1),u24(size-1)),
      chunk('ANIM',Uint8Array.of(0,0,0,0,mode==='spin'?0:1,0))];
    const worker=plan?M.worker():null;
    signal.addEventListener('abort',()=>worker?.stop(),{once:true});
    try{for(let i=0;i<frames;i++){
      if(signal.aborted)throw new DOMException('Stopped','AbortError');
      const view=plan?{...M.epoch(plan,i/(frames-1)),spin:0}:mode==='spin'?{...r,longitude:r.longitude-360*i/frames,spin:0}:r;
      if(plan)maps=await worker.run(view,1024);
      const seconds=mode==='spin'?0:i*step/1000;
      const frame=M.preview(maps,view,size,seconds);
      ctx.fillStyle='#050b13';ctx.fillRect(0,0,size,size);ctx.drawImage(frame,0,0);
      if(plan){
        ctx.fillStyle='#91e8d6';ctx.font='600 15px Segoe UI';ctx.textAlign='left';
        ctx.fillText('YEAR '+view.evolution.age,18,31);
        ctx.textAlign='right';ctx.fillStyle='#c9d8e6';
        ctx.fillText(M.milestones.find(m=>m[2]===view.evolution.stage)[1],494,31);
        ctx.fillStyle='#203440';ctx.fillRect(18,490,476,3);ctx.fillStyle='#72e4ce';ctx.fillRect(18,490,476*i/(frames-1),3);
      }
      const blob=await new Promise(ok=>c.toBlob(ok,'image/webp',.88));
      if(blob?.type!=='image/webp')throw Error('Use Chrome or Edge to encode animated WebP.');
      const bytes=new Uint8Array(await blob.arrayBuffer());
      const data=new DataView(bytes.buffer);
      let bitstream;
      for(let pos=12;pos<bytes.length-7;){
        const tag=String.fromCharCode(...bytes.slice(pos,pos+4)),length=data.getUint32(pos+4,true);
        const end=pos+8+length+(length%2);
        if(tag==='VP8 '||tag==='VP8L'){bitstream=bytes.slice(pos,end);break;}
        pos=end;
      }
      if(!bitstream)throw Error('No WebP frame in the browser response.');
      parts.push(chunk('ANMF',new Uint8Array(6),u24(size-1),u24(size-1),u24(plan&&(i===0||i===frames-1)?1050:step),Uint8Array.of(2),bitstream));
      update?.(i+1,frames);
    }}finally{worker?.stop();}
    const body=new Blob(['WEBP',...parts]);
    return new Blob(['RIFF',u32(body.size),body],{type:'image/webp'});
  }
  async function saveMotion(app,plan=null){
    const r={...app.displayRecipe()},maps=app.maps,mode=plan?'terraform':$('motionMode').value;
    const dialog=$('progress'),stop=new AbortController();
    $('compare').close();
    dialog.querySelector('h2').textContent='Rendering animation';
    $('job').textContent='Preparing frames';
    $('jobHint').textContent=plan?'512 × 512 · Terraforming time-lapse · WebP':'512 × 512 · 20 fps · Animated WebP';
    $('bar').value=0;
    $('cancel').onclick=()=>stop.abort();
    dialog.oncancel=e=>{e.preventDefault();stop.abort();};
    dialog.showModal();
    try{
      const data=await animation(maps,r,mode,(i,n)=>{
        $('job').textContent=r.name+' · Frame '+i+' of '+n;
        $('bar').max=n;$('bar').value=i;
      },stop.signal,plan);
      if(!stop.signal.aborted)M.save(data,M.slug(r)+'-'+mode+'.webp');
    }catch(error){if(!stop.signal.aborted)app.toast(error.message);}
    finally{dialog.close();dialog.querySelector('h2').textContent='Exporting planet maps';}
  }
  Object.assign(M,{animation,saveMotion});
})();

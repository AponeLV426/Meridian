'use strict';
function startWorker(){
  const engine=Meridian.engine();
  onmessage=async({data})=>{
    const {id,r,w,task,revision}=data;
    try{
      const maps=engine.generate(r,w,stage=>postMessage({id,stage}));
      if(task==='export'){
        postMessage({id,stage:'Packing PNGs'});
        const files=await Meridian.visualFiles(r,maps,revision);
        const buffers=new Set(Object.values(files).map(b=>b.buffer));
        postMessage({id,files},Array.from(buffers));
      }else{
        // Keep cached arrays in the worker when editing the same world.
        postMessage({id,maps});
      }
    }catch(error){postMessage({id,error:error.message});}
  };
}
(() => {
  let workerURL;
  function worker(){
    workerURL??=URL.createObjectURL(new Blob([document.querySelector('#generator').textContent,
      '\n('+startWorker.toString()+')();'],{type:'text/javascript'}));
    const thread=new Worker(workerURL);
    let resolve,reject,stage,id=0;
    thread.onmessage=({data})=>{
      if(id!==data.id)return;
      if(data.stage){stage?.(data.stage);return;}
      if(data.error)reject(Error(data.error));else resolve(data.files||data.maps);
    };
    thread.onerror=e=>reject(Error(e.message));
    function run(r,w,task='preview',progress,revision){
      reject?.(new DOMException('Superseded','AbortError'));
      return new Promise((ok,fail)=>{
        resolve=ok;reject=fail;stage=progress;
        thread.postMessage({id:++id,r,w,task,revision});
      });
    }
    function stop(){thread.terminate();reject?.(new DOMException('Stopped','AbortError'));}
    return {run,stop};
  }
  async function starter(){
    const b64=document.getElementById('starter').textContent.trim();
    const raw=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
    const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'));
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    const m={width:2048,heat:new Uint8Array(2048*1024)};
    let offset=0;
    for(const name of Meridian.mapNames){
      const size=m.heat.length*(name==='day'?3:1);
      m[name]=bytes.subarray(offset,offset+size);
      offset+=size;
    }
    if(bytes.length!==offset)throw Error('Starter maps are incomplete');
    return m;
  }
  Object.assign(Meridian,{worker,starter});
})();

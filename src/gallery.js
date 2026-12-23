'use strict';
(() => {
  const M=Meridian,{$}=M;
  const concurrency=()=>Math.min(4,Math.max(1,Math.floor((navigator.hardwareConcurrency||4)/3)));
  function gallery(app){
    let source,worlds=[],chosen=new Set(),threads=[],revision=0,edit=-1;
    const sessions=new Map();
    let redraw=false,star=false;
    const lockValues=()=>[...$('locks').querySelectorAll('input:checked')].map(e=>e.value);
    function swapMode(next){
      sessions.set(star,{source,worlds,chosen,edit,count:$('count').value,spread:$('spread').value,
        batchSeed:$('batchSeed').value,locks:lockValues(),help:$('batchHelp').textContent});
      revision++;threads.forEach(t=>t.stop());threads=[];
      star=next;
      const state=sessions.get(star);
      source=state?.source;worlds=state?.worlds||[];chosen=state?.chosen||new Set();edit=state?.edit??-1;
      $('count').value=state?.count??8;$('batchSeed').value=state?.batchSeed??19031;
      $('spread').value=state?.spread??25;$('spread').oninput({target:$('spread')});
      $('countLabel').textContent=document.querySelector('.gallery h1').textContent=star?'Stars':'Worlds';
      $('locks').replaceChildren();$('cards').replaceChildren();
      if(source){lockUI(state.locks);$('batchHelp').textContent=state.help;}
      redraw=!!source;
    }
    const selection=()=>worlds.filter((_,i)=>chosen.has(i));
    function status(){
      $('selectedCount').textContent=chosen.size+' of '+worlds.length+' selected';
      const linked=worlds.length&&worlds.every(r=>r.binding?.systemId&&r.binding.systemId===worlds[0].binding?.systemId);
      $('saveJob').hidden=star||!linked;$('saveJob').disabled=!chosen.size;
      if(linked)$('selectedCount').textContent+=' · '+worlds[0].binding.systemId;
      $('export').disabled=!chosen.size;$('saveBatch').disabled=!chosen.size;
      for(const [i,card] of [...$('cards').children].entries()){
        card.classList.toggle('picked',chosen.has(i));
        card.querySelector('input').checked=chosen.has(i);
      }
    }
    function page(batch){
      if(app.inPlan)app.timeline.leave(false);
      app.batch=batch;
      $('studio').classList.toggle('selected',!batch&&!star);
      $('stellar').classList.toggle('selected',!batch&&star);
      $('batch').classList.toggle('selected',batch);
      $('editor').hidden=batch;$('batchPage').hidden=!batch;
      $('save').hidden=batch;
      $('export').innerHTML=M.icon('download')+(batch?'Export selected':'Export maps');
      if(!batch)$('export').disabled=false;
      window.scrollTo(0,0);
    }
    function studio(){page(false);}
    function paintCard(i,r,maps){
      const card=$('cards').children[i];
      if(worlds[i]!==r||!card)return;
      const ctx=card.querySelector('canvas').getContext('2d');
      ctx.clearRect(0,0,336,336);ctx.drawImage(M.preview(maps,r,336),0,0);
      if(i===0&&source&&M.keyOf(source)===M.keyOf(r)){
        const base=$('original').getContext('2d');base.clearRect(0,0,104,104);
        base.drawImage(ctx.canvas,0,0,104,104);
      }
      card.classList.remove('pending');
    }
    async function applyEdit(i){
      const r=worlds[i]={...app.r},card=$('cards').children[i];
      card.querySelector('p').textContent=r.name;
      card.querySelector('small').textContent=M.labelOf(r)+' · '+r.seed;
      card.querySelector('input').setAttribute('aria-label','Select '+r.name);
      if(app.lastKey===M.keyOf(r)&&app.maps)return paintCard(i,r,app.maps);
      card.classList.add('pending');
      const worker=M.worker();threads.push(worker);
      try{paintCard(i,r,await worker.run(r,512));}
      catch(e){if(e.name!=='AbortError')app.toast(e.message);}
      finally{worker.stop();}
    }
    function lockUI(prev=lockValues()){
      const keys=star?[['plasma','Convection & contrast'],['colour','Colour'],['magnetic','Spots & active regions'],
        ['outer','Corona, loops & beams'],['timing','Motion & pulse']]:M.gas(source)?[['terrain','Bands & storms'],['weather','Atmosphere & shear']]:
        [['terrain','Terrain & sea level'],['climate','Climate & ice'],['weather','Clouds & atmosphere']];
      if(star){
        if(source.companion!=='none')keys.push(['pair','Companion & orbit']);
      }else{
        if(!M.gas(source)&&!M.moon(source)&&source.settlement)keys.push(['cities','Settlements']);
        if(source.rings)keys.push(['rings','Rings']);
        if(M.exotic(source))keys.push(['features',M.traits[source.preset][0]]);
      }
      $('locks').replaceChildren();
      for(const [k,text] of keys){
        const label=document.createElement('label'),input=document.createElement('input');
        input.type='checkbox';input.value=k;input.checked=prev.includes(k);
        label.append(input,text);$('locks').append(label);
      }
      $('batchHelp').textContent='Unlocked seeds change even at 0% variation. Higher values also vary the sliders.';
      $('baseName').textContent=source.name;$('baseKind').textContent=M.labelOf(source)+' · '+source.seed;
      const ctx=$('original').getContext('2d');ctx.clearRect(0,0,104,104);
      if(app.maps&&M.keyOf(source)===app.lastKey)ctx.drawImage(M.preview(app.maps,source,104),0,0);
    }
    function render(list,selected){
      redraw=false;
      const id=++revision;
      threads.forEach(t=>t.stop());threads=[];
      worlds=list;chosen=selected||new Set(list.map((_,i)=>i));
      $('cards').replaceChildren();
      list.forEach((r,i)=>{
        const card=document.createElement('article');
        card.className='card pending';
        card.innerHTML='<canvas width="336" height="336"></canvas><input type="checkbox"><footer><div><p></p><small></small></div><button>Edit</button></footer>';
        card.querySelector('p').textContent=r.name;
        card.querySelector('small').textContent=M.labelOf(r)+' · '+r.seed;
        const checkbox=card.querySelector('input');checkbox.setAttribute('aria-label','Select '+r.name);
        checkbox.onchange=()=>{if(checkbox.checked)chosen.add(i);else chosen.delete(i);status();};
        card.querySelector('canvas').onclick=()=>checkbox.click();
        card.querySelector('button').onclick=()=>{edit=i;studio();app.load(worlds[i]);};
        $('cards').append(card);
      });
      status();
      let next=0;
      async function lane(){
        const t=M.worker();threads.push(t);
        try{
          while(id===revision&&next<list.length){
            const i=next++,r=list[i],card=$('cards').children[i];
            const maps=await t.run(r,512);
            if(id!==revision)return;
            paintCard(i,r,maps);
          }
        }catch(e){if(e.name!=='AbortError')app.toast(e.message);}
        finally{t.stop();}
      }
      for(let j=0;j<Math.min(concurrency(),list.length);j++)lane();
    }
    function generate(){
      try{
        const count=+$('count').value,spread=+$('spread').value,seed=+$('batchSeed').value;
        const locks=[...$('locks').querySelectorAll('input:checked')].map(e=>e.value);
        const recipes=(star?M.starVariants:M.variants)(source,{count,seed,spread,locks});
        render(recipes);
        if(new Set(recipes.map(M.keyOf)).size===1&&count>1)
          app.toast('These '+(star?'stars':'worlds')+' share the same maps. Unlock more groups to vary them.');
      }catch(e){app.toast(e.message);}
    }
    function importBatch(list){
      if(M.isStar(list[0])!==star)app.showEditor(M.isStar(list[0]));
      edit=-1;source={...list[0]};page(true);lockUI();$('count').value=list.length;render(list);
    }
    $('batch').onclick=()=>{
      if(app.batch)return;
      page(true);
      if(!source){
        source={...app.r};lockUI();generate();
      }else{
        if(redraw)render(worlds,chosen);
        status();
        if(edit>=0&&worlds[edit]?.textureId===app.r.textureId){
          if(JSON.stringify(worlds[edit])!==JSON.stringify(app.r)){
            applyEdit(edit);app.toast('Updated '+app.r.name+' in this batch.');
          }
        }else if(JSON.stringify(source)!==JSON.stringify(app.r)){
          edit=-1;
          source={...app.r};lockUI();
          $('batchHelp').textContent='Your previous selection is still here. Generate a batch to replace it using the current '+(star?'star.':'world.');
        }
      }
    };
    $('spread').oninput=e=>{$('spreadText').textContent=e.target.value+'%';M.paint(e.target);};
    M.paint($('spread'));
    $('rollBatch').onclick=()=>{$('batchSeed').value=M.die();};
    $('generate').onclick=()=>{edit=-1;generate();};
    $('selectAll').onclick=()=>{chosen=new Set(worlds.map((_,i)=>i));status();};
    $('selectNone').onclick=()=>{chosen.clear();status();};
    $('saveBatch').onclick=()=>M.save(new Blob([M.json(selection())],{type:'application/json'}),star?'Meridian-stars.json':'Meridian-recipes.json');
    $('saveJob').onclick=async()=>{
      const job=await M.systemJob(selection());
      if(!job)return app.toast('Select planets from one chart and system.');
      M.save(new Blob([M.json(job)],{type:'application/json'}),job.systemId+'-visuals.json');
    };
    return {selection,studio,importBatch,swapMode};
  }
  async function exportWorlds(app,input,plan=null){
    if(!input.length)return;
    const list=input.map(M.validateVisual),dialog=$('progress'),bar=$('bar'),threads=[];
    const stellar=M.isStar(list[0]);
    let next=0,done=0,stopped=false;
    const zip=M.archive();
    function cancel(){
      stopped=true;threads.forEach(t=>t.stop());
    }
    $('cancel').onclick=cancel;
    dialog.oncancel=e=>{e.preventDefault();cancel();};
    bar.max=list.length;bar.value=0;
    $('job').textContent='Preparing maps';
    dialog.querySelector('h2').textContent=stellar?'Exporting stellar maps':'Exporting planet maps';
    $('jobHint').textContent=stellar?list.length+' stellar recipe'+(list.length===1?'':'s')+' · 2048 × 1024 · Maps, magnetic data and effects per star':
      list.length+' world'+(list.length===1?'':'s')+' · 2048 × 1024 · Five maps, packed pair and recipe per world';
    dialog.showModal();
    const names=new Set();
    function add(i,files){
      const r=list[i];
      let folder=plan?String(i+1).padStart(2,'0')+'-'+r.evolution.stage+'-'+r.evolution.age:M.slug(r);
      while(names.has(folder.toLowerCase()))folder+='-'+(i+1);
      names.add(folder.toLowerCase());
      for(const [name,bytes] of Object.entries(files))zip.write(folder+'/'+name,bytes);
      bar.value=++done;
    }
    async function lane(){
      const thread=M.worker();threads.push(thread);
      while(next<list.length&&!stopped){
        const i=next++,r=list[i];
        const revision=plan?{visualRevision:i+1,parentRevision:i||null}:undefined;
        const report=stage=>{$('job').textContent=done+' / '+list.length+' complete · '+r.name+' · '+stage;};
        let files;
        if(app.maps?.width===2048&&M.keyOf(r)===app.lastKey){
          report('Packing PNGs');files=await M.visualFiles(r,app.maps,revision);
        }else files=await thread.run(r,2048,'export',report,revision);
        if(stopped)return;
        add(i,files);
      }
    }
    try{
      const n=Math.min(list.length,concurrency(),stellar?2:3);
      if(list.length>1)zip.write('recipes.json',M.json(list));
      if(plan)zip.write('timeline.json',M.json(plan));
      else if(!stellar){
        const job=await M.systemJob(list);
        if(job)zip.write('system-visuals.json',M.json(job));
      }
      await Promise.all(Array.from({length:n},lane));
      if(!stopped){
        const name=stellar?(list.length===1?M.slug(list[0])+'-star.zip':'Meridian-'+list.length+'-stars.zip'):
          plan?M.slug(plan.base)+'-terraform.zip':list.length===1?M.slug(list[0])+'-maps.zip':'Meridian-'+list.length+'-worlds.zip';
        M.save(zip.finish(),name);
        app.toast('Export complete. Check your browser downloads.');
      }
    }catch(error){
      if(!stopped)app.toast('Export failed: '+error.message,7500);
    }finally{cancel();dialog.close();}
  }
  Object.assign(M,{gallery,exportWorlds});
})();

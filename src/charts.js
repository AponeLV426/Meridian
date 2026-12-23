'use strict';
(() => {
  const M=Meridian,{$}=M;
  function charts(app){
    const dialog=$('chart'),selector=$('chartSystem'),filter=$('chartFilter');
    let systems=[],stars=false,omitted=0;
    function choose(stellar){
      stars=stellar;
      $('chartStars').classList.toggle('selected',stars);$('chartPlanets').classList.toggle('selected',!stars);
      $('chartStars').setAttribute('aria-pressed',stars);$('chartPlanets').setAttribute('aria-pressed',!stars);
      $('chartNote').textContent=systems.length+' systems · '+(stars?
        'Each named companion gets a separate, editable preset. Sunless systems are skipped.':
        omitted+' belts or unsupported bodies skipped. Visuals use Meridian presets.');
      draw();
    }
    function draw(){
      const query=filter.value.toLowerCase().trim();
      selector.replaceChildren();let index=0;
      for(const s of systems){
        if(!query||s.name.toLowerCase().includes(query)||s.id.toLowerCase().includes(query)||stars&&s.names.includes(query)){
          const count=stars?s.starCount:s.bodies.length;
          const text=s.name+'   ·   '+(stars&&!count?'Sunless':count+(stars?' star':' planet')+(count===1?'':'s'));
          const opt=new Option(text,String(index));
          opt.disabled=!count;selector.add(opt);
        }
        index++;
      }
      const first=Array.from(selector.options).find(o=>!o.disabled);
      selector.selectedIndex=first?first.index:-1;
      $('importSystem').disabled=!first;
      $('chartStatus').textContent=first?'':stars?'No matching systems with stars.':'No matching systems with spherical bodies.';
    }
    async function importJob(data){
      const records=await M.systemRecipes(data);
      app.timeline.leave(false);app.gallery.importBatch(records.map(o=>o.recipe));
      $('batchHelp').textContent='These planets retain their chart IDs. Edit a card and return here to save it. Generating new variants replaces these links.';
    }
    async function pick(chart){
      if(chart.version!==1)throw Error('Choose a version 1 star chart.');
      const kinds=['rock','gas','arid','ice','temperate','ocean'];
      omitted=0;
      systems=chart.systems.map(s=>{
        if(!s||typeof s.id!=='string'||s.bodies!=null&&!Array.isArray(s.bodies))throw Error('Missing system data.');
        const all=s.bodies||[],bodies=all.filter(b=>kinds.includes(b?.kind));
        omitted+=all.length-bodies.length;
        const companions=Array.isArray(s.companions)?s.companions:[];
        const names=[s.primary,...companions].join(' ').toLowerCase();
        return {...s,name:String(s.name||s.id),bodies,starCount:s.kind==='rogue'?0:1+companions.length,names};
      });
      $('chartTitle').textContent=String(chart.title||'Star chart');
      const hash=await M.sha256(M.json([chart.title,chart.seed,chart.width,chart.height]));
      $('campaign').value='chart-'+hash.slice(0,14);
      filter.value='';choose(M.isStar(app.r));dialog.showModal();
    }
    $('chartPlanets').onclick=()=>choose(false);$('chartStars').onclick=()=>choose(true);
    $('cancelChart').onclick=()=>dialog.close();filter.oninput=draw;
    selector.ondblclick=()=>$('importSystem').click();
    $('importSystem').onclick=async()=>{
      try{
        const s=systems[+selector.value];if(!s||!(stars?s.starCount:s.bodies.length))throw Error('Choose a populated system.');
        const campaignId=M.validId($('campaign').value.trim());
        if(stars){
          const list=await M.chartStars(s,campaignId);
          app.timeline.leave(false);app.gallery.importBatch(list);
          $('batchHelp').textContent='Linked to '+s.name+'. '+(list.length>1?'Companion types are editable suggestions. ':'')+
            'Edit a card and return to Batch to keep the change. Generating variants removes the chart links.';
          dialog.close();return;
        }
        const bodies=s.bodies.map(b=>{
          const settings={rings:!!b.rings};
          if(b.kind!=='gas'&&b.cities!==undefined)settings.cities=b.cities;
          return {name:String(b.name||b.id).slice(0,60),bodyId:b.id,preset:b.kind,gameSeed:b.seed,settings};
        });
        await importJob({command:'generate_system_visuals',campaignId,systemId:s.id,bodies});
        dialog.close();
      }catch(e){$('chartStatus').textContent=e.message;}
    };
    return {pick,importJob};
  }
  Object.assign(Meridian,{charts});
})();

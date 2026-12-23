'use strict';
(() => {
  const M=Meridian,{$}=M;
  function timeline(app){
    let plan,original,savedKey,playing=false,wasSpinning,thumbs,timer,queue=0,clock=0;
    const label={water:'Ocean coverage',warmth:'Temperature',moisture:'Moisture',haze:'Atmosphere',clouds:'Cloud cover',settlement:'Settlement density'};
    $('goals').innerHTML=M.targetKeys.map(key=>`<div class="control range">
      <label for="goal-${key}">${label[key]}<output id="out-${key}"></output></label>
      <input type="range" id="goal-${key}" min="0" max="100"></div>`).join('');
    M.milestones.forEach(([at,title],i)=>{
      const b=document.createElement('button');b.id='epoch-'+i;
      b.innerHTML='<canvas width="188" height="188"></canvas><span>'+title+'</span><small></small>';
      $('epochs').append(b);
      b.onclick=()=>{stop();seek(at);};
    });
    function phase(){
      return M.milestones.reduce((best,[at],i)=>Math.abs(at-plan.at)<Math.abs(M.milestones[best][0]-plan.at)?i:best,0);
    }
    function sync(){
      const e=app.r.evolution;if(!app.inPlan||!e)return;
      $('timeSlider').max=plan.years;$('timeSlider').value=e.age;M.paint($('timeSlider'));
      $('yearLabel').textContent='Year '+e.age;$('endYear').textContent=plan.years+' yrs';
      $('kind').textContent=M.milestones.find(x=>x[2]===e.stage)[1];
      $('stat').textContent=Math.round(app.r.water)+'% liquid · '+Math.round(app.r.settlement)+'% settlement density';
      $('seedNote').textContent='Terrain '+app.r.seed+' · Same geography across all six stages';
      const index=phase();
      for(const [i,[at]] of M.milestones.entries()){
        const b=$('epoch-'+i);b.classList.toggle('chosen',index===i);
        b.querySelector('small').textContent='Year '+Math.round(at*plan.years);
      }
    }
    function camera(){
      if(app.inPlan)for(const k of ['longitude','latitude','light','elevation','name'])plan.base[k]=app.r[k];
    }
    function seek(at,quick=false){
      plan.at=M.clamp(at);
      app.displayEpoch(M.epoch(plan),quick);sync();
    }
    async function refresh(){
      clearTimeout(timer);
      const id=++queue;
      for(const el of $('epochs').children)el.classList.add('pending');
      timer=setTimeout(async()=>{
        if(id!==queue||!app.inPlan)return;
        thumbs?.stop();const worker=thumbs=M.worker();
        try{
          for(const [i,r] of M.stages(plan).entries()){
            const maps=await worker.run(r,512);
            if(id!==queue||!app.inPlan)return;
            const b=$('epoch-'+i),c=b.querySelector('canvas'),g=c.getContext('2d');
            g.clearRect(0,0,c.width,c.height);g.drawImage(M.preview(maps,r,c.width),0,0);
            b.classList.remove('pending');
          }
        }catch(e){if(e.name!=='AbortError')app.toast(e.message);}
        finally{worker.stop();if(worker===thumbs)thumbs=null;}
      },170);
    }
    function stop(){
      playing=false;clearTimeout(clock);
      $('runYears').innerHTML=M.icon('play');$('runYears').title='Play the timeline';
    }
    function setup(){
      $('origin').querySelector('[value="current"]').disabled=M.gas(plan.base);
      $('origin').value=plan.start;$('years').value=plan.years;
      for(const k of M.targetKeys){
        const el=$('goal-'+k);el.value=plan.target[k];M.paint(el);
        $('out-'+k).value=plan.target[k]+'%';
      }
      seek(plan.at);refresh();
    }
    function open(imported){
      if(M.isStar(app.r))app.showEditor(false);
      if(app.inPlan&&!imported)return;
      if(app.inPlan)leave(false);
      if(app.batch)app.gallery.studio();
      original={...app.r};wasSpinning=app.playing;
      const key=JSON.stringify(original);
      if(imported)plan=M.validatePlan(imported);
      else if(!plan||savedKey!==key)plan=M.newPlan(original);
      savedKey=key;
      app.inPlan=true;app.setPlay(false);app.time=0;app.zoom=1;
      app.flat.open('');$('inspector').hidden=$('tray').hidden=true;
      $('evolution').hidden=$('timeline').hidden=false;
      $('studio').classList.remove('selected');$('stellar').classList.remove('selected');$('terraform').classList.add('selected');
      $('save').innerHTML=M.icon('save')+'<span>Save timeline</span>';$('save').title='Save timeline';
      $('export').innerHTML=M.icon('download')+'Export stage';
      $('name').readOnly=true;$('rename').hidden=true;
      setup();
    }
    function leave(apply){
      if(!app.inPlan)return;
      stop();clearTimeout(timer);thumbs?.stop();queue++;
      const selected={...app.r};app.inPlan=false;
      $('inspector').hidden=$('tray').hidden=false;$('evolution').hidden=$('timeline').hidden=true;
      $('studio').classList.add('selected');$('terraform').classList.remove('selected');
      $('save').innerHTML=M.icon('save')+'<span>Save recipe</span>';$('save').title='Save recipe';
      $('export').innerHTML=M.icon('download')+'Export maps';
      $('name').readOnly=false;$('rename').hidden=false;
      app.setPlay(wasSpinning);app.load(apply?selected:original);
      if(apply)savedKey=JSON.stringify(selected);
    }
    $('terraform').onclick=()=>open();
    $('applyStage').onclick=()=>leave(true);
    $('undoPlan').onclick=()=>{stop();plan=M.newPlan(plan.base);setup();};
    $('origin').onchange=e=>{stop();plan.start=e.target.value;seek(0);refresh();};
    $('years').onchange=e=>{
      stop();const n=Number(e.target.value);
      plan.years=Number.isFinite(n)?Math.min(5000,Math.max(100,Math.round(n))):500;
      e.target.value=plan.years;seek(plan.at);refresh();
    };
    for(const k of M.targetKeys){
      const el=$('goal-'+k);
      el.oninput=()=>{stop();plan.target[k]=+el.value;M.paint(el);$('out-'+k).value=el.value+'%';seek(plan.at);refresh();};
    }
    $('timeSlider').oninput=e=>{stop();seek(+e.target.value/plan.years,true);};
    $('timeSlider').onchange=()=>seek(plan.at);
    $('runYears').onclick=()=>{
      if(playing){stop();seek(plan.at);return;}
      if(plan.at>.998)plan.at=0;
      app.setPlay(false);
      playing=true;$('runYears').innerHTML=M.icon('pause');$('runYears').title='Pause timeline';
      function tick(){
        if(!playing||!app.inPlan)return;
        if(!document.hidden&&!document.querySelector('dialog[open]')){
          const next=Math.min(1,plan.at+.01);seek(next,next<1);
          if(next>=1){stop();return;}
        }
        clock=setTimeout(tick,138);
      }
      tick();
    };
    $('exportSequence').onclick=()=>{stop();M.exportWorlds(app,M.stages(plan),M.validatePlan(plan));};
    $('movie').onclick=()=>{stop();M.saveMotion(app,M.validatePlan(plan));};
    function save(){
      M.save(new Blob([M.json(M.validatePlan(plan))],{type:'application/json'}),M.slug(plan.base)+'-timeline.json');
    }
    return {open,leave,save,camera,sync,stop};
  }
  Object.assign(Meridian,{timeline});
})();

'use strict';
(() => {
  const M=Meridian,{$,icon}=M;
  const names={granules:'Cell size',contrast:'Surface contrast',spots:'Starspots',activity:'Bright regions',
    corona:'Corona brightness',reach:'Corona reach',arcs:'Prominences',loopHeight:'Loop height',flow:'Plasma flow',
    spin:'Rotation',shear:'Differential rotation',pulse:'Pulse strength',period:'Pulse period',
    beams:'Polar beams',obliquity:'Magnetic tilt',disc:'Accretion disc',
    longitude:'Longitude',latitude:'Latitude',roll:'Axis tilt',radiusRatio:'Companion radius',spacing:'Separation',
    inclination:'Orbit inclination',position:'Position angle',phase:'Starting phase',orbitSpeed:'Orbit speed'};
  const suffix=k=>['spin','orbitSpeed'].includes(k)?'°/s':['latitude','longitude','roll','inclination','position','phase','obliquity'].includes(k)?'°':
    ['radiusRatio','spacing'].includes(k)?' R':k==='period'?' s':'%';
  const spectrum=x=>Math.round((x<=610?1200+x*7800/610:9000+(x-610)*41000/390)/10)*10;
  const slider=t=>Math.round(t<=9000?(t-1200)*610/7800:610+(t-9000)*390/41000);
  function starSync(r){
    for(const input of $('fields').querySelectorAll('[data-key]')){
      const k=input.dataset.key;
      if(input.type==='checkbox')input.checked=r[k];
      else if(document.activeElement!==input||input.type!=='number')input.value=r[k];
      if(input.type==='range'){M.paint(input);$('o-'+k).value=r[k]+suffix(k);}
    }
    if($('spectrum'))$('spectrum').value=slider(r.temperature);
    $('sun').value=r.exposure;M.paint($('sun'));$('angle').textContent=r.exposure+'%';
    if(document.activeElement!==$('name'))$('name').value=r.name;
    M.fitName();
    $('kind').textContent=M.labelOf(r);
    $('stat').textContent=(r.customColour?'Custom colour':r.temperature.toLocaleString('en-GB')+' K')+
      (r.companion!=='none'?' · Binary':'');
  }
  function starControls(r,change){
    const container=$('fields'),previous=new Map([...container.querySelectorAll('details')].map(e=>[e.id,e.open]));
    const section=(id,symbol,label,inside,initial=false)=>`<details id="stellar-${id}" ${(previous.get('stellar-'+id)??initial)?'open':''}>
      <summary>${icon(symbol,18)}${label}<span class="chev">${icon('chev',16)}</span></summary><fieldset>${inside}</fieldset></details>`;
    const hint=s=>'<p class="hint">'+s+'</p>';
    const range=(k,step=1)=>{
      const [min,max]=M.starLimits[k]||[0,100];
      return `<div class="control range"><label for="f-${k}">${names[k]}<output id="o-${k}"></output></label>
        <input type="range" min="${min}" max="${max}" step="${step}" data-key="${k}" id="f-${k}"></div>`;
    };
    const types=Object.keys(M.starPresets).map(p=>'<option value="'+p+'">'+M.starLabel(p)+'</option>').join('');
    const dropdown=(key,label)=>`<div class="control"><label for="f-${key}">${label}</label><select id="f-${key}" data-key="${key}">${key==='companion'?'<option value="none">None</option>':''}${types}</select></div>`;
    const seed=(key,label)=>`<div class="control seedline"><label for="f-${key}">${label}</label><div class="row">
      <input id="f-${key}" data-key="${key}" type="number" step="1" min="0" max="2147483647">
      <button title="Randomize ${label.toLowerCase()}" aria-label="Randomize ${label.toLowerCase()}" data-roll="${key}">${icon('dice',18)}</button></div></div>`;
    let html='<fieldset class="choose">'+dropdown('preset','Star type')+seed('seed','Surface seed')+
      '<button id="newStar" title="Keep the settings and assign a fresh name, seeds and texture ID.">'+icon('plus')+'New star</button></fieldset>';
    if(r.binding)html+='<div class="binding"><span data-link-name></span><small data-link-id></small></div>';
    const colour=r.customColour?'<div class="control"><label>Surface colour<input type="color" data-key="tint" id="f-tint"></label></div>':
      `<div class="control temperature"><label for="f-temperature">Colour temperature <span><input id="f-temperature" data-key="temperature" type="number" min="1200" max="50000" step="1"> K</span></label>
      <input id="spectrum" class="spectrum" type="range" aria-label="Colour temperature spectrum" min="0" max="1000" step="1"></div>`;
    html+=section('surface','sun','Photosphere',colour+
      '<div class="control"><label>Custom colour<input id="f-customColour" type="checkbox" data-key="customColour"></label></div>'+
      range('granules')+range('contrast')+range('spots')+range('activity'),true);
    html+=section('flare','wind','Corona & flares',range('corona')+range('reach')+range('arcs')+range('loopHeight')+
      seed('activitySeed','Magnetic seed')+hint('Reroll the magnetic seed to move the active regions and loop footpoints together.'),true);
    html+=section('plasma','reset','Motion & pulses',range('spin',.1)+range('shear')+range('flow')+range('pulse')+range('period',.1)+
      hint('Set rotation to 0°/s to watch convection in place. The pulse period also sets the sweep of the polar beams.'));
    html+=section('outer','ring','Disc & beams',range('disc')+range('beams')+range('obliquity')+
      hint('Drag the star to see the disc from above. A magnetic tilt of 0° aligns the beams with the spin axis.'),!!(r.beams||r.disc));
    html+=section('pair','orbit','Binary companion',dropdown('companion','Companion type')+
      (r.companion==='none'?hint('Add a second star with its own seed and map set.'):
        seed('companionSeed','Companion seed')+range('radiusRatio',.01)+range('spacing',.1)+range('inclination')+
        range('position')+range('phase')+range('orbitSpeed',.1)+hint('R is the radius of the first star. Set inclination and phase to 90° for an eclipse, then reset the view to start at that phase.')));
    html+=section('view','target','View',range('roll')+range('longitude')+range('latitude')+
      hint('The slider below the star changes preview exposure. Drag to rotate, scroll to zoom, press Space to pause or F for a full preview.'));
    container.innerHTML=html;
    const type=$('f-preset'),row=document.createElement('div'),browse=document.createElement('button');
    type.before(row);row.className='row typePicker';
    browse.id='browseStars';browse.title='Browse the star library';browse.setAttribute('aria-label',browse.title);
    browse.innerHTML=icon('grid',19);browse.onclick=()=>change('browse',null,false);
    row.append(type,browse);
    if(r.binding){
      container.querySelector('[data-link-name]').textContent='Chart · '+r.binding.systemId;
      container.querySelector('[data-link-id]').textContent=r.binding.bodyId+' · Chart seed '+r.binding.gameSeed+
        (r.binding.bodyId.startsWith('companion-')?' · Editable companion type':'');
    }
    starSync(r);
    for(const input of container.querySelectorAll('[data-key]')){
      const k=input.dataset.key;
      const apply=commit=>{
        let v=input.type==='checkbox'?input.checked:input.value;
        if(typeof r[k]==='number'){
          if(input.value===''||!Number.isFinite(+v)){input.value=r[k];return;}
          v=Math.max(+input.min,Math.min(+input.max,+v));
          if(input.type==='number'){v=Math.round(v);input.value=v;}
        }
        change(k,v,commit);
      };
      if(['range','color'].includes(input.type))input.oninput=()=>apply(false);
      input.onchange=()=>apply(true);
      if(input.type==='number')input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
    }
    if($('spectrum')){
      $('spectrum').oninput=e=>change('temperature',spectrum(+e.target.value),false);
      $('spectrum').onchange=e=>change('temperature',spectrum(+e.target.value),true);
    }
    for(const btn of container.querySelectorAll('[data-roll]'))btn.onclick=()=>change(btn.dataset.roll,M.die(),true);
    $('newStar').onclick=()=>change('newStar',null,true);
  }
  function starLibrary(app){
    const dialog=$('starLibrary'),list=M.starSamples(),grid=$('starExamples');
    let running=false;
    $('closeLibrary').onclick=()=>dialog.close();
    $('allStars').onclick=()=>{dialog.close();app.gallery.importBatch(list.map(r=>({...r})));};
    for(const r of list){
      const card=document.createElement('button');
      card.className='sample pending';
      card.innerHTML='<canvas width="250" height="250"></canvas><span></span>';
      card.querySelector('span').textContent=r.companion==='none'?M.starLabel(r.preset):'Eclipsing binary';
      card.title='Open '+r.name;
      card.onclick=()=>{dialog.close();app.load({...r});$('fields').scrollTop=0;};
      grid.append(card);
    }
    return async function browse(){
      dialog.showModal();
      if(running||!grid.querySelector('.pending'))return;
      running=true;let next=0;
      async function lane(){
        const worker=M.worker();
        try{
          while(dialog.open&&next<list.length){
            const i=next++,card=grid.children[i];
            if(!card.classList.contains('pending'))continue;
            const maps=await worker.run(list[i],512);
            const c=card.querySelector('canvas');
            c.getContext('2d').drawImage(M.preview(maps,list[i],c.width),0,0);
            card.classList.remove('pending');
          }
        }catch(e){app.toast(e.message);}
        finally{worker.stop();}
      }
      try{await Promise.all([lane(),lane()]);}
      finally{running=false;}
    };
  }
  Object.assign(M,{starControls,starSync,starLibrary});
})();

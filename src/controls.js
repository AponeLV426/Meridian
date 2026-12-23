'use strict';
(() => {
  const M=Meridian;
  const paths={
    globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
    grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    folder:'M2 19V5q0-1 1-1h6l2 3h9q1 0 1 1v2 M2 19l3-9h18l-3 10H3z',
    save:'M4 3h13l4 4v14H3V3z M8 3v6h8V3M7 21v-8h10v8',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    undo:'m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12h-2',
    redo:'m16 4 5 5-5 5M21 9H10a6 6 0 0 0 0 12h2',
    reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
    edit:'m15 5 4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',
    target:'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    plus:'M4 12h16M12 4v16',minus:'M4 12h16',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    pause:'M8 5h2v14H8z M15 5h2v14h-2z',play:'M6 4v16l13-8z',
    sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2m0-16-2 2M6 18l-2 2',
    camera:'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    inspect:'M2 5h20v14H2z M12 5v14 M5 9h4m6 0h4',
    close:'M5 5l14 14M19 5 5 19',
    dice:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M7 7h.6m4.1 5h.6m4.1 5h.6M7 17h.6M16.4 7h.6',
    terrain:'m2 19 7-14 5 9 3-5 5 10zM6 11l3 2 3-2',
    weather:'M6 19a4 4 0 0 1-.7-8 7 7 0 0 1 13.5-.4A4.3 4.3 0 0 1 18 19z',
    cities:'M2 21h20M4 21V9h6v12m0 0V3h10v18M7 12v1m0 3v1m6-10h1m2 0h1m-4 4h1m2 0h1m-4 4h1m2 0h1',
    ring:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M4 13c-11 13 27-9 15-6',
    chev:'m6 9 6 6 6-6',open:'M6 18 18 6M7 6h11v11',
    wind:'M2 8h11a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3',
    orbit:'M19 12a7 7 0 1 1-7-7m1 7 7-7M15 5h5v5'
  };
  function icon(name,size=17){
    return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='dice'?2.15:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
  }
  function decorate(){
    document.querySelectorAll('[data-i]').forEach(el=>{
      el.insertAdjacentHTML('afterbegin',icon(el.dataset.i));
      if(el.title && !el.textContent.trim())el.setAttribute('aria-label',el.title);
    });
  }
  const $=id=>document.getElementById(id);
  const title=s=>s[0].toUpperCase()+s.slice(1);
  function paint(input) {
    input.style.setProperty('--fill',100*(input.value-input.min)/((+input.max||100)-input.min)+'%');
  }
  function die(){return crypto.getRandomValues(new Uint32Array(1))[0]>>>1;}
  function keyOf(r){
    if(M.isStar(r))return M.starKey(r);
    return ['preset','seed','weatherSeed','citySeed','scale','water','relief','liquid','warmth','moisture','ice',
      'crust','craters','volcanism','clouds','settlement','bands','gasPalette','storms','extent','power','accent'].map(k=>r[k]).join()+JSON.stringify(r.evolution||null);
  }
  const names={water:'Liquid coverage',warmth:'Temperature',moisture:'Moisture',scale:'Continent size',
    relief:'Terrain relief',ice:'Polar ice',crust:'Ice crust',craters:'Impacts',volcanism:'Lava fissures',
    settlement:'Settlement density',cities:'Lights in preview',clouds:'Cloud cover',haze:'Atmosphere',cloudSpeed:'Cloud drift',
    bands:'Band count',wind:'Jet speed',shear:'Wind shear',storms:'Storm strength',opacity:'Ring opacity',
    inner:'Inner radius',outer:'Outer radius',tilt:'Ring tilt',roll:'Position angle',spin:'Planet spin',elevation:'Sun elevation',
    longitude:'Longitude',latitude:'Latitude',debris:'Orbiting debris',starlight:'Starlight'};
  const suffix=k=>['wind','spin','cloudSpeed'].includes(k)?'°/s':['tilt','roll','elevation','latitude','longitude'].includes(k)?'°':
    ['inner','outer'].includes(k)?' R':['bands','cities'].includes(k)?'':'%';
  function controls(r,change){
    if(M.isStar(r))return M.starControls(r,change);
    const container=$('fields'),previous=new Map([...container.querySelectorAll('details')].map(e=>[e.id,e.open]));
    const gas=M.gas(r),moon=M.moon(r);
    const range=(key,step=1)=>{
      const [min,max]=M.limits[key]||[0,100];
      return `<div class="control range"><label for="f-${key}">${names[key]}<output id="o-${key}"></output></label>
        <input id="f-${key}" data-key="${key}" type="range" min="${min}" max="${max}" step="${step}"></div>`;
    };
    const dropdown=(key,label)=>`<div class="control"><label for="f-${key}">${label}</label>
      <select id="f-${key}" data-key="${key}">${M.options[key].map(v=>'<option value="'+v+'">'+(key==='preset'?M.presets[v][0]:title(v))+'</option>').join('')}</select></div>`;
    const seed=(key,label)=>`<div class="control seedline"><label for="f-${key}">${label}</label><div class="row">
      <input id="f-${key}" data-key="${key}" type="number" step="1" min="0" max="2147483647">
      <button title="Randomize ${label.toLowerCase()}" aria-label="Randomize ${label.toLowerCase()}" data-roll="${key}">${icon('dice',18)}</button></div></div>`;
    const section=(id,label,content,initial=false)=>`<details id="section-${id}" ${(previous.get('section-'+id)??initial)?'open':''}>
      <summary>${icon(id,18)}${label}<span class="chev">${icon('chev',16)}</span></summary><fieldset>${content}</fieldset></details>`;
    const hint=s=>'<p class="hint">'+s+'</p>';
    let html='<fieldset class="choose">'+dropdown('preset','World type')+seed('seed',gas?'Band seed':'Terrain seed')+
      '<button id="newWorld" type="button" title="New name, independent texture ID and new seeds. Keep slider settings.">'+icon('plus')+'New world</button></fieldset>';
    if(r.binding)html+='<div class="binding"><span data-link-name></span><small data-link-id></small></div>';
    if(M.exotic(r)){
      const [title,extent,power]=M.traits[r.preset];
      names.extent=extent;names.power=power;
      html+=section('orbit',title,range('extent')+range('power')+
        (r.preset==='rogue'?range('starlight'):'')+(r.preset==='shattered'?range('debris'):'')+
        '<div class="control"><label>Accent colour<input type="color" data-key="accent" id="f-accent"></label></div>',true);
    }
    if(gas){
      html+=section('wind','Gas dynamics',dropdown('gasPalette','Palette')+range('bands')+range('storms')+range('wind',.1)+range('shear')+
        range('spin',.1)+hint('Set planet spin to 0°/s to isolate the moving jets. Motion data is saved in Extras.'),true);
    }else{
      html+=section('terrain','Surface',range('scale')+range('water')+range('relief')+dropdown('liquid','Liquid')+
        (r.crust?range('crust'):'')+(r.craters?range('craters'):'')+(r.volcanism?range('volcanism'):''),true);
      html+=section('sun','Climate & geology',range('warmth')+range('moisture')+range('ice')+
        (!r.crust?range('crust'):'')+(!r.craters?range('craters'):'')+(!r.volcanism?range('volcanism'):''));
    }
    html+=section('weather',gas?'Atmosphere':'Clouds & atmosphere',
      (!gas?range('clouds')+range('cloudSpeed',.05)+seed('weatherSeed','Weather seed'):'')+
      range('haze')+'<div class="control"><label>Atmosphere tint<input type="color" data-key="tint" id="f-tint"></label></div>',r.preset==='titan');
    if(!gas&&!moon)html+=section('cities','City lights',range('settlement')+range('cities',.01)+seed('citySeed','Settlement seed')+
      hint('Density changes the map. Brightness changes the city lights in the preview.'));
    html+=section('ring','Rings','<div class="control"><label>Show rings<input type="checkbox" data-key="rings" id="f-rings"></label></div>'+
      (r.rings?dropdown('style','Structure')+dropdown('material','Composition')+range('inner',.01)+range('outer',.01)+range('opacity')+range('tilt')+range('roll')+seed('ringSeed','Ring seed')+
        hint('Radii use the planet radius as one unit. The rings and the equator share an axis.'):''));
    html+=section('target','View & lighting',(!gas?range('spin',.1):'')+range('elevation')+range('longitude')+range('latitude')+
      hint('Drag the globe to rotate. Scroll to zoom. Space pauses motion. F opens the full preview.'));
    container.innerHTML=html;
    if(r.binding){
      container.querySelector('[data-link-name]').textContent='Chart seed '+r.binding.gameSeed;
      container.querySelector('[data-link-id]').textContent=r.binding.bodyId;
    }
    sync(r);
    for(const input of container.querySelectorAll('[data-key]')){
      const key=input.dataset.key;
      const apply=commit=>{
        let val=input.type==='checkbox'?input.checked:input.value;
        if(typeof r[key]==='number'){
          if(input.value===''||!Number.isFinite(+val)){sync(r);return;}
          val=Math.max(+input.min,Math.min(+input.max,+val));
          if(input.type==='number')val=Math.round(val);
        }
        change(key,val,commit);
      };
      if(['range','color'].includes(input.type))input.oninput=()=>apply(false);
      input.onchange=()=>apply(true);
      if(input.type==='number')input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
    }
    for(const btn of container.querySelectorAll('[data-roll]'))btn.onclick=()=>change(btn.dataset.roll,die(),true);
    $('newWorld').onclick=()=>change('newWorld',null,true);
  }
  function sync(r){
    if(M.isStar(r))return M.starSync(r);
    if(!$('inspector').hidden)for(const el of $('fields').querySelectorAll('[data-key]')){
      const key=el.dataset.key;
      if(el.type==='checkbox')el.checked=r[key];
      else el.value=r[key];
      if(el.type==='range'){paint(el);$('o-'+key).textContent=r[key]+suffix(key);}
    }
    $('sun').value=r.light;paint($('sun'));$('angle').textContent=r.light+'°';
    if(document.activeElement!==$('name'))$('name').value=r.name;
    fitName();
    $('kind').textContent=M.presets[r.preset][0];
    $('stat').textContent=M.gas(r)?r.bands+' bands':r.water>0?r.water+'% '+r.liquid:'Dry surface';
  }
  function fitName(){
    const e=$('name'),ctx=document.createElement('canvas').getContext('2d');
    ctx.font=getComputedStyle(e).font;
    e.style.width=Math.max(45,ctx.measureText(e.value).width+6)+'px';
  }
  Object.assign(M,{$,icon,decorate,controls,sync,fitName,keyOf,die,paint});
})();

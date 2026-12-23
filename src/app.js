'use strict';
document.getElementById('showLicence').addEventListener('click',()=>document.getElementById('licence').showModal());
(async()=>{
  const M=Meridian,{$}=M;
  M.decorate();
  let toastTimer;
  function toast(text,ms=3800){
    $('toast').textContent=text;$('toast').hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,ms);
  }
  const app={r:{...M.defaults},maps:null,playing:!matchMedia('(prefers-reduced-motion: reduce)').matches,time:0,zoom:1,
    lastKey:'',batch:false,toast};
  let view;
  try{view=M.renderer($('globe'));}
  catch(e){toast(e.message,600000);console.error(e);return;}
  const flat=M.mapsUI(app),sessions=new Map();
  let history=[],future=[],saved={...app.r},frame=true,lastTime=0,turn=null;
  let proxy=M.worker(),full=M.worker(),delay,refine,request=0,runningFull=false;
  const starting=M.starter();
  let lit=false;
  const activeStar=()=>M.isStar(app.r)?app.r:sessions.get(true)?.r;
  function displayRecipe(r=app.r){
    if(!lit||M.isStar(r)||app.inPlan||!activeStar())return r;
    return {...r,previewTint:M.starRGB(activeStar())};
  }
  function lightUI(){
    const b=$('applyLight'),star=M.isStar(app.r),source=activeStar();
    b.hidden=app.inPlan||!source||(!star&&!lit);
    if(b.hidden)return;
    const label=b.querySelector('span');
    label.textContent=star?'Light planet':'Lit by '+source.name;
    b.querySelector('svg')?.remove();b.insertAdjacentHTML('beforeend',M.icon(star?'open':'close',13));
    b.style.setProperty('--star-colour',M.starHex(source));
    b.title=star?'Preview this star’s light on the current planet':'Restore neutral light. The tint affects previews only.';
  }
  $('applyLight').onclick=()=>{
    lit=M.isStar(app.r);
    if(lit){
      showEditor(false);
      toast('Showing '+activeStar().name+' light on '+app.r.name+'. Planet maps stay unchanged.',3100);
    }
    lightUI();frame=true;
  };
  function quality(label,busy=false){
    $('quality').classList.toggle('working',busy);
    $('quality').querySelector('span').textContent=label;
  }
  function show(maps,key){
    app.maps=maps;app.lastKey=key;
    view.setMaps(maps);if(!app.inPlan)flat.refresh();frame=true;
    const scrubbing=app.inPlan&&app.quick;
    quality(maps.width===2048?'Full resolution':scrubbing?'Timeline preview':'Refining preview',maps.width<2048&&!scrubbing);
    $('review').disabled=$('camera').disabled=false;
  }
  async function generate(quick=false){
    app.quick=quick;
    const r={...app.r},key=M.keyOf(r),id=++request;
    clearTimeout(delay);clearTimeout(refine);
    if(app.lastKey===key&&app.maps?.width===2048){
      quality('Full resolution');$('review').disabled=$('camera').disabled=$('mapSave').disabled=false;if(!app.inPlan)flat.refresh();return;
    }
    quality(quick?'Timeline preview':'Updating preview',!quick);$('mapSave').disabled=true;
    $('review').disabled=$('camera').disabled=true;
    function error(e){if(id===request&&e.name!=='AbortError'){toast(e.message);quality('Render failed');console.error(e);}}
    if(key===M.keyOf(M.defaults)){
      try{const maps=await starting;if(id===request)show(maps,key);}catch(e){error(e);}
      return;
    }
    delay=setTimeout(async()=>{
      try{
        const maps=await proxy.run(r,512);
        if(id===request&&!(app.lastKey===key&&app.maps.width===2048))show(maps,key);
      }catch(e){error(e);}
    },quick?10:105);
    if(quick)return;
    refine=setTimeout(async()=>{
      try{
        if(runningFull){full.stop();full=M.worker();}
        runningFull=true;
        const maps=await full.run(r,2048,'preview',s=>{if(id===request)quality(s,true);});
        runningFull=false;
        if(id===request)show(maps,key);
      }catch(e){error(e);}
    },555);
  }
  function historyState(){
    $('undo').disabled=!history.length;$('redo').disabled=!future.length;
  }
  function setMode(star){
    const active=M.isStar(app.r);
    if(star===active)return;
    if(turn){play(turn.resume);turn=null;}
    flat.open('');
    sessions.set(active,{r:app.r,history,future,saved,maps:app.maps,lastKey:app.lastKey,zoom:app.zoom,
      time:app.time,playing:app.playing,scroll:$('fields').scrollTop,speed:$('speed').value});
    const next=sessions.get(star);
    const first=star?M.starDefaults:M.defaults;
    app.r=next?.r||{...first};history=next?.history||[];future=next?.future||[];saved=next?.saved||{...first};
    app.maps=next?.maps||null;app.lastKey=next?.lastKey||'';app.time=next?.time||0;app.zoom=next?.zoom||1;
    play(next?.playing??!matchMedia('(prefers-reduced-motion: reduce)').matches);
    $('speed').value=next?.speed||'1';
    app.gallery.swapMode(star);
    document.body.classList.toggle('starMode',star);
    $('inspector').querySelector('h2').textContent=star?'Star settings':'Planet settings';
    $('reset').title=star?'Reset to starter star':'Reset to starter world';
    $('reset').setAttribute('aria-label',$('reset').title);
    $('name').setAttribute('aria-label',star?'Star name':'Planet name');
    $('rename').title=star?'Rename star':'Rename planet';
    $('rename').setAttribute('aria-label',$('rename').title);
    $('globe').setAttribute('aria-label',(star?'Star':'Planet')+' preview. Drag or use arrow keys to rotate. Scroll to zoom.');
    $('sun').min=star?25:-180;$('sun').max=180;
    $('sun').title=star?'Preview exposure':'Light direction';
    $('sun').setAttribute('aria-label',$('sun').title);
    $('mapFamily').textContent=star?'Stellar  /  2:1':'Planet  /  2:1';
    $('review').title=star?'Compare exposure, poles and chart sizes':'Compare lighting, poles and chart sizes';
    $('compare').querySelector('h2').textContent=star?'Star review':'Planet review';
    M.controls(app.r,change);$('fields').scrollTop=next?.scroll||0;historyState();frame=true;
    if(app.maps)show(app.maps,app.lastKey);
    else{
      view.canvas.width=view.canvas.width;
      flat.clear(star);
    }
    lightUI();generate();
  }
  function showEditor(star){
    if(app.inPlan)app.timeline.leave(false);
    setMode(star);app.gallery.studio();
  }
  function commit(){
    if(app.inPlan){app.timeline.camera();app.timeline.sync();return;}
    if(JSON.stringify(saved)!==JSON.stringify(app.r)){
      history.push(saved);if(history.length>60)history.shift();future.length=0;
      saved={...app.r};historyState();
    }
  }
  function load(r,remember=true){
    r=M.validateVisual(r);
    if(M.isStar(r)!==M.isStar(app.r))showEditor(M.isStar(r));
    if(turn)play(turn.resume);
    turn=null;
    app.r=r;app.time=0;app.zoom=1;
    M.controls(app.r,change);lightUI();flat.open('');generate();frame=true;
    if(remember)commit();else{saved={...app.r};historyState();}
  }
  function change(key,val,finish){
    const old=M.keyOf(app.r);
    if(key==='browse'){app.browse();return;}
    if(key==='newStar'){
      const pick=a=>a[M.die()%a.length];
      const name=pick(['Ald','Thal','En','Cer','Sa','Pel','Cor','Al','Cael','Hel','Kir','Mir','Ar','Ven','Ves','Oph'])+
        pick(['ion','eris','ora','os','ara','ea','is','us','iri','ene','yx','une','asi','iel']);
      load({...app.r,binding:undefined,name,seed:M.die(),activitySeed:M.die(),companionSeed:M.die(),
        textureId:'meridian-star-'+crypto.randomUUID().slice(0,18)});
      return;
    }
    if(key==='newWorld'){
      const pick=a=>a[M.die()%a.length];
      const name=pick(['Eri','Tal','Va','Dor','Kyr','Sha','Pel','Orr','Mer','In','Ael','Cyr','Nas','Vel'])+
        pick(['ian','aris','en','ora','is','ea','ion','arus','on','ith','ys','ara','iel','al'])+' '+
        pick(['I','II','III','IV','V','VI','VII','VIII','IX']);
      load({...app.r,binding:undefined,name,seed:M.die(),citySeed:M.die(),weatherSeed:M.die(),ringSeed:M.die(),
        textureId:'meridian-'+crypto.randomUUID().slice(0,18)});
      return;
    }
    if(key==='preset'){
      app.r=M.isStar(app.r)?M.starPreset(val,app.r):M.preset(val,app.r);app.time=0;app.zoom=1;
      M.controls(app.r,change);$('fields').scrollTop=0;
    }else{
      app.r[key]=val;
      if(M.isStar(app.r)){
        if(!app.r.customColour)app.r.tint=M.starHex(app.r);
        if(key==='companion'||key==='customColour')M.controls(app.r,change);
        if(key==='companion'||key==='phase')app.time=0;
      }
      if(key==='inner')app.r.outer=Math.max(app.r.outer,+(val+.05).toFixed(2));
      if(key==='outer')app.r.inner=Math.min(app.r.inner,+(val-.05).toFixed(2));
      if(key==='rings')M.controls(app.r,change);
      M.sync(app.r);
    }
    if(app.inPlan){app.timeline.camera();app.timeline.sync();}
    if(finish)commit();
    if(old!==M.keyOf(app.r))generate();
    if(M.isStar(app.r)&&['name','tint','customColour','temperature','preset'].includes(key))lightUI();
    frame=true;
  }
  function resize(){
    const c=view.canvas,dpr=Math.min(devicePixelRatio,1.8);
    if(!c.clientWidth||!c.clientHeight)return;
    c.width=Math.round(c.clientWidth*dpr);c.height=Math.round(c.clientHeight*dpr);
    M.stars();M.fitName();flat.draw();frame=true;
  }
  new ResizeObserver(resize).observe($('stage'));
  function play(v){
    app.playing=v;$('play').innerHTML=M.icon(v?'pause':'play');
    $('play').title=v?'Pause motion (Space)':'Play motion (Space)';
    $('play').setAttribute('aria-label',$('play').title);
  }
  function tick(now){
    const elapsed=Math.min(.12,(now-lastTime)/1000);
    if(document.visibilityState!=='hidden'&&!app.batch&&$('mapView').hidden&&!document.querySelector('dialog[open]')){
      if(turn){
        const progress=Math.min(1,(now-turn.start)/14000);
        const spin={...app.r,longitude:app.r.longitude-360*progress};
        view.draw(displayRecipe(spin),app.time,1);lastTime=now;
        if(progress===1){const resume=turn.resume;turn=null;play(resume);frame=true;}
      }else{
        if(app.playing && elapsed>=1/60-.001){app.time+=elapsed*Number($('speed').value);frame=true;}
        if(frame&&app.maps){
          if(M.isStar(app.r)?app.maps.stellar:!app.maps.stellar&&!!app.maps.flowBase===M.gas(app.r))view.draw(displayRecipe(),app.time,app.zoom);
          frame=false;lastTime=now;
        }
      }
      if(!app.playing)lastTime=now;
    }else lastTime=now;
    requestAnimationFrame(tick);
  }
  $('play').onclick=()=>{if(turn){turn=null;frame=true;play(false);}else play(!app.playing);};
  $('sun').oninput=e=>change(M.isStar(app.r)?'exposure':'light',+e.target.value,false);
  $('sun').onchange=commit;
  $('name').oninput=M.fitName;
  $('rename').onclick=()=>{$('name').focus();$('name').select();};
  $('name').onchange=e=>{const name=e.target.value.trim()||app.r.name;e.target.value=name;change('name',name,true);};
  $('name').onkeydown=e=>{if(e.key==='Enter')e.target.blur();if(e.key==='Escape'){e.target.value=app.r.name;e.target.blur();M.fitName();}};
  $('undo').onclick=()=>{if(history.length){future.push(saved);load(history.pop(),false);}};
  $('redo').onclick=()=>{if(future.length){history.push(saved);load(future.pop(),false);}};
  $('reset').onclick=()=>load(M.isStar(app.r)?M.starDefaults:M.defaults);
  function zoom(mult){app.zoom=Math.min(4,Math.max(.4,app.zoom*mult));frame=true;}
  $('zoomIn').onclick=()=>zoom(1.18);$('zoomOut').onclick=()=>zoom(1/1.18);
  $('focus').onclick=()=>{document.body.classList.toggle('focus');resize();};
  $('home').onclick=()=>{
    app.time=0;app.zoom=1;
    const home=M.isStar(app.r)?M.starPreset(app.r.preset):M.preset(app.r.preset);
    app.r.latitude=home.latitude;
    if(M.isStar(app.r))app.r.roll=home.roll;
    change('longitude',home.longitude,true);
  };
  for(const [id,lat] of [['north',90],['south',-90]]){
    $(id).onclick=()=>change('latitude',lat,true);
  }
  const c=view.canvas;
  let drag;
  function rotate(dx,dy,finish){
    app.r.longitude=Math.round(((app.r.longitude+dx)%360+360)%360*100)/100;
    app.r.latitude=Math.round(Math.max(-90,Math.min(90,app.r.latitude+dy))*100)/100;
    if(finish)commit();M.sync(app.r);if(app.inPlan){app.timeline.camera();app.timeline.sync();}frame=true;
  }
  c.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011));};
  c.onpointerdown=e=>{drag=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId);};
  c.onpointermove=e=>{
    if(!drag)return;
    const k=146/(Math.min(c.clientWidth,c.clientHeight)*app.zoom);
    rotate((drag[0]-e.clientX)*k,(e.clientY-drag[1])*k,false);
    drag=[e.clientX,e.clientY];
  };
  c.onlostpointercapture=()=>{drag=null;commit();};
  c.ondblclick=()=>$('home').click();
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||app.batch||e.target.matches('input,select,textarea'))return;
    if(e.ctrlKey||e.metaKey){
      if(app.inPlan)return;
      if(e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();}
      if(e.key.toLowerCase()==='y'){e.preventDefault();$('redo').click();}
      return;
    }
    if(e.key==='Escape'){if(!$('mapView').hidden)flat.open('');else if(document.body.classList.contains('focus'))$('focus').click();}
    if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();$('play').click();}
    if(e.code==='KeyF')$('focus').click();
    if(e.key.startsWith('Arrow')){
      e.preventDefault();rotate(({ArrowLeft:-5,ArrowRight:5})[e.key]||0,({ArrowUp:5,ArrowDown:-5})[e.key]||0,true);
    }
  });
  $('camera').onclick=()=>{
    if(!app.maps||M.keyOf(app.r)!==app.lastKey)return toast('Wait for the new preview to appear.');
    const snap=M.preview(app.maps,displayRecipe(),1536,app.time);
    M.saveCanvas(snap,M.slug(app.r)+'-preview.png');
  };
  $('review').onclick=()=>{
    if(!app.maps||M.keyOf(app.r)!==app.lastKey)return toast('Wait for the new preview to appear.');
    M.review(app.maps,displayRecipe());$('compare').showModal();
  };
  $('closeCompare').onclick=()=>$('compare').close();
  $('turn').onclick=()=>{
    $('compare').close();turn={start:performance.now(),resume:app.playing};play(true);
    toast(M.isStar(app.r)?'One full turn with the plasma held fixed':'One full turn with the weather held fixed',2200);
  };
  $('saveSheet').onclick=()=>M.saveCanvas($('sheet'),M.slug(app.r)+'-review.png');
  $('saveMotion').onclick=()=>M.saveMotion(app);
  $('open').onclick=()=>$('recipeFile').click();
  $('recipeFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      if(file.size>64000000)throw Error('Choose a smaller chart or a single system request.');
      const data=JSON.parse(await file.text());
      if(Array.isArray(data?.systems)){await app.charts.pick(data);return;}
      if(data?.command==='generate_system_visuals'){await app.charts.importJob(data);return;}
      if(data?.format==='meridian.terraform'){
        const plan=M.validatePlan(data);app.timeline.open(plan);return;
      }
      if(Array.isArray(data)){
        if(data.length===0||data.length>100)throw Error('A batch needs 1 to 100 recipes.');
        const list=data.map(M.validateVisual);
        if(list.some(r=>M.isStar(r)!==M.isStar(list[0])))throw Error('Open planets and stars in separate batches.');
        app.timeline.leave(false);app.gallery.importBatch(list);
      }else{const r=M.validateVisual(data);app.timeline.leave(false);load(r);app.gallery.studio();}
    }catch(error){toast(error.message);}
  };
  $('save').onclick=()=>app.inPlan?app.timeline.save():M.save(new Blob([M.json(M.validateVisual(app.r))],{type:'application/json'}),M.slug(app.r)+'.json');
  function displayEpoch(r,quick){
    app.r=r;turn=null;M.sync(r);lightUI();frame=true;generate(quick);
  }
  Object.assign(app,{load,view,flat,quality,setPlay:play,displayEpoch,showEditor,displayRecipe});
  app.timeline=M.timeline(app);
  app.gallery=M.gallery(app);
  app.browse=M.starLibrary(app);
  app.charts=M.charts(app);
  $('export').onclick=()=>{if(app.inPlan)app.timeline.stop();M.exportWorlds(app,app.batch?app.gallery.selection():[app.r]);};
  M.controls(app.r,change);historyState();play(app.playing);resize();requestAnimationFrame(tick);
  $('stellar').onclick=()=>showEditor(true);
  $('studio').onclick=()=>showEditor(false);
  if(location.hash==='#stars')showEditor(true);else await generate();
})();

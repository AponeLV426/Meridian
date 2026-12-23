'use strict';
(() => {
  const M=Meridian,{$}=M;
  const labels={day:'Surface',height:'Height',land:'Land',cities:'City lights',clouds:'Clouds'};
  const descriptions={day:'Unlit colour · sRGB',height:'Terrain elevation · R',land:'Solid fraction · G',cities:'Settlement priority · B',clouds:'Cloud density · A'};
  Object.assign(labels,{emission:'Emission',reflect:'Reflectivity',heat:'Heat',bands:'Bands',vortices:'Storms'});
  const fileNames={reflect:'reflectivity',vortices:'storms'};
  Object.assign(labels,{photosphere:'Photosphere',convection:'Convection',starspots:'Starspots',activity:'Activity',streamers:'Corona'});
  Object.assign(descriptions,{photosphere:'Emissive colour · sRGB',convection:'Cell structure · R',starspots:'Dark spot mask · G',
    activity:'Magnetic activity · B',streamers:'Coronal streamers · A'});
  const isRGB=name=>name==='day'||name==='photosphere';
  Object.assign(descriptions,{emission:'Independent glow mask · Extras',reflect:'Reflective surface mask · Extras',
    heat:'Lava emission · Extras',bands:'Gas bands · Extras',vortices:'Storm mask · Extras'});
  function stars(){
    const c=$('stars'),w=c.width=c.clientWidth,h=c.height=c.clientHeight;
    const ctx=c.getContext('2d'),rand=M.random(726);
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<w*h/350;i++){
      const x=rand()*w,y=rand()*h,r=rand()**5,alpha=rand()**2;
      ctx.fillStyle=rand()<.13?'#fee0be':'#bfdcff';ctx.globalAlpha=.065+.53*alpha;
      if(r>.93&&alpha>.74){ctx.shadowColor='#69bafa';ctx.shadowBlur=6;}
      ctx.beginPath();ctx.arc(x,y,.23+.86*r,0,M.tau);ctx.fill();ctx.shadowBlur=0;
    }
  }
  function mapCanvas(maps,name){
    const c=document.createElement('canvas'),w=c.width=maps.width,h=c.height=w/2;
    const ctx=c.getContext('2d'),img=ctx.createImageData(w,h),p=img.data,a=maps[name],rgb=isRGB(name);
    for(let j=0;j<w*h;j++){
      const i=j*4,k=rgb?j*3:j;
      p[i]=a[k];p[i+1]=rgb?a[k+1]:a[k];p[i+2]=rgb?a[k+2]:a[k];p[i+3]=255;
    }
    ctx.putImageData(img,0,0);
    return c;
  }
  function save(blob,name){
    const a=document.createElement('a'),url=URL.createObjectURL(blob);
    a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function saveCanvas(canvas,name){
    canvas.toBlob(b=>{if(b)save(b,name);});
  }
  function mapsUI(app){
    const view=$('mapView'),c=$('flat'),ctx=c.getContext('2d');
    let active='',source,zoom=1,x=0,y=0,drag=null;
    for(const key of Object.keys(labels)){
      const b=document.createElement('button');b.title='Inspect '+(fileNames[key]||key)+'.png';b.id='map-'+key;
      b.hidden=!M.mapNames.includes(key);b.disabled=true;
      b.innerHTML='<canvas width="440" height="220"></canvas><span>'+labels[key]+M.icon('open',14)+'</span>';
      $('maps').append(b);b.onclick=()=>open(active===key?'':key);
    }
    function draw(){
      if(!active)return;
      const dpr=Math.min(devicePixelRatio,2);
      const w=c.width=Math.round(c.clientWidth*dpr),h=c.height=Math.round(c.clientHeight*dpr);
      const width=Math.min(w-42*dpr,(h-128*dpr)*2)*zoom;
      ctx.drawImage(source,(w-width)/2+x*dpr,(h-width/2)/2+y*dpr+8*dpr,width,width/2);
    }
    function fit(){zoom=1;x=y=0;draw();}
    function open(key){
      if(active)$('map-'+active).classList.remove('active');
      active=key;view.hidden=!key;source=null;
      if(!key)return;
      $('map-'+key).classList.add('active');
      $('mapTitle').textContent=(fileNames[key]||key)+'.png';$('mapDetails').textContent=descriptions[key];
      source=mapCanvas(app.maps,key);fit();
    }
    function clear(star){
      for(const key of Object.keys(labels)){
        const el=$('map-'+key);
        el.disabled=true;el.hidden=!(star?M.starMapNames:M.mapNames).includes(key);
        const thumb=el.querySelector('canvas');thumb.getContext('2d').clearRect(0,0,thumb.width,thumb.height);
      }
      $('maps').style.setProperty('--maps',5);$('maps').classList.remove('more');$('resolution').textContent='';
    }
    function refresh(){
      let total=0;
      for(const key of Object.keys(labels)){
        const visible=app.maps.stellar?M.starMapNames.includes(key):
          M.mapNames.includes(key)||!!app.maps[key]&&(key==='bands'||key==='vortices'||key==='emission'||app.maps[key].some(v=>v>0));
        $('map-'+key).hidden=!visible;
        $('map-'+key).disabled=!visible;
        if(!visible){if(active===key)open('');continue;}
        total++;
        const thumb=$('map-'+key).querySelector('canvas'),g=thumb.getContext('2d');
        g.imageSmoothingQuality='high';
        const img=mapCanvas(app.maps,key);
        g.drawImage(img,0,0,thumb.width,thumb.height);
        if(key===active)source=img;
      }
      $('maps').style.setProperty('--maps',total);$('maps').classList.toggle('more',total>5);
      $('resolution').textContent=app.maps.width+' × '+app.maps.width/2;
      $('mapSave').disabled=app.maps.width!==2048;
      draw();
    }
    $('closeMap').onclick=()=>open('');
    $('mapSave').onclick=async()=>{
      if(active && app.maps.width===2048&&M.keyOf(app.r)===app.lastKey){
        const key=active,bytes=await M.png(2048,1024,app.maps[key],isRGB(key)?3:1);
        save(new Blob([bytes],{type:'image/png'}),(fileNames[key]||key)+'.png');
      }
    };
    c.ondblclick=fit;
    c.onwheel=e=>{e.preventDefault();zoom=Math.max(1,Math.min(10,zoom*Math.exp(-e.deltaY*.0017)));if(zoom===1)fit();else draw();};
    c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);drag=[e.clientX-x,e.clientY-y];};
    c.onpointermove=e=>{if(drag){x=e.clientX-drag[0];y=e.clientY-drag[1];draw();}};
    c.onlostpointercapture=()=>drag=null;
    return {open,refresh,draw,clear};
  }
  let auxiliary;
  function preview(maps,r,size=512,time=0,diameter=0) {
    auxiliary??=M.renderer(document.createElement('canvas'));
    const c=auxiliary.canvas;
    if(c.width!==size||c.height!==size){c.width=size;c.height=size;}
    if(auxiliary.maps!==maps){auxiliary.setMaps(maps);auxiliary.maps=maps;}
    auxiliary.draw(r,time,1,diameter);
    return c;
  }
  function review(maps,r,canvas=$('sheet')){
    const w=canvas.width=1920,h=canvas.height=1320,g=canvas.getContext('2d');
    g.fillStyle='#070e17';g.fillRect(0,0,w,h);
    function text(str,x,y,size,colour='#cfdeed',align='center'){
      g.textAlign=align;g.fillStyle=colour;g.font='500 '+size+'px "Segoe UI", sans-serif';g.fillText(str,x,y);
    }
    const star=M.isStar(r);
    text(r.name.length>43?r.name.slice(0,42)+'…':r.name,60,63,38,'#f1f7fc','left');
    text(M.labelOf(r)+'   /   Seed '+r.seed+'   /   '+maps.width+' × '+maps.width/2,1860,60,25,'#81cebf','right');
    function globe(x,y,size,overrides,caption){
      const c=preview(maps,{...r,...overrides},size,0,!star&&!r.rings&&size===618?512:0);
      g.drawImage(c,x-size/2,y);text(caption,x,y+size+14,24);
    }
    if(star){
      [55,100,140].forEach((exposure,i)=>globe(330+630*i,76,618,{exposure},'Exposure  ·  '+exposure+'%'));
      globe(202,752,365,{latitude:90,companion:'none'},'North pole');
      globe(569,752,365,{latitude:-90,companion:'none'},'South pole');
      globe(936,752,365,{latitude:0,longitude:0,roll:0,companion:'none'},'Longitude seam');
      text('PRIMARY AT CHART SIZES',1210,790,20,'#81cebf','left');
      for(const [i,size] of [16,48,128].entries()){
        const x=[1256,1466,1684][i],pad=2*size;
        g.drawImage(preview(maps,{...r,companion:'none'},pad,0,size),x-pad/2,935-pad/2);
        text(size+' px',x,1090,23);
      }
      text('STAR     /     MAP REVIEW',60,1260,21,'#81cebf','left');
      text('Motion over 6 seconds',1010,1249,23,'#94aec4','right');
      for(let i=0;i<4;i++){
        const x=1060+200*i;
        g.drawImage(preview(maps,r,135,i*2),x,1170);text(2*i+'s',x+147,1249,24);
      }
      return canvas;
    }
    ['Daylight','Terminator','Night'].forEach((caption,i)=>{
      globe(330+630*i,76,618,{light:[-12,-90,-180][i],elevation:[10,0,0][i]},caption+(r.rings?'':'  ·  512 px'));
    });
    globe(202,752,365,{latitude:90,light:-28,elevation:0,tilt:0},'North pole');
    globe(569,752,365,{latitude:-90,light:-28,elevation:0,tilt:0},'South pole');
    globe(936,752,365,{latitude:0,longitude:0,light:-28,elevation:12,tilt:0},'Longitude seam');
    text('CHART SIZES',1210,790,20,'#81cebf','left');
    [16,48,128].forEach((size,i)=>{
      const x=[1256,1466,1684][i],pad=size+Math.ceil(size*.28)+4;
      g.drawImage(preview(maps,r,pad,0,r.rings?0:size),x-pad/2,935-pad/2);
      text(size+' px',x,1060,23);
    });
    text('PLANET     /     MAP REVIEW',60,1260,21,'#81cebf','left');
    text('Settlement preview',1020,1249,23,'#94aec4','right');
    [0,.1,.5,1].forEach((v,i)=>{
      const x=1060+200*i;
      g.drawImage(preview(maps,{...r,light:180,elevation:0,cities:v},135),x,1170);
      text(String(v),x+147,1249,24);
    });
    return canvas;
  }
  Object.assign(M,{stars,save,saveCanvas,mapsUI,preview,review});
})();

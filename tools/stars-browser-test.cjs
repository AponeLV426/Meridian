'use strict';
// Local UI and real download tests. Use --large to build 100 stellar previews,
// --motion to save and inspect a 240-frame clip, or --edge for Microsoft Edge.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const M=require('./load.cjs'),{checkExport}=require('./stars-test.cjs');
const root=path.resolve(__dirname,'..'),file=path.resolve(root,process.env.MERIDIAN_BUILD||'Meridian.html');
const out=path.join(process.env.MERIDIAN_TEST_DIR||path.join(root,'scratch'),'stars-'+Date.now());
const channel=process.argv.includes('--edge')?'msedge':'chrome',large=process.argv.includes('--large');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
function entries(f){
  const archive=fs.readFileSync(f),data={};
  let pos=0;
  while(archive.readUInt32LE(pos)===0x04034b50){
    assert.equal(archive.readUInt16LE(pos+8),0);
    const length=archive.readUInt32LE(pos+18),n=archive.readUInt16LE(pos+26),extra=archive.readUInt16LE(pos+28);
    const name=archive.toString('utf8',pos+30,pos+30+n);
    const start=pos+30+n+extra;
    assert(!Object.hasOwn(data,name));data[name]=archive.subarray(start,start+length);pos=start+length;
  }
  assert.equal(archive.readUInt32LE(pos),0x02014b50);
  return data;
}
function frameCount(f){
  const buf=fs.readFileSync(f);let count=0;
  assert.equal(buf.toString('ascii',8,12),'WEBP');assert.equal(buf.readUInt32LE(4),buf.length-8);
  for(let i=12;i<buf.length;){
    const len=buf.readUInt32LE(i+4);
    if(buf.toString('ascii',i,i+4)==='ANMF'){
      assert.equal(buf.readUIntLE(i+14,3)+1,512);assert.equal(buf.readUIntLE(i+17,3)+1,512);
      assert.equal(buf.readUIntLE(i+20,3),50);count++;
    }
    i+=len+8+len%2;
  }
  return count;
}
async function run(){
  fs.mkdirSync(out,{recursive:true});
  console.log('Test files in',out);
  const browser=await chromium.launch({channel,headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true,reducedMotion:'reduce'});
    const errors=[],network=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    p.on('console',e=>{if(e.type()==='error'||/GL_INVALID/.test(e.text()))errors.push(e.text());});
    const loc=q=>p.locator(q),click=q=>loc(q).click(),input=async(q,x)=>{await loc(q).fill(String(x));await loc(q).blur();};
    const ready=()=>p.waitForFunction(()=>document.querySelector('#quality').textContent.includes('Full resolution'),null,{timeout:75000});
    const cards=n=>p.waitForFunction(n=>document.querySelectorAll('.card').length===n&&!document.querySelector('.card.pending'),n,{timeout:240000});
    const shot=async n=>{await p.waitForTimeout(140);await p.screenshot({path:path.join(out,n+'.png')});};
    async function download(s,file){
      const wait=p.waitForEvent('download',{timeout:360000});await click(s);
      const destination=path.join(out,file);await (await wait).saveAs(destination);return destination;
    }
    await p.goto(pathToFileURL(file).href+'#stars');await ready();
    assert.equal(await loc('#name').inputValue(),M.starDefaults.name);
    assert.deepEqual(read(await download('#save','Helion.json')),M.starDefaults);
    assert.equal(await loc('#maps button:visible').count(),5);
    assert(await loc('#map-day').isHidden());
    await click('#map-photosphere');
    assert.equal(await loc('#mapTitle').textContent(),'photosphere.png');
    const map=await download('#mapSave','photosphere.png');
    const png=fs.readFileSync(map);assert.equal(png.readUInt32BE(16),2048);assert.equal(png.readUInt32BE(20),1024);
    await click('#closeMap');await click('#north');await click('#home');
    const shotFile=await download('#camera','Helion.png');
    const snap=fs.readFileSync(shotFile);assert.equal(snap.readUInt32BE(16),1536);assert.equal(snap[25],6);
    await shot('Studio');
    await click('#newStar');assert.notEqual(await loc('#name').inputValue(),'Helion');
    await click('#undo');await ready();
    await loc('#sun').press('Home');assert.equal(await loc('#angle').textContent(),'25%');
    await click('#undo');assert.equal(await loc('#angle').textContent(),'100%');
    await click('#f-customColour');await loc('#f-tint').evaluate(el=>{el.value='#85ffad';el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));});
    assert.equal(read(await download('#save','tinted.json')).tint,'#85ffad');
    await click('#reset');await ready();
    await click('#browseStars');await p.waitForFunction(()=>!document.querySelector('.sample.pending'),null,{timeout:90000});
    assert.equal(await loc('#starExamples button').count(),16);
    await shot('Library');
    await p.getByTitle('Open Cinder',{exact:true}).click();await ready();
    await click('#applyLight');await ready();await p.waitForTimeout(350);
    const red=await loc('#globe').evaluate(x=>x.toDataURL());await click('#applyLight');await p.waitForTimeout(350);
    assert.notEqual(await loc('#globe').evaluate(x=>x.toDataURL()),red);
    assert.deepEqual(read(await download('#save','planet.json')),M.defaults);
    await click('#stellar');await ready();assert.equal(await loc('#name').inputValue(),'Cinder');
    await click('#undo');await ready();assert.equal(await loc('#name').inputValue(),'Helion');
    console.log('PASS  Offline stellar startup, map inspector, camera, two undo histories, library and reversible planet lighting');
    const metrics=await p.evaluate(async()=>{
      const M=Meridian,worker=M.worker();
      const c=document.createElement('canvas');c.width=c.height=320;
      const view=M.renderer(c),errors=[];
      const render=(r,t)=>{view.draw(r,t);if(view.error)errors.push('WebGL');return c.toDataURL();};
      try{
        const r={...M.starDefaults,spin:0,pulse:0};
        const maps=await worker.run(r,512);view.setMaps(maps);
        const first=render(r,0),later=render(r,3),quiet={...r,flow:0};
        const stable=render(quiet,0)===render(quiet,4);
        const rotating=render({...quiet,spin:3},0)!==render({...quiet,spin:3},4);
        const distinct=new Set();
        const probe=document.createElement('canvas');probe.width=probe.height=320;
        const check=probe.getContext('2d',{willReadFrequently:true});
        let edge=0;
        for(const preset of Object.keys(M.starPresets)){
          const recipe=M.starPreset(preset),m=await worker.run(recipe,256);view.setMaps(m);
          distinct.add(render(recipe,0));
          check.clearRect(0,0,320,320);check.drawImage(c,0,0);
          const bytes=check.getImageData(0,0,320,320).data;
          for(let n=0;n<320;n++)for(const i of [n,320*n,320*n+319,319*320+n])edge=Math.max(edge,bytes[4*i+3]);
          render({...recipe,latitude:90},0);render({...recipe,latitude:-90},1);
        }
        const pair={...M.starSamples().at(-1),inclination:90,phase:90,orbitSpeed:0,position:0};
        const mm=await worker.run(pair,512);view.setMaps(mm);
        const layout=M.starLayout(pair,0,1,0,320,320);
        const test=document.createElement('canvas');test.width=test.height=320;
        const g=test.getContext('2d',{willReadFrequently:true});
        function centre(phase){render({...pair,phase},0);g.drawImage(c,0,0);return [...g.getImageData(160,160,1,1).data];}
        const front=centre(90),behind=centre(270);
        return {changed:first!==later,stable,rotating,types:distinct.size,errors,front,behind,edge,
          overlap:Math.abs(layout[0].x-layout[1].x)<.01&&Math.abs(layout[0].y-layout[1].y)<.01};
      }finally{worker.stop();}
    });
    assert(metrics.changed&&metrics.stable&&metrics.rotating&&metrics.overlap);assert.equal(metrics.types,15);
    assert.deepEqual(metrics.errors,[]);assert.notDeepEqual(metrics.front,metrics.behind);assert.equal(metrics.edge,0);
    console.log('PASS  Fifteen rendered classes and both poles, plasma at zero spin, frozen motion, independent rotation and eclipse order');
    const pairPath=path.join(root,'examples','Caldera.json');
    await loc('#recipeFile').setInputFiles(pairPath);await p.waitForFunction(()=>document.querySelector('#name').value==='Caldera');await ready();
    const pair=read(pairPath);assert.deepEqual(read(await download('#save','Caldera.json')),pair);
    await shot('Binary');
    await click('#review');const sheet=await download('#saveSheet','Review.png');assert.equal(fs.readFileSync(sheet).readUInt32BE(16),1920);
    if(process.argv.includes('--motion')){
      await loc('#motionMode').selectOption('motion');
      const movie=await download('#saveMotion','Caldera.webp');assert.equal(frameCount(movie),240);
      console.log('PASS  240-frame live motion WebP at 512 × 512 and 20 fps');
    }else await click('#closeCompare');
    const zip=entries(await download('#export','Caldera.zip')),folder=M.slug(pair)+'/';
    assert.equal(Object.keys(zip).length,18);
    const exported=Object.fromEntries(Object.entries(zip).map(([k,b])=>[k.slice(folder.length),b]));
    checkExport(exported,pair,M.engine().generate(pair,2048));
    console.log('PASS  Downloaded binary ZIP, ten 2048 × 1024 maps and two packed textures against independent generation');
    await click('#reset');await ready();await click('#batch');await cards(8);
    const n=large?100:10;
    await input('#count',n);await loc('#locks input[value=colour]').check();await click('#generate');await cards(n);
    const list=read(await download('#saveBatch','all.json'));assert.equal(list.length,n);
    assert.equal(new Set(list.map(r=>r.textureId)).size,n);assert(list.every(r=>r.temperature===M.starDefaults.temperature));
    await click('#selectNone');await loc('.card input').nth(1).check();await loc('.card input').nth(2).check();
    await loc('.card button').nth(1).click();await input('#name','Revised star');await click('#batch');await cards(n);
    const set=await download('#saveBatch','two.json');assert.equal(read(set)[0].name,'Revised star');
    await loc('#recipeFile').setInputFiles(set);await cards(2);
    await click('#export');await click('#cancel');await loc('#progress').waitFor({state:'hidden'});
    const batch=entries(await download('#export','two.zip'));assert.equal(Object.keys(batch).length,19);
    assert.deepEqual(JSON.parse(batch['recipes.json']),read(set));
    await click('#studio');await click('#batch');await cards(8);await click('#selectNone');
    await click('#stellar');await click('#batch');await cards(2);
    assert.match(await loc('#selectedCount').textContent(),/2 of 2/);assert(await loc('#saveJob').isHidden());
    await click('#studio');await click('#batch');await cards(8);assert.match(await loc('#selectedCount').textContent(),/0 of 8/);
    console.log('PASS  '+n+' star batch previews, locks, subset editing, export cancellation, retry and separate planet selection');
    const chart=process.env.MERIDIAN_CHART||path.join(root,'examples','chart.json');
    await loc('#recipeFile').setInputFiles(chart);await click('#chartStars');
    if(process.env.MERIDIAN_CHART)await loc('#chartFilter').fill('Proxima Centauri');
    await click('#importSystem');await cards(process.env.MERIDIAN_CHART?3:1);
    const linked=read(await download('#saveBatch','chart-stars.json'));
    assert.equal(linked[0].binding.bodyId,'primary');
    if(process.env.MERIDIAN_CHART)assert.deepEqual(linked.map(r=>r.preset),['solar','orange','red']);
    await loc('.card button').first().click();await ready();
    await click('#terraform');await p.waitForSelector('#timeline');await click('#stellar');await ready();
    assert.equal(await loc('#name').inputValue(),linked[0].name);
    await loc('#recipeFile').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...pair,preset:'__proto__'}))});
    await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('star recipe'));
    assert.equal(await loc('#name').inputValue(),linked[0].name);
    for(const width of [1440,1140,980,901,820,710,600,430,375,320]){
      await p.setViewportSize({width,height:800});await p.waitForTimeout(110);
      const check=await p.evaluate(()=>({body:document.body.scrollWidth,head:document.querySelector('header').scrollWidth,
        ids:new Set(Array.from(document.querySelectorAll('[id]'),e=>e.id)).size-document.querySelectorAll('[id]').length}));
      assert.equal(check.body,width);assert.equal(check.head,width);assert.equal(check.ids,0);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    console.log('PASS  Chart stars, timeline switching, invalid input protection, ten viewport sizes, no runtime or network errors');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

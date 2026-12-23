'use strict';
// Developer smoke test. Targets only the generated local HTML in a fresh,
// headless browser profile. Requires Playwright and an installed Chrome.
const {chromium}=require('playwright');
const {strict:assert}=require('node:assert');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=path.join(process.env.MERIDIAN_TEST_DIR||path.join(root,'scratch'),'browser-'+Date.now());
const count=process.argv.includes('--large')?100:8;
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
    const errors=[],network=[];
    p.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error'||m.text().includes('GL_INVALID'))errors.push(m.text());});
    const loc=s=>p.locator(s),click=s=>loc(s).click();
    const settle=()=>p.waitForFunction(()=>document.querySelector('#quality').textContent.includes('Full resolution'),null,{timeout:60000});
    const loaded=()=>p.waitForFunction(()=>!document.querySelector('.card.pending'),null,{timeout:180000});
    async function download(s,file){
      const wait=p.waitForEvent('download',{timeout:150000});
      await click(s);const saved=path.join(out,file);
      await (await wait).saveAs(saved);
      return saved;
    }
    await p.goto(pathToFileURL(path.resolve(root,process.env.MERIDIAN_BUILD||'Meridian.html')).href);
    await settle();await click('#play');
    const profile=loc('.project-link a');
    assert.equal(await profile.getAttribute('href'),'https://github.com/AponeLV426');
    assert.equal(await profile.getAttribute('rel'),'noopener noreferrer');
    await click('#showLicence');
    const licence=await loc('#licence h2, #licence .licence-body > *').allTextContents();
    assert.equal(licence.join('\n\n'),fs.readFileSync(path.join(root,'LICENSE'),'utf8').trim().replace(/\r\n/g,'\n'));
    await click('#licence button');
    assert.equal(await p.evaluate(()=>document.querySelectorAll('[id]').length-new Set([...document.querySelectorAll('[id]')].map(e=>e.id)).size),0);
    await loc('#sun').press('End');assert.equal(await loc('#angle').textContent(),'180°');
    await click('#undo');assert.equal(await loc('#sun').inputValue(),'-55');
    await click('#newWorld');assert.notEqual(await loc('#name').inputValue(),'Seabright');
    await click('#undo');await settle();
    const copy=await download('#save','recipe.json');assert.equal(JSON.parse(fs.readFileSync(copy)).seed,48271);
    await loc('#recipeFile').setInputFiles(copy);await settle();
    await click('#map-height');assert.equal(await loc('#mapTitle').textContent(),'height.png');
    await click('#closeMap');await click('#north');assert.equal(await loc('#f-latitude').inputValue(),'90');
    await click('#south');assert.equal(await loc('#f-latitude').inputValue(),'-90');
    await click('#home');await click('#review');await download('#saveSheet','sheet.png');await click('#closeCompare');
    await download('#export','single.zip');
    console.log('PASS  Offline load, unique controls, sun, new world, undo, recipe round trip, poles, maps, review and export');
    const flow=await p.evaluate(async()=>{
const m=Meridian, maps=m.engine().generate({...m.preset('gas'),spin:0},1024);
const c=document.createElement('canvas'),s=512;c.width=s;c.height=s;
const g=c.getContext('2d',{willReadFrequently:true});
function frame(time,wind,storms=78){
const r={...m.preset('gas'),spin:0,wind,light:0,elevation:0,storms};
g.clearRect(0,0,s,s);g.drawImage(m.preview(maps,r,s,time,400),0,0);
return g.getImageData(0,0,s,s).data;
}
const a=frame(0,1.6),b=frame(1,1.6),c1=frame(13,1.6),d=frame(13,0),e=frame(0,0);
function changed(x,y){return x.reduce((n,v,i)=>n+(Math.abs(y[i]-v)>1),0);}
const result={moving:changed(a,b),after13:changed(a,c1),still:changed(d,e),jets:[]};
for(const n of [0,1,2,3]){
 const latitude=(Math.PI*.5+Math.PI*n-.8)/(14*Math.PI*.5),pos=Math.round(256-latitude*200);
 const scores=[];for(let dx=-12;dx<=12;dx++){
 let diff=0;for(let x=196;x<316;x++)for(let y=pos-2;y<=pos+2;y++)diff+=Math.abs(a[(y*s+x)*4]-b[(y*s+x+dx)*4]);
 scores.push({diff,dx});}
 result.jets.push(scores.sort((a,b)=>a.diff-b.diff)[0].dx);
}
return result;});
    assert.equal(flow.still,0);assert(flow.moving>10000);assert(flow.after13>10000);
    assert.deepEqual(flow.jets.map(Math.sign),[1,-1,1,-1]);
    console.log('PASS  Gas motion with spin stopped, signed jet displacements',flow.jets);
    await loc('#f-preset').selectOption('gas');await loc('#section-ring summary').click();await loc('#f-rings').check();
    await loc('#f-style').selectOption('broken');await loc('#f-material').selectOption('copper');
    await settle();await click('#north');assert.equal(await loc('#f-tilt').inputValue(),'23');await click('#home');
    await download('#export','gas.zip');
    console.log('PASS  Ring controls, tilt preservation and gas export');
    await click('#reset');await settle();await click('#batch');
    await loc('#count').fill(String(count));await click('#generate');
    await loaded();assert.equal(await loc('.card').count(),count);
    const all=JSON.parse(fs.readFileSync(await download('#saveBatch','all.json')));
    assert.equal(new Set(all.map(r=>r.textureId)).size,count);
    console.log('PASS  Gallery and recipes for',count,'independent worlds');
    await click('#selectNone');assert(await loc('#export').isDisabled());
    await loc('.card input').nth(1).check();await loc('.card input').nth(3).check();
    await loc('.card button').nth(1).click();await loc('#name').fill('Revised');await loc('#name').press('Enter');
    await click('#batch');assert.equal(await loc('.card footer p').nth(1).textContent(),'Revised');
    const pair=await download('#saveBatch','pair.json');
    assert.deepEqual(JSON.parse(fs.readFileSync(pair)).map(r=>r.name),['Revised',all[3].name]);
    await click('#export');await click('#cancel');await loc('#progress').waitFor({state:'hidden'});
    await download('#export','batch.zip');
    await loc('#recipeFile').setInputFiles(pair);await loaded();
    assert.equal(await loc('.card').count(),2);
    console.log('PASS  Edit in Studio, retain selection, cancel and retry, export selected, reopen batch');
    await click('#studio');await click('#reset');await settle();
    await click('#terraform');await p.waitForFunction(()=>!document.querySelector('#epochs .pending'));
    await click('#epoch-2');assert.equal(await loc('#yearLabel').textContent(),'Year 200');
    await loc('#years').fill('250');await loc('#years').blur();
    await loc('#goal-water').press('ArrowLeft');
    const project=await download('#save','timeline.json');
    assert.equal(JSON.parse(fs.readFileSync(project)).target.water,63);
    await click('#applyStage');assert.equal(await loc('#f-seed').inputValue(),'48271');
    await loc('#recipeFile').setInputFiles(project);
    await p.waitForFunction(()=>document.querySelector('#yearLabel').textContent==='Year 100');
    await click('#runYears');await p.waitForFunction(()=>document.querySelector('#timeSlider').value>100);
    await click('#runYears');await click('#epoch-5');
    assert.equal(await loc('#yearLabel').textContent(),'Year 250');
    await p.setViewportSize({width:375,height:812});
    assert.equal(await p.evaluate(()=>document.body.scrollWidth),375);
    await p.setViewportSize({width:1440,height:960});
    await click('#studio');await click('#reset');await settle();
    console.log('PASS  Timeline goals, custom duration, stage editing, saved project playback and mobile layout');
    const chart=path.join(root,'examples','chart.json');
    await loc('#recipeFile').setInputFiles(chart);await click('#importSystem');await loaded();
    assert.equal(await loc('.card').count(),4);
    await loc('.card button').nth(1).click();await loc('#f-preset').selectOption('luminous');
    await p.waitForFunction(()=>!document.querySelector('#map-emission').hidden);
    await click('#map-emission');assert.equal(await loc('#mapTitle').textContent(),'emission.png');await click('#closeMap');
    await click('#batch');await loaded();
    const batchRequest=await download('#saveJob','system.json');
    const request=JSON.parse(fs.readFileSync(batchRequest));
    assert.equal(request.bodies[1].gameSeed,9128);
    assert.equal(request.bodies[1].bodyId,'sample-01-b');
    assert.equal(request.bodies[1].recipe.preset,'luminous');
    await loc('#recipeFile').setInputFiles(batchRequest);
    await p.waitForFunction(()=>document.querySelector('.card:nth-child(2) small')?.textContent.includes('Bioluminescent'));
    await loaded();await click('#studio');await click('#reset');await settle();
    console.log('PASS  Sample chart, belt filtering, exotic emission inspection, retained body ID and signed chart seed in the visual request');
    const motion=await p.evaluate(async()=>{
      const m=Meridian,worker=m.worker(),changes={};
      try{
        for(const preset of Object.keys(m.traits)){
          const r={...m.preset(preset),spin:0,cloudSpeed:0,light:-105},maps=await worker.run(r,512);
          const still=m.preview(maps,r,256,0).toDataURL();
          changes[preset]=still!==m.preview(maps,r,256,3).toDataURL();
        }
      }finally{worker.stop();}
      return changes;
    });
    for(const preset of ['shattered','artificial','ruins','luminous'])assert(motion[preset],preset);
    assert(!motion.crystal);
    console.log('PASS  All eight 3D presets, independent debris, machinery, surviving lights and biological motion');
    for(const width of [1440,1280,820,375]){
      await p.setViewportSize({width,height:width===1440?960:800});
      await p.waitForTimeout(300);
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
      await p.screenshot({path:path.join(out,'studio-'+width+'.png')});
    }
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    console.log('PASS  Four viewport sizes, no JavaScript or WebGL errors');
    console.log(out);
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

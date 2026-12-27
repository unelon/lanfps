// Run with Node 24 after vite build. Playwright and local Chrome are QA-only.
import { createRequire } from 'node:module';
import { mkdirSync,writeFileSync } from 'node:fs';
import { preview } from 'vite';
import { testControls } from './controls.js';
import { testBombAudio } from './bomb-audio.js';
import { testLAN } from './lan.js';
import { benchmark,allocations } from './profile.js';
import { PRESET } from '../src/settings.js';
import { W } from '../src/sim/weapons.js';
const { chromium }=createRequire(import.meta.url)('playwright');
const [batch='first',mode='samples']=process.argv.slice(2);
const dir='qa/'+batch;
mkdirSync(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:54217,strictPort:true}});
let browser;
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--disable-frame-rate-limit','--disable-gpu-vsync']});
  const profile=mode==='profile';
  const page=await browser.newPage({viewport:profile?{width:1920,height:1080}:{width:1280,height:720}});
  const failures=[];
  page.on('pageerror',err=>{failures.push(err.message);console.error(err.stack)});
  page.on('console',m=>{
    if(m.type()==='error') failures.push(m.text());
    if(['warning','error'].includes(m.type())&&failures.length<6) console.log(m.text().slice(0,2000));
  });
  page.on('response',r=>{if(r.status()>=400) failures.push(r.url())});
  if(profile)await page.addInitScript(allocations);
  await page.addInitScript(()=>{
    if(!localStorage.getItem('lanfps')) localStorage.setItem('lanfps',JSON.stringify({auto:0,cap:0,quality:'high'}));
    // Keep the new headless profile out of pointer lock.
    HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.resolve();
  });
  await page.goto(server.resolvedUrls.local[0]+'?map=udpost');
  await page.waitForFunction(()=>window.__ready,null,{timeout:24000});
  console.log(await page.evaluate(async()=>{
    await game.stage.sky;
    const gl=game.stage.renderer.getContext(), info=gl.getExtension('WEBGL_debug_renderer_info');
    window.firstFrame=performance.now();
    return [info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'Unknown GPU',window.firstFrame,game.g.players.length];
  }));
  const frames=n=>page.evaluate(n=>new Promise(r=>requestAnimationFrame(function f(){if(--n>0)requestAnimationFrame(f);else r()})),n);
  await frames(7);
  const shot=async label=>{await frames(3);await page.screenshot({path:dir+'/'+label+'.jpg',quality:90})};
  if(!profile)await shot('menu');
  if(failures.length){
    console.log(await page.evaluate(()=>{
      const broken=[];
      game.stage.scene.traverse(m=>{
        if(!m.geometry)return;
        const a=m.geometry.attributes.position.array;
        const i=a.findIndex(v=>!Number.isFinite(v));
        if(i!==-1)broken.push([m.name,i,a.length,[...a.slice(i,i+8)]]);
      });
      return broken;
    }));
    throw Error(failures[0]);
  }
  if(mode==='bomb') {
    await testBombAudio(page);
  } else if(mode==='controls') {
    await testControls(page,shot);
  } else if(mode==='lan') {
    await testLAN(page,browser,dir);
  } else if(profile) {
    const data=await page.evaluate(benchmark,PRESET);
    console.log(data);
    writeFileSync(dir+'/profile.json',JSON.stringify(data,null,2));
  } else {
  const obstacles=await page.evaluate(()=>{
    const list=new Map();
    const map=game.g.world.map;
    game.stage.scene.traverse(mesh=>{
      if(!['Forest / Basalt','Forest / Heartwood','Grotten / skylight'].includes(mesh.name))return;
      const p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        if(y<.08 || y>4.5 || !map.isOpen(Math.floor(x/2),Math.floor(z/2))) continue;
        const key=mesh.name+' '+Math.floor(x/2)+':'+Math.floor(z/2);
        if(!list.has(key))list.set(key,[x,y,z].map(n=>n.toFixed(2)));
      }
    });
    return [...list];
  });
  console.log('Solid scenery vertices within playable grid below 4.5 m',obstacles);
  await page.locator('#menu [data-open=set]').click();
  await shot('settings');
  await page.locator('.set .rows').evaluate(el=>el.scrollTop=el.scrollHeight);
  await shot('settings-more');
  await page.locator('.set .rows').evaluate(el=>el.scrollTop=0);
  for(const q of ['competitive','ultra','high']){
    await page.locator('[data-k=quality] [data-v='+q+']').click({timeout:3500});
    await frames(4);
  }
  await page.locator('#sheet header .go').click();
  await page.evaluate(()=>{
    game.begin(); game.me.drawAt=-4;
  });
  await frames(18);
  await shot('spawn');
  await page.evaluate(()=>{game.mode('pause');game.me.drawAt=-4;document.querySelector('#ui').style.visibility='hidden'});
  const views={mid:[41,1.8,58,-.54,-.055],long:[15,1.57,74,0,0],site:[13,1.42,36,-.46,.105],
    indoor:[32,1.42,45,.51,-.06],defence:[46,1.55,4,3.14,-.04],east:[81,2,37,.44,0],sun:[39,1.7,55,-.58,.35]};
  for(const [name,view] of Object.entries(views)){
    await page.evaluate(v=>game.look3=v,view);
    await shot(name);
  }
  await page.evaluate(()=>{
    game.look3=null;
    Object.assign(game.me,{x:41,z:57,y:0,yaw:0,cur:1});
    game.look.yaw=0;
    game.look.pitch=-.085;
  });
  for (const [label,x,y,z,yaw,pitch] of [
    ['roots',9.51,0,35.6,-.66,.196],['arch',11.38,0,35.4,-.64,.165],['terrace',12,1.2,19,-1.78,.175],
    ['approach',15,0,39,-.39,.18],['canopy',23,0,29,.68,.49],
    ['cave',84,0,34,.68,.14],['gorge',42,0,58,-.38,.26],
    ['base',46,0,78,.28,.16],['north',48,0,6,3.14,.18],['stream',78.5,0,28,-.38,.054],
    ['landing',53,0,83,.36,.25],['pad',54,0,82,0,0],['station',42,0,6,Math.PI,0],['shaft',47,0,55,-.89,.44],['balcony',84.4,2.6,18,2.58,-.06]]){
    await page.evaluate(([x,y,z,yaw,pitch])=>{
      Object.assign(game.me,{x,y,z,yaw,cur:1,prim:{id:'rifle',mag:13,res:39}});
      Object.assign(game.look,{yaw,pitch});
    },[x,y,z,yaw,pitch]);
    await shot(label);
  }
  await page.evaluate(()=>{
    Object.assign(game.me,{x:41,z:57,y:0,yaw:0});
    Object.assign(game.look,{yaw:0,pitch:-.085});
  });
  for(const id of (mode==='all'?Object.keys(W).filter(k=>k!=='bomblet'):['pistol','rifle','carbine','knife','herring'])){
    await page.evaluate(id=>{game.me.prim={id,mag:10,res:30};game.me.cur=1},id);
    await shot('weapon-'+id);
  }
  await page.evaluate(()=>{
    game.me.prim={id:'pistol'};
    game.look.yaw=0;
    game.look.pitch=0;
    const bots=game.g.players.filter(p=>p!==game.me);
    for(const [i,p] of [bots[0],bots[5],bots[1],bots[6],bots[2],bots[7],bots[3],bots[8],bots[4]].entries()){
      Object.assign(p,{alive:true,x:39+(i%3)*1.9,z:53-Math.floor(i/3)*5,yaw:3.14,y:0,armor:50,helm:i%2});
    }
  });
  await shot('players');
  await page.evaluate(()=>{
    game.me.prim={id:'carbine',mag:0,res:30};
    game.me.reloadStart=game.g.time-.52;
    game.me.reloadEnd=game.g.time+.48;
  });
  await shot('reload');
  await page.evaluate(()=>{
    game.me.reloadEnd=0;
    game.me.prim={id:'pistol'};
    game.me.shotAt=game.g.time-.047;
  });
  await shot('slide');
  await page.evaluate(()=>game.me.shotAt=-10);
  await page.evaluate(()=>{
    game.fx.burst({x:40,y:1,z:51,w:{blast:3,rocket:true}});
    game.fx.flash([39,1.46,53]);
    game.fx.line([39,1.46,53],[42,1.4,48],0xffd393,.014,.19);
    game.fx.impact({x:44.95,y:1.55,z:50,nx:-1,ny:0,nz:0,m:'block'});
    game.fx.update(game.g,.094,game.stage.cam.position);
  });
  await page.screenshot({path:dir+'/blast.jpg',quality:94});
  await page.evaluate(()=>{
    game.fx.clear();
    game.g.clouds.push({kind:'poison',x:40,y:0,z:46,r:5.6,t0:game.g.time-2,t1:game.g.time+9});
    game.me.prim={id:'herring'};
  });
  await shot('stench');
  for(const preset of ['competitive','low','medium','ultra','high']){
    await page.evaluate(([settings,preset])=>{
      Object.assign(game.opt,settings,{auto:0,cap:0,quality:preset});
      game.apply();
    },[PRESET[preset],preset]);
    await shot('stench-'+preset);
  }
  await page.evaluate(()=>{
    game.g.clouds.length=0;
    game.g.clouds.push({kind:'fog',x:40,y:0,z:46,r:3.9,t0:game.g.time-2,t1:game.g.time+11});
  });
  await shot('fog');
  await page.evaluate(()=>{
    document.querySelector('#ui').style.visibility='';
    game.hud.shop(true); game.hud.about('herring');
  });
  await shot('shop');
  const overflow=await page.locator('#shop').evaluate(root=>root.scrollWidth-root.clientWidth);
  if(overflow>1)throw Error('Shop overflows by '+overflow);
  if(obstacles.length)throw Error('Solid forest geometry in the playable grid');
  }
  if(failures.length) throw Error(failures.slice(0,4).join('\n'));
  console.log('OK',dir);
} finally {
  await browser?.close();
  await server.close();
}

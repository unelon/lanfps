// Run after building the release and the git archive described in GRAFIK.md.
// Serve both clients in the same isolated origin, alternating server versions.
import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const destination='qa/mixed';
cpSync('qa/oldgame/dist',destination+'/old',{recursive:true});
cpSync('dist',destination+'/new',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']});
const errors=[];
const until=(page,fn)=>page.waitForFunction(fn,null,{timeout:6500});
try{
  for(const old of [true,false]){
    const label=old?'original server':'Udpost 07 server';
    const server=await preview({root:old?'qa/oldgame':'.',build:{outDir:process.cwd()+'/'+destination},
      preview:{host:'127.0.0.1',port:54218,strictPort:true}});
    const pages=[];
    try{
      for(const path of (old?['old','new']:['new','old'])){
        const p=await browser.newPage({viewport:{width:960,height:600}});
        pages.push(p);
        p.on('pageerror',err=>errors.push(err.message));
        await p.addInitScript(()=>{HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.resolve()});
        await p.goto(server.resolvedUrls.local[0]+path+'/index.html');
        await p.waitForFunction(()=>window.__ready,null,{timeout:24000});
        await p.evaluate(()=>{game.net.want=true;game.net.open()});
        await until(p,()=>game.net.ok);
        if(pages.length===1)await p.evaluate(()=>game.net.send({k:'make',who:'Host',name:'Classic',map:'arena'}));
        else{
          await until(p,()=>game.net.rooms.length>0);
          await p.evaluate(()=>game.net.send({k:'join',who:'Guest',id:game.net.rooms[0].id}));
        }
        await until(p,()=>game.g.net && game.sides.open);
        await p.evaluate(team=>game.side(team),pages.length===1?'atk':'def');
        await until(p,()=>game.me?.alive && !game.me.ghost);
        assert.equal(await p.evaluate(()=>!!game.g.herringRoom),false);
      }
      for(const p of pages){
        await until(p,()=>game.g.players.length===2);
        await p.evaluate(()=>game.g.buy(game.me,'poison'));
        await until(p,()=>game.me.nades.includes('poison'));
        await p.evaluate(()=>game.g.select(game.me,4));
        await until(p,()=>game.g.held(game.me)?.id==='poison');
      }
      await pages[0].waitForTimeout(500);
      for(const p of pages){
        await p.evaluate(()=>{game.look.pitch=-1.42;game.fire(true)});
        await until(p,()=>game.me.draw>.3);
        await p.evaluate(()=>game.fire(false));
      }
      for(const p of pages){
        await until(p,()=>game.g.clouds.filter(c=>c.kind==='poison'&&c.r===3.7).length===2 && game.me.hp<100);
        console.log(label,await p.evaluate(()=>[location.pathname,game.g.players.length,game.g.clouds.length,game.me.hp]));
      }
      assert.deepEqual(errors,[]);
    }finally{
      for(const p of pages) await p.close();
      await server.close();
    }
  }
}finally{await browser.close()}

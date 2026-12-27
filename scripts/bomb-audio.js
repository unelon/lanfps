import assert from 'node:assert/strict';

// Exercise the real Web Audio nodes and simulation clock in a disposable match.
export async function testBombAudio(page) {
  const wait=(fn,timeout=8000)=>page.waitForFunction(fn,null,{timeout});
  await page.locator('#menu .go:not(.alt)').click();
  await wait(()=>game.snd.files.has('bombe-riser.mp3') && game.snd.c.state==='running');
  await page.evaluate(()=>{
    const {snd}=game;
    const buffer=snd.files.get('bombe-riser.mp3');
    const play=snd.play.bind(snd);
    snd.play=(name,at,options)=>{
      const s=play(name,at,options);
      if(s && s.buffer===buffer) {
        const t=snd.c.currentTime;
        window.log.starts.push({age:game.g.time-game.g.objective.t0,offset:options.offset,
          clock:t,rate:s.playbackRate.value,bus:options.bus});
        const data=window.log;
        s.addEventListener('ended',()=>data.ends.push(snd.c.currentTime-t));
      }
      return s;
    };
    window.plant=()=>{
      game.begin({seed:410,side:'atk'});
      const {g,me,key}=game;
      window.log={starts:[],ends:[],duration:buffer.duration};
      for(const p of g.players) {
        if(p.brain)p.brain.think=()=>{};
        p.bomb=p===me;
      }
      Object.assign(g,{phase:'live',phaseEnd:g.time+110,liveAt:g.time,objective:{state:'carried',by:me}});
      Object.assign(me,{x:22,z:26,y:0,ground:true});
      const on=g.on;
      g.on=e=>{
        if(e.type==='planted')log.planted=g.time;
        if(e.type==='explode'){
          log.explosion=g.time;
          const s=log.starts.at(-1);
          log.trackAtExplosion=snd.c.currentTime-s.clock+s.offset;
        }
        on(e);
      };
      key.use=true;
    };
    plant();
  });
  await wait(()=>game.me.use?.kind==='plant');
  assert.equal(await page.evaluate(()=>log.starts.length),0);
  await wait(()=>log.planted && game.snd.riser);
  await page.evaluate(()=>{game.key.use=false});
  await wait(()=>log.explosion,50000);
  await wait(()=>!game.snd.riser && log.ends.length>0);
  const a=await page.evaluate(()=>window.log);
  console.log('Bomb audio',a);
  assert.ok(a.duration>45 && a.duration<46);
  assert.ok(Math.abs(a.explosion-a.planted-40)<.017);
  assert.ok(Math.abs(a.trackAtExplosion-40)<.08);
  assert.ok(a.starts[0].age<.05 && Math.abs(a.starts[0].offset-a.starts[0].age)<.001);
  assert.ok(a.starts.every(s=>s.rate===1 && s.bus==='music'));
  assert.ok(Math.abs(a.ends.at(-1)+a.starts.at(-1).offset-a.duration)<.1);

  await page.evaluate(()=>plant());
  await wait(()=>log.planted && game.snd.riser);
  await page.evaluate(()=>{game.key.use=false;game.mode('pause')});
  await wait(()=>!game.snd.riser && log.ends.length>0);
  await page.evaluate(()=>{
    // Simulate arriving midway through a planted round.
    game.g.time+=14;
    game.mode('play');
  });
  await wait(()=>game.snd.riser && log.starts.at(-1).offset>=14);
  await page.evaluate(()=>{
    const {g}=game, p=g.players.find(q=>q.team==='def');
    Object.assign(p,{x:g.objective.x,y:g.objective.y,z:g.objective.z,ground:true,kit:true});
    p.cmd={use:true};
  });
  await wait(()=>game.g.objective.state==='defused' && !game.snd.riser && log.ends.length===log.starts.length);
  const b=await page.evaluate(()=>window.log);
  assert.equal(b.explosion,undefined);
  assert.ok(b.starts.at(-1).offset<15);
  console.log('Pause, seek and defuse',b);
}

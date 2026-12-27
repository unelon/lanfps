import assert from 'node:assert/strict';

export async function testControls(page,shot) {
  const wait=fn=>page.waitForFunction(fn,null,{timeout:6000});
  await page.locator('#menu [data-open=set]').click();
  await page.locator('[data-tab="1"]').click();
  const field=page.locator('[data-k=zsens] input[type=number]');
  await field.fill('0.818');
  await field.press('Tab');
  await shot('sensitivity');
  for(const [slot,delta] of [[1,-100],[2,100]]) {
    await page.locator('[data-key=jump][data-slot="'+slot+'"]').click();
    await page.mouse.wheel(0,delta);
    await page.waitForTimeout(210);
  }
  await shot('controls');
  assert.deepEqual(await page.evaluate(()=>game.opt.keys.jump),['Space','WheelUp','WheelDown']);
  await page.locator('[data-act=wheelJump]').click();
  await page.reload();
  await page.waitForFunction(()=>window.__ready,null,{timeout:24000});
  const settings=await page.evaluate(()=>({ratio:game.opt.zsens,jump:game.opt.keys.jump,prev:game.opt.keys.prev,next:game.opt.keys.next}));
  assert.deepEqual(settings.jump,['Space','WheelUp','WheelDown']);
  assert.ok(!settings.prev.includes('WheelUp')&&!settings.next.includes('WheelDown'));
  assert.equal(settings.ratio,.818);
  await page.locator('#menu .go:not(.alt)').click();
  await wait(()=>game.me && game.snd.files.size===4 && game.snd.c.state==='running');
  const zoom=await page.evaluate(()=>{
    const canvas=document.querySelector('#view');
    Object.defineProperty(document,'pointerLockElement',{get:()=>canvas,configurable:true});
    const result=[];
    for(const level of [0,1,2]){
      game.me.zoom=level;
      const yaw=game.look.yaw;
      window.dispatchEvent(new MouseEvent('mousemove',{movementX:100}));
      result.push(yaw-game.look.yaw);
    }
    game.me.zoom=0;
    game.g.phase='live';
    game.g.phaseEnd=game.g.time+60;
    game.g.liveAt=game.g.time;
    const snd=game.snd, play=snd.play.bind(snd);
    window.testAudio=[];
    snd.play=(name,at,...rest)=>{
      const s=play(name,at,...rest);
      if(!at && s)testAudio.push([...snd.files].find(([,v])=>v===s.buffer)[0]);
      return s;
    };
    return result;
  });
  assert.ok(Math.abs(zoom[1]/zoom[0]-.46*.818)<1e-6);
  assert.ok(Math.abs(zoom[2]/zoom[0]-.20*.818)<1e-6);
  for(const key of [0,-100,100]){
    await wait(()=>game.me.ground && !game.me.wasJump);
    if(key)await page.mouse.wheel(0,key);
    else await page.keyboard.press('Space');
    await wait(()=>game.me.vy>1);
    await wait(()=>game.me.ground);
    await page.evaluate(()=>game.g.hurt(game.me,null,1,'pistol'));
  }
  const sounds=await page.evaluate(()=>({played:testAudio,decoded:[...game.snd.files].map(([key,b])=>[key,b.duration])}));
  assert.equal(sounds.played.filter(k=>k==='jump.mp3').length,3);
  assert.equal(sounds.played.filter(k=>k.startsWith('av-')).length,3);
  assert.ok(sounds.decoded.every(([,duration])=>duration>0));
  console.log({settings,zoom},JSON.stringify(sounds));
}

import assert from 'node:assert/strict';

// Two independent clients against a temporary Vite preview server on loopback.
export async function testLAN(host,browser,dir){
  const guest=await browser.newPage({viewport:{width:960,height:600}});
  const errors=[];
  guest.on('pageerror',err=>errors.push(err.message));
  await guest.addInitScript(()=>{HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.resolve()});
  await guest.goto(host.url());
  const until=async(page,check)=>page.waitForFunction(check,null,{timeout:5500});
  for(const p of [host,guest]) {
    await p.waitForFunction(()=>window.__ready,null,{timeout:24000});
    await p.locator('#menu [data-open=net]').click();
    await until(p,()=>game.net.ok);
    await p.locator('.lob input[name=who]').fill(p===host?'Harbor':'Pilot');
  }
  await host.locator('.lob input[name=srv]').fill('Smoke test');
  await host.locator('.lob input[name=fish]').check();
  await host.screenshot({path:dir+'/lobby.jpg'});
  await host.locator('.lob [type=submit]').click();
  await until(host,()=>game.g.net && game.sides.open);
  console.log('Room:',await host.evaluate(()=>game.net.room.name));
  await guest.locator('.lob [data-join]').click({timeout:5000});
  await until(guest,()=>game.g.net && game.sides.open);
  for(const p of [host,guest]){
    assert.equal(await p.evaluate(()=>game.g.herringRoom),true);
    await p.evaluate(side=>game.side(side),p===host?'atk':'def');
    await until(p,()=>game.me?.alive && !game.me.ghost);
  }
  await until(host,()=>game.g.players.length===2);
  await host.evaluate(()=>game.hud.shop(true));
  const item=host.locator('#shop [data-id=poison]');
  assert.match(await item.innerText(),/Surströmming/);
  assert.equal(await host.locator('#shop [data-id=herring]').count(),0);
  await item.click();
  await until(host,()=>game.me.nades.includes('poison'));
  await host.evaluate(()=>{game.hud.shop(false);game.g.select(game.me,4);});
  await until(host,()=>game.g.held(game.me)?.id==='poison');
  await host.waitForTimeout(500);
  await host.screenshot({path:dir+'/lan-tin.jpg'});
  await host.evaluate(()=>{game.look.pitch=-1.42;game.fire(true)});
  await until(host,()=>game.me.draw>.3);
  await host.evaluate(()=>game.fire(false));
  for (const p of [host,guest]) await until(p,()=>game.g.clouds.some(c=>c.kind==='poison'&&c.r===5.6));
  await until(host,()=>game.me.poisonKind==='herring' && game.me.stenchAt>0 && Math.abs(game.stage.cam.rotation.z)>.02);
  await host.screenshot({path:dir+'/lan-wave.jpg'});
  const evidence=await host.evaluate(()=>({hp:game.me.hp,hit:game.me.stenchAt,
    roll:game.stage.cam.rotation.z,push:game.me.jolt,server:game.net.room.name}));
  assert.equal(evidence.hp,100);
  await until(host,()=>game.g.time-game.me.stenchAt>3.1 && Math.abs(game.stage.cam.rotation.z)<.001);
  assert.equal(await host.evaluate(()=>game.me.stenchAt),evidence.hit);
  assert.deepEqual(errors,[]);
  console.log('Two clients saw the cloud. Camera recovered.',evidence);
  await guest.close();
}

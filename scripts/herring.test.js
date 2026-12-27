import {test} from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { room } from '../src/net/match.js';
import { slow } from '../src/net/wire.js';
import { FISH_ROOM, STENCH, isStench, sway, skinId } from '../src/sim/herring.js';
import { W } from '../src/sim/weapons.js';

function land(g,p,id,x=15,z=45) {
  g.thrown=[{id,x,y:.08,z,vx:0,vy:-5,vz:0,by:p}];
  g.stepThrown(1/64);
  const c=g.clouds.at(-1);
  assert.ok(c);
  g.time+=1;
  return c;
}
test('buy, select and throw a single tin in a bot match',()=>{
  const g=new Game({human:'test',seed:25}), p=g.me;
  const before=p.money;
  assert.ok(g.buy(p,'herring'));
  assert.equal(p.money,before-W.herring.cost);
  assert.equal(g.buy(p,'herring'),false);
  g.select(p,4);
  assert.equal(g.held(p).id,'herring');
  g.lob(p,'herring',.5);
  assert.equal(p.nades.length,0);
  for(let i=0;i<180;i++){g.time+=1/64;g.stepThrown(1/64);}
  assert.equal(g.thrown.length,0);
  assert.equal(g.clouds.length,1);
  assert.ok(isStench(g.clouds[0]));
  assert.ok(g.clouds[0].r>3.9);
});
test('entry pushes once, then re-arms outside, no damage, exact three second envelope',()=>{
  const g=new Game({human:'test',seed:12}),p=g.me;
  const c=land(g,p,'herring');
  Object.assign(p,{x:21,y:0,z:45,vx:0,vz:0});
  g.stepClouds(.01);
  assert.equal(p.vx,0);
  p.x=20;
  g.stepClouds(.01);
  assert.equal(p.vx,STENCH.impulse);
  assert.equal(p.poisonAt,g.time);
  assert.equal(p.hp,100);
  const t=p.stenchAt;
  g.time+=.5;
  g.stepClouds(.01);
  assert.equal(p.stenchAt,t);
  assert.equal(p.vx,STENCH.impulse);
  assert.ok(sway(t+.5,t)>0 && sway(t+2.99,t)>0);
  assert.equal(sway(t+3,t),0);
  p.x=22;g.stepClouds(.01);p.x=12;g.stepClouds(.01);
  assert.equal(p.stenchAt,g.time);
  assert.equal(p.vx,0);
  g.time=c.t1+.01;
  g.stepClouds(.01);
  assert.equal(g.clouds.length,0);
});
test('the growing front cannot catch the same player twice after the first shove',()=>{
  const g=new Game({human:'test'}), p=g.me;
  const c=land(g,p,'herring');
  Object.assign(p,{x:16,y:0,z:45,vx:0,vz:0});
  g.time=c.t0+.2;
  g.stepClouds(.01);
  const first=p.stenchAt;
  assert.equal(first,g.time);
  p.x=18;
  g.time+=.1;
  g.stepClouds(.01);
  g.time+=.35;
  g.stepClouds(.01);
  assert.equal(p.stenchAt,first);
});

test('gas cannot push through a wall or affect a spectator',()=>{
  const g=new Game({human:'test'}),p=g.me;
  land(g,p,'herring',29,41);
  Object.assign(p,{x:27,y:0,z:38.2,vx:0,vz:0});
  g.stepClouds(.01);
  assert.equal(p.stenchAt,-9);
  p.x=30;p.z=41;p.ghost=true;
  g.stepClouds(.01);
  assert.equal(p.stenchAt,-9);
});
test('ordinary LAN room sells the tin next to the gas, which still does damage',()=>{
  room.name='Arena';room.open('arena');
  const g=room.g;
  const p=g.enlist('guest',0,true);
  g.strip(p);
  Object.assign(p,{x:16,y:0,z:45,alive:true,hp:100,money:800});
  assert.equal(g.buy(p,'herring'),true);
  assert.equal(skinId(g,'poison'),'poison');
  assert.equal(land(g,p,'poison').r,3.7);
  g.stepClouds(.26);
  assert.ok(p.hp<100);
});
test('opt-in LAN room uses old inventory and throw ids with server-side push',()=>{
  room.name=FISH_ROOM+'Squad';room.open('arena');
  const g=room.g,p=g.enlist('guest',0,true);
  g.strip(p);
  Object.assign(p,{x:16,y:0,z:45,alive:true,hp:100,vx:0,vz:0,money:800});
  assert.equal(g.buy(p,'poison'),true);
  assert.equal(skinId(g,'poison'),'herring');
  assert.deepEqual(slow(p,g.time).po,['poison']);
  assert.ok(isStench(land(g,p,'poison')));
  g.stepClouds(.01);
  assert.equal(p.hp,100);
  assert.equal(p.vx,STENCH.impulse);
  assert.equal(slow(p,g.time).pk,'herring');
});

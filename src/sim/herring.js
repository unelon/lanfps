import { SHOVE_MAX } from './weapons.js';

export const FISH_ACTIVE='FISK.07 - ';
// A regular room always keeps its original rules. A host may opt into the
// alternate gas grenade. Its existing wire id stays "poison" in those rooms.
export const FISH_ROOM='FISK - ';
export const STENCH={radius:5.6,duration:11,impulse:SHOVE_MAX,dizzy:3,grow:.68};
export const isStench=c=>c.kind==='poison' && c.r===STENCH.radius;
export const skinId=(game,id)=>game.herringRoom && id==='poison'?'herring':id;

export function openTin(game, s, floor) {
  game.clouds.push({kind:'poison', x:s.x, y:floor, z:s.z, r:STENCH.radius,
    t0:game.time,t1:game.time+STENCH.duration,by:s.by,acc:{}});
  game.emit('cloud',{kind:'poison',x:s.x,y:floor,z:s.z});
}
export function stenchRadius(c,t) {
  return c.r*Math.min(1,Math.max(0,(t-c.t0)/STENCH.grow),Math.max(0,(c.t1-t)/.55));
}
// Check entry rather than occupancy. Do not propel a player every tick.
// Avoid a push through solid cover, including the wall behind a landing tin.
export function stepStench(game, c) {
  const r=stenchRadius(c,game.time);
  if(!r) return;
  for(const p of game.players) {
    const dx=p.x-c.x, dz=p.z-c.z, d=Math.hypot(dx,dz);
    const y=p.y+p.h*.5;
    const inside=p.alive && !p.ghost && Math.hypot(d,(y-c.y-1.18)*1.58)<r &&
      game.world.clear(c.x,c.y+.48,c.z,p.x,y,p.z);
    if(!inside) {
      // A shove can carry the player ahead of the expanding edge.
      // Wait for the full cloud before arming another entry.
      if(game.time-c.t0>=STENCH.grow || !p.alive) delete c.acc[p.id];
      continue;
    }
    if(c.acc[p.id]) continue;
    c.acc[p.id]=true;
    const dir=d>.025?[dx,0,dz]:[Math.sin(p.yaw),0,Math.cos(p.yaw)];
    game.shove(p,dir,STENCH.impulse,'body');
    p.poisonKind='herring';
    p.poisonAt=game.time;
    p.stenchAt=game.time;
  }
}
export function sway(time,hit) {
  const age=time-hit;
  if(!(age>=0 && age<STENCH.dizzy)) return 0;
  return Math.min(1,age/.14,(STENCH.dizzy-age)/.67);
}

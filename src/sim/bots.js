// Bot minds. A Brain drives one player through the same inputs a person has.
// A Council makes the plan for a whole team each round.
import { W, BUILD, TRAP, MAYFLY, spreadOf } from './weapons.js';
const LOB = 20;
import { sites, spawns, holds, routes, lobs, map, zoneName } from './map.js';

// grenades that do no harm
const SOFT = ['fog', 'slowfield', 'bigfart'];
const TAU = Math.PI * 2,
  wrap = (a) => {
    a = (a + Math.PI) % TAU;
    if (a < 0) a += TAU;
    return a - Math.PI;
  };
const pick = (r, a) => a[Math.floor(r() * a.length)];
// on the plan, but someone a whole floor away is far
const dist = (a, b) => {
  const y = Math.abs((a.y || 0) - (b.y || 0));
  return Math.hypot(a.x - b.x, a.z - b.z, y > 3.7 ? y * 2.5 : 0);
};
const V = ([x, z, y = 0]) => ({ x, y, z });
const siteOf = (p) => {
  const [A, B] = [sites.A.center, sites.B.center],
    off = (c) => (c[2] === undefined && !A[2] && !B[2] ? 0 : Math.abs((p.y || 0) - (c[2] || 0)) * 5),
    a = Math.hypot(p.x - A[0], p.z - A[1]) + off(A),
    b = Math.hypot(p.x - B[0], p.z - B[1]) + off(B);
  return Math.min(a, b) > 30 ? null : a < b ? 'A' : 'B';
};

export const SKILL = [
  // wit: how often they think of the clever thing, such as cover, a quiet step or a grenade at the right moment
  { name: 'Easy', react: 0.8, turn: 4, err: 0.1, track: 1.6, comp: 0.15, hear: 0.4, wit: 0.4 },
  { name: 'Normal', react: 0.6, turn: 5.5, err: 0.068, track: 2.3, comp: 0.3, hear: 0.6, wit: 0.75 },
  { name: 'Hard', react: 0.34, turn: 8, err: 0.038, track: 3.8, comp: 0.55, hear: 0.85, wit: 1 },
];

export class Council {
  constructor(g, team) {
    this.g = g;
    this.team = team;
    this.wins = { A: 1, B: 1 };
  }
  get bots() {
    return this.g.players.filter((p) => p.team === this.team && p.brain && p.alive);
  }
  newRound() {
    const g = this.g,
      r = g.rand;
    this.size = g.players.filter((p) => p.team === this.team).length;
    this.foes = g.players.length - this.size;
    this.spots = new Map();
    this.sent = null;
    this.go = false;
    this.goAt = 0;
    this.intel = [];
    this.shareAt = 0;
    this.inAt = new Map();
    this.ready = false;
    // the places a foe is likely to stand: worth a glance on the way past
    const at = ([x, z, h]) => {
      const n = g.nav.ground(x, z, h);
      return { x, y: n ? n.y : 0, z };
    };
    this.angles =
      this.team === 'atk'
        ? ['A', 'B', 'M'].flatMap((k) => holds.def[k].map((h) => at(h.p)))
        : ['A', 'B'].flatMap((k) => [...routes[k].flatMap((o) => o.w.map(at)), ...holds.atk[k].map((h) => at(h.p))]);
    const all = g.players.filter((p) => p.team === this.team && p.brain);
    all.sort(() => r() - 0.5);
    if (this.team === 'atk') {
      this.site = r() < 0.5 ? 'A' : 'B';
      const s = r();
      this.style = s < 0.28 ? 'rush' : s < 0.62 ? 'split' : 'slow';
      this.goAt = this.style === 'rush' ? 0 : this.style === 'split' ? 11 + r() * 12 : 22 + r() * 20;
      const main = Math.floor(r() * 3),
        side = (main + 1 + Math.floor(r() * 2)) % 3;
      all.forEach((p, i) => {
        p.brain.route = routes[this.site][this.style === 'rush' ? main : i < 3 ? main : side];
        p.brain.leg = 0;
      });
      this.lead = main;
    } else {
      const plan = pick(
        r,
        map.plans || [
          ['A', 'A', 'M', 'B', 'B'],
          ['A', 'A', 'M', 'B', 'B'],
          ['A', 'M', 'M', 'B', 'B'],
          ['A', 'A', 'A', 'B', 'B'],
          ['A', 'A', 'M', 'B', 'B'],
          ['A', 'A', 'B', 'B', 'B'],
        ],
      ).slice();
      plan.sort(() => r() - 0.5);
      const taken = {};
      all.forEach((p, i) => {
        const s = plan[i % 5];
        p.brain.post = s;
        const free = holds.def[s].filter((h) => !taken[h.p]);
        const h = pick(r, free.length ? free : holds.def[s]);
        taken[h.p] = 1;
        p.brain.hold = h;
      });
    }
  }
  // a place in the plan for one who came later
  brief(p) {
    const r = this.g.rand;
    if (this.team === 'atk') {
      p.brain.route = pick(r, routes[this.site]);
      p.brain.leg = 0;
      return;
    }
    const n = { A: 0, B: 0, M: 0.6 };
    for (const q of this.bots) if (q !== p && q.brain.post) n[q.brain.post]++;
    const s = Object.keys(n).sort((a, b) => n[a] - n[b])[0],
      free = holds.def[s].filter((h) => !this.bots.some((q) => q !== p && q.brain.hold === h));
    p.brain.post = s;
    p.brain.hold = pick(r, free.length ? free : holds.def[s]);
  }
  spot(q, by) {
    const now = this.g.time,
      last = this.spots.get(q.id);
    this.spots.set(q.id, { t: now, x: q.x, y: q.y, z: q.z, bomb: q.bomb, q });
    if (!last || now - last.t > 9) this.g.say(by, `${q.bomb ? 'The bomb is' : 'Contact'} at ${zoneName(q.x, q.z, q.y)}!`);
  }
  death(q, p) {
    this.spots.delete(q.id);
    if (q.team !== this.team || !p) return;
    this.intel.push({ t: this.g.time, x: p.x, y: p.y, z: p.z });
    // a friend falls close by: strike back at once, while the killer still looks the other way
    for (const b of this.bots) {
      const m = b.brain,
        d = dist(b, q);
      if (b === q || m.target || d > 17 || b.use || this.g.rand() > m.sk.wit * 0.85) continue;
      m.heard = { x: p.x, y: p.y, z: p.z, t: this.g.time, d: dist(b, p), kind: 'trade' };
      if (b.hp > 35 && d < 14 && b.brain.mates(18) + 1 >= this.recent(2).length) {
        m.push = { x: p.x, y: p.y, z: p.z, t: this.g.time + 3 };
        m.hide = null;
        m.noHide = this.g.time + 1.5;
      }
    }
  }
  recent(age) {
    const o = [];
    for (const s of this.spots.values()) if (this.g.time - s.t < age && s.q.alive) o.push(s);
    return o;
  }
  // where foes may be looking from, for choosing a way round them
  threats() {
    const L = this.recent(7).map((s) => ({ x: s.x, z: s.z }));
    for (const i of this.intel) if (this.g.time - i.t < 9) L.push(i);
    return L.length ? L.slice(-4) : null;
  }
  // places friends already use
  taken(p) {
    const o = [];
    for (const q of this.g.players)
      if (q !== p && q.alive && q.team === this.team) {
        o.push(q);
        const h = q.brain?.hide?.at;
        if (h) o.push(h.hide);
        if (q.brain?.stand) o.push(q.brain.stand);
      }
    return o;
  }
  // the last corner before a site: wait for the others and go in as one
  enter(p) {
    const b = p.brain,
      R = b.route,
      t = this.inAt.get(R);
    if (t) return true;
    const pals = this.bots.filter((q) => q !== p && q.brain.route === R);
    b.waitT ||= this.g.time + 5 + this.g.rand();
    if (!pals.length || pals.every((q) => q.brain.leg >= b.leg && dist(q, p) < 13) || this.g.time > b.waitT || this.g.phaseEnd - this.g.time < 34) {
      this.inAt.set(R, this.g.time);
      return true;
    }
    return false;
  }
  think() {
    const g = this.g;
    if (g.time < this.shareAt) return;
    this.shareAt = g.time + 0.4;
    if (g.phase !== 'live' && g.phase !== 'planted') return;
    const t = g.time - g.liveAt;
    if (this.team === 'atk') {
      if (!this.go && g.phase === 'live') {
        const lost = this.size - g.alive('atk');
        if (t > this.goAt || (lost >= 1 && t > 8) || g.alive('def') <= this.foes * 0.6) {
          this.go = true;
          if (this.goAt > 0) {
            const b = this.bots[0];
            if (b) g.say(b, `Go! ${sites[this.site].name}!`);
          }
        }
      }
      // the bomb decides: if a person carries it somewhere, follow
      const c = g.objective.by;
      if (g.objective.state === 'carried' && c?.human && t > 15) {
        const s = siteOf(c);
        if (s && s !== this.site && dist(c, V(sites[s].center)) < 20) {
          this.site = s;
          this.go = true;
          for (const b of this.bots) b.brain.route = null;
        }
      }
      if (this.fetch && (!this.fetch.alive || g.objective.state !== 'dropped')) this.fetch = null;
      if (g.objective.state === 'dropped') {
        const o = g.items.find((i) => i.it.id === 'bomb');
        if (o) {
          let b = null,
            bd = 1e9;
          for (const p of this.bots) {
            const d = dist(p, o);
            if (d < bd) {
              bd = d;
              b = p;
            }
          }
          this.fetch = b;
          this.fetchAt = o;
        }
      }
    } else if (g.phase === 'live' && (!this.sent || (map.levels && g.time - this.sentAt > 2.5))) {
      const n = { A: 0, B: 0 };
      for (const s of this.recent(7)) {
        const k = siteOf(s);
        if (k) n[k] += s.bomb ? 3 : 1;
      }
      for (const k of ['A', 'B'])
        if (n[k] >= 2 && k !== this.sent && (!this.sent || n[k] > n[this.sent])) {
          this.sent = k;
          this.sentAt = g.time;
          const o = k === 'A' ? 'B' : 'A';
          let kept = 0;
          for (const p of this.bots)
            if (p.brain.post === k) continue;
            else if (p.brain.post === o && n[k] < 4 && !kept++) continue;
            else p.brain.moveTo(k, 0.2 + g.rand() * 0.8);
          const b = this.bots.find((p) => p.brain.post === k);
          if (b) g.say(b, `They are coming to ${sites[k].name}!`);
        }
    } else if (this.sent && g.phase === 'live' && g.time - this.sentAt > 22 && !this.recent(12).length) this.sent = null;
    if (this.team === 'def' && g.phase === 'planted') {
      const r = g.objective,
        foes = g.alive('atk'),
        left = r.end - g.time;
      if (this.defuser && (!this.defuser.alive || !this.defuser.brain || this.defuser.brain.save)) this.defuser = null;
      let best = null,
        bd = 1e9;
      for (const p of this.bots) {
        const d = dist(p, r) - (p.fast ? 20 : p.kit ? 12 : 0) + (p === this.defuser ? -6 : 0);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      this.defuser = best;
      // take the site back together, unless the bomb is about to go off
      if (!this.ready) {
        const L = g.players.filter((p) => p.alive && p.team === 'def');
        this.ready = !foes || left < 28 || L.every((p) => p.brain?.save || dist(p, r) < 27) || L.filter((p) => dist(p, r) < 27).length > foes;
      }
      for (const p of this.bots) {
        const need = (dist(p, r) * 1.25) / 5.7 + g.defuseTime(p);
        p.brain.save = need > left + 0.5 && !(r.defuser && r.defuser.use) ? true : left < 3.2 && !r.defuser?.use ? true : false;
      }
      this.calm = !foes;
    }
  }
}

export class Brain {
  constructor(g, p) {
    this.g = g;
    this.p = p;
    this.salt = g.rand() * 10;
    this.aimYaw = 0;
    this.aimPitch = 0;
  }
  get council() {
    return this.g.councils[this.p.team];
  }
  sharpen() {
    const s = SKILL[this.g.skill],
      k = 1 + this.p.skillOff * 0.4;
    this.sk = { ...s, react: s.react * k, err: s.err * k, turn: s.turn / k };
  }
  wit(k = 1) {
    return this.g.rand() < this.sk.wit * k;
  }
  newRound() {
    const g = this.g,
      p = this.p;
    this.sharpen();
    Object.assign(this, {
      path: null,
      goal: null,
      target: null,
      seenAt: 0,
      lost: null,
      visible: false,
      errX: 0,
      errY: 0,
      burst: 0,
      rest: 0,
      strafe: 1,
      strafeT: 0,
      nextSee: g.rand() * 0.1,
      stuck: 0,
      stuckT: 0,
      blindT: 0,
      save: false,
      buyAt: g.time + 0.5 + g.rand() * 4,
      delay: 0,
      hold: null,
      holdT: 0,
      afterHold: null,
      heard: null,
      crouchy: false,
      potT: g.time + 6 + g.rand() * 8,
      plan: null,
      planOk: false,
      post: null,
      late: g.rand() * 1.6,
      bought: false,
      throwing: null,
      hide: null,
      noHide: 0,
      stand: null,
      standAt: null,
      push: null,
      painT: -9,
      pain: 0,
      scan: null,
      scanT: 0,
      seenSpots: new Map(),
      shy: 0,
      exp: null,
      fid: null,
      fidT: 0,
      waitT: 0,
      clear: null,
      guard: null,
      mind: 0,
      runs: g.rand() < 0.75,
      block: null,
      blockT: 0,
      prey: null,
      preyT: 0,
      loot: null,
      lootT: 0,
      rig: null,
      rigT: g.time + 16 + g.rand() * 8,
      snag: null,
      bug: null,
      sky: null,
      skyT: g.time + 14 + g.rand() * 14,
      brollyT: 0,
    });
    this.aimYaw = p.yaw;
    this.aimPitch = 0;
    this.px = p.x;
    this.pz = p.z;
  }
  moveTo(site, delay = 0) {
    const h = holds.def[site];
    this.post = site;
    this.hold = pick(this.g.rand, h);
    this.delay = this.g.time + delay;
    this.holdT = 0;
    this.stand = null;
  }
  hear(src, kind) {
    const g = this.g,
      p = this.p;
    if (this.target || g.rand() > this.sk.hear * (kind === 'step' ? 0.5 : 0.9)) return;
    const d = dist(p, src),
      j = d * 0.12;
    // a foe who winds a weapon close by cannot shoot: now is the time
    if (kind === 'reload' && d < 11 && p.hp > 40 && !p.reloadEnd && this.wit(0.7)) {
      this.push = { x: src.x, y: src.y, z: src.z, t: g.time + 1.8 };
      if (this.hide) this.hide = null;
    }
    if (kind === 'glass' && src.id === 'blind' && this.wit(0.6)) this.shy = g.time + 0.5;
    if (this.heard?.kind === 'trade' && g.time - this.heard.t < 1.5) return;
    this.heard = { x: src.x + (g.rand() - 0.5) * j, y: src.y, z: src.z + (g.rand() - 0.5) * j, t: g.time, d, kind };
  }
  wasHit(by, how) {
    const now = this.g.time;
    if (now - this.painT > 1.2) this.pain = 0;
    this.pain++;
    this.painT = now;
    if (how === 'poison' || how === 'burn') {
      this.flee = now + 1.1;
      this.hide = null;
      return;
    }
    if (!by || by.army === this.p.army) return;
    if (!this.target) {
      this.heard = { x: by.x, y: by.y, z: by.z, t: now, d: 1, kind: 'hit' };
      if (!this.hide && !this.p.use && dist(by, this.p) > 7 && this.wit(0.7)) this.takeCover([by], 'hit');
    }
  }
  blinded(n) {
    this.blindT = this.g.time + n * 0.8;
    this.target = null;
  }

  shop() {
    const g = this.g,
      p = this.p,
      r = g.rand,
      atk = p.team === 'atk',
      buy = (id) => g.buy(p, id);
    this.bought = true;
    const early = (g.round === 1 || g.round === 13) && p.money < 2000;
    if (early) {
      const x = r();
      if (x < 0.45) buy('vest');
      else if (x < 0.6) buy('dual');
      else if (x < 0.67) buy('javelin');
      else if (x < 0.78) buy('dart');
      else if (x < 0.9) buy('bolter');
      buy(pick(r, ['blind', 'fog', 'fire', 'bouncer']));
      if (!atk) buy('kit');
      return;
    }
    const mates = g.players.filter((q) => q.team === p.team),
      avg = mates.reduce((a, q) => a + q.money, 0) / mates.length;
    const full = 3700;
    if (!p.prim) {
      const scoped = mates.filter((q) => q.prim?.id === 'sniper' || q.prim?.id === 'snipers').length;
      if (p.money >= 5900 && !scoped && r() < 0.36) buy('sniper');
      else if (p.money >= 7200 && !mates.some((q) => q.prim?.id === 'launcher') && r() < 0.3) buy('launcher');
      else if (p.money >= full) {
        const x = r();
        buy(
          x < 0.1
            ? 'arc'
            : x < 0.15
              ? 'boomerang'
              : x < 0.24 && p.money >= 4600
                ? 'cluster'
                : x < 0.32 && p.money >= 5000 && !mates.some((q) => q.prim?.id === 'charge')
                  ? 'charge'
                  : atk && x < 0.38
                    ? 'swarm'
                    : atk
                      ? x < 0.5
                        ? 'plasma'
                        : x < 0.68
                          ? 'smg'
                          : x < 0.84
                            ? 'rifle'
                            : x < 0.95
                              ? 'carbine'
                              : 'longbow'
                      : x < 0.4
                        ? 'swarm'
                        : x < 0.5
                          ? 'longbow'
                          : x < 0.6
                            ? 'rifle'
                            : x < 0.7
                              ? 'carbine'
                              : 'cryo',
        );
      } else if (p.money >= 3100 && r() < 0.6 && avg > 2900) buy(pick(r, ['longbow', 'smg', atk ? 'plasma' : 'carbine', 'carbine']));
      else if (p.money >= 2000 && ((avg < 3000 && g.streak[p.squad] < 2) || r() < 0.4))
        buy(pick(r, ['shortbow', 'shortbow', 'boomerang', 'shortbow', 'swarm', 'sonic', 'lasse', 'lasse', 'shotgun', 'hammer']));
      else if (g.score[0] + g.score[1] === 11 || Math.max(...g.score) === 12) buy(pick(r, ['smg', 'shortbow', 'boomerang']));
      else if (p.money < 2000 && r() < 0.4) buy(pick(r, ['dual', 'bolter', 'dart']));
    }
    // rich, and still with the sniper from last round: now and then one for the other hand
    if (p.prim?.id === 'sniper' && p.money >= 7500 && r() < 0.35) buy('sniper');
    if (p.prim || p.money > 3000) {
      if (p.money >= 1000) buy('helm');
      buy('vest');
    }
    if (!atk && p.money >= 9000 && r() < 0.25) buy('fastkit');
    if (!atk && p.money >= 400 && r() < 0.8) buy('kit');
    if (p.prim && !W[p.prim.id].zoom && W[p.prim.id].mode !== 'melee' && p.side?.id === 'pistol' && p.money >= 1300 && r() < (atk ? 0.2 : 0.06))
      buy('umbrella');
    if (p.prim && p.money > 900 && r() < (atk ? 0.15 : 0.35)) buy('trap');
    if (p.prim && p.money > 1700 && r() < 0.14) buy('mayfly');
    if (p.prim)
      for (const id of [
        'fog',
        'blind',
        ...[
          ['fire', 'bouncer'],
          ['slowfield', 'poison'],
          ['vortex', 'fire'],
          ['bouncer', 'bigfart'],
        ][Math.floor(r() * 4)],
        'blind',
      ])
        if (p.money > 500 && r() < 0.62) buy(id);
  }
  // ------------------------------------------------------------ senses
  look(dt) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (now < this.nextSee) return;
    this.nextSee = now + 0.08 + g.rand() * 0.04;
    this.visible = false;
    if (now < this.blindT) return;
    let best = null,
      bs = -1e9;
    for (const q of g.players) {
      if (!q.alive || q.army === p.army) continue;
      const dx = q.x - p.x,
        dz = q.z - p.z,
        d = Math.hypot(dx, dz),
        ang = Math.abs(wrap(Math.atan2(-dx, -dz) - p.yaw));
      if (ang > (q === this.target ? 1.9 : 1.0) && d > 2.5) continue;
      const part = g.sees(p, q);
      if (!part) continue;
      const s = (q === this.target ? 14 : 0) - d - ang * 12 + (q.use ? 10 : 0) - (g.shieldStops(q, [dx, 0, dz]) ? 25 : 0);
      if (s > bs) {
        bs = s;
        best = q;
        this.part = part;
      }
    }
    if (best) {
      if (best !== this.target) {
        this.push = null;
        const set = Math.hypot(p.vx, p.vz) < 1.5,
          d = dist(p, best),
          warm = this.lost && this.lost.q === best && now - this.lost.t < 2.5;
        const ang = Math.abs(wrap(Math.atan2(p.x - best.x, p.z - best.z) - p.yaw));
        const ready = !warm && set && ang < 0.16 && (this.scan || this.standAt || this.hide);
        this.seenAt =
          now +
          this.sk.react * (warm ? 0.45 : ready ? (g.phase === 'live' ? 0.72 : 0.95) : 1) * (set ? 0.55 : 1.45) * (0.8 + g.rand() * 0.5) +
          d * 0.0022 +
          ang * 0.06;
        const e = this.sk.err * (warm ? 1 : set ? 1.3 : 2.4);
        this.errX = (g.rand() - 0.5) * 2 * e;
        this.errY = (g.rand() - 0.5) * e;
        this.headish = g.rand() < [0.01, 0.04, 0.12][g.skill];
        this.crouchy = d > 14 && g.rand() < 0.3;
        this.rest = 0;
        this.burst = 0;
      }
      this.target = best;
      this.visible = true;
      this.lost = { q: best, x: best.x, y: best.y, z: best.z, vx: best.vx, vz: best.vz, t: now };
      if (now > this.seenAt - 0.1) this.council.spot(best, p);
    } else if (this.target && (!this.target.alive || this.target.army === p.army || now - this.lost.t > 0.5)) this.target = null;
    if (this.lost && (!this.lost.q.alive || this.lost.q.army === p.army)) this.lost = null;
  }

  aim(yaw, pitch, dt, speed) {
    const dy = wrap(yaw - this.aimYaw),
      dp = pitch - this.aimPitch,
      m = this.sk.turn * speed * dt,
      k = Math.min(1, dt * 13 * speed);
    this.aimYaw = wrap(this.aimYaw + Math.max(-m, Math.min(m, dy * k)));
    this.aimPitch += Math.max(-m, Math.min(m, dp * k));
    return Math.hypot(dy * Math.cos(pitch), dp);
  }
  face(x, y, z, dt, speed = 0.55) {
    const p = this.p,
      [yaw, pitch] = this.g.sight(p.x, this.g.eye(p), p.z, x, y, z);
    this.aim(yaw, pitch, dt, speed);
  }
  // ------------------------------------------------------------ walking
  walkTo(pt, c, dt, near = 0.9) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (Math.hypot(pt.x - p.x, pt.z - p.z) < near && Math.abs((pt.y ?? p.y) - p.y) < 1.6) {
      this.path = null;
      return true;
    }
    if (
      !this.path ||
      !this.goal ||
      Math.hypot(this.goal.x - pt.x, this.goal.z - pt.z) > 1.5 ||
      Math.abs((this.goal.y ?? 0) - (pt.y ?? 0)) > 2 ||
      now > this.repath
    ) {
      this.path = g.nav.path(p, pt, this.salt, 0.7, this.sk.wit > 0.5 && !this.hide ? this.council.threats() : null);
      this.goal = { x: pt.x, y: pt.y, z: pt.z };
      this.repath = now + 5 + g.rand() * 2;
      this.pi = 0;
      this.cut = 0;
      if (!this.path) {
        this.path = null;
        return false;
      }
    }
    const P = this.path;
    while (
      this.pi < P.length - 1 &&
      Math.abs(P[this.pi].y - p.y) < 1.3 &&
      Math.hypot(P[this.pi].x - p.x, P[this.pi].z - p.z) < (now < this.exact ? 0.45 : 0.75)
    )
      this.pi++;
    if (now > this.cut && !(now < this.exact)) {
      this.cut = now + 0.15;
      const from = { x: p.x, y: p.y, z: p.z };
      for (let k = Math.min(P.length - 1, this.pi + 9); k > this.pi; k--)
        if (g.nav.straight(from, P[k])) {
          this.pi = k;
          break;
        }
    }
    const n = P[this.pi],
      dx = n.x - p.x,
      dz = n.z - p.z,
      d = Math.hypot(dx, dz);
    if (this.pi === P.length - 1 && d < 0.6 && Math.abs(n.y - p.y) < 1.3) {
      this.path = null;
      return true;
    }
    this.go(dx / d, dz / d, c);
    if (p.rung) {
      c.climb = n.y - p.y > 0.3 || (n.y - p.y > -0.3 && p.rung > 0.5) ? 1 : -1;
      if (this.stuckT > 4) {
        this.stuckT = 0;
        c.jump = true;
      }
      this.exact = now + 0.4;
      return false;
    }
    if (Math.abs(n.y - p.y) > 0.7 && this.pi > 0 && Math.abs(P[this.pi - 1].y - n.y) > 3) {
      c.climb = Math.sign(n.y - p.y);
      this.stuckT = 0;
      this.exact = now + 0.4;
      return false;
    }
    // keep a little distance to the friend in front
    if (!this.hide && now > this.dodge)
      for (const q of g.players) {
        if (q === p || !q.alive || q.team !== p.team) continue;
        const ax = q.x - p.x,
          az = q.z - p.z,
          a = Math.hypot(ax, az);
        if (a < 2 && a > 0.1 && (ax * dx + az * dz) / a / d > 0.6 && Math.hypot(q.vx, q.vz) > 2) {
          c.f *= 0.55;
          c.s *= 0.55;
          break;
        }
      }
    // stuck?
    this.stuckT += dt;
    if (this.stuckT > 0.55 && !c.duck) {
      if (Math.hypot(p.x - this.px, p.z - this.pz) < 0.45) {
        this.stuck++;
        this.dodge = now + 0.4;
        this.dodgeS = g.rand() < 0.5 ? 1 : -1;
        this.exact = now + 2;
        if (this.stuck > 1) {
          c.jump = true;
          this.path = null;
        }
      } else this.stuck = 0;
      this.stuckT = 0;
      this.px = p.x;
      this.pz = p.z;
    }
    if (now < this.dodge) {
      c.s += this.dodgeS;
    }
    return false;
  }
  go(dx, dz, c) {
    const y = this.aimYaw,
      s = Math.sin(y),
      k = Math.cos(y);
    c.f = -s * dx - k * dz;
    c.s = k * dx - s * dz;
  }
  // ------------------------------------------------------------ thinking
  // standing still costs health (stepStill in game.js), so whoever holds a place shifts their weight in time
  fidget() {
    const c = this.p.cmd,
      a = (this.shift = (this.shift || 0) + 1) * 2.4;
    if (Math.hypot(c.f || 0, c.s || 0) > 0.1) return;
    c.f = Math.cos(a) * 0.5;
    c.s = Math.sin(a) * 0.5;
  }
  // shoot at cockroaches and FPV drones that come close
  swatPests(c, dt) {
    const g = this.g,
      p = this.p,
      it = g.held(p);
    if (!it || !it.mag || !['gun', 'auto'].includes(W[it.id].mode) || p.use || p.reloadEnd) return false;
    const eye = g.eye(p);
    for (const a of g.airTargets(p.army)) {
      const x = a.x - p.x,
        y = a.y - eye,
        z = a.z - p.z,
        range = Math.hypot(x, y, z);
      const [yaw, pitch] = g.sight(p.x, eye, p.z, a.x, a.y, a.z);
      if (range > (a.insect ? 10 : 28) || Math.abs(wrap(yaw - p.yaw)) > 1.3 || !g.world.clear(p.x, eye, p.z, a.x, a.y, a.z)) continue;
      if (this.trackedDrone !== a) {
        this.trackedDrone = a;
        this.droneReady = g.time + 0.38;
      }
      const error = this.aim(yaw, pitch, dt, 1);
      if (g.time >= this.droneReady && error * range < 0.31 && !p.wasFire && g.time >= p.next) c.fire = true;
      return true;
    }
    this.trackedDrone = null;
    return false;
  }
  think(dt) {
    const g = this.g,
      p = this.p,
      now = g.time,
      c = { f: 0, s: 0, yaw: p.yaw, pitch: p.pitch };
    p.cmd = c;
    if (p.fly) {
      this.pilot(c, dt);
      return;
    }
    if (!this.bought && now > this.buyAt) this.shop();
    if (g.phase === 'freeze') {
      c.yaw = this.aimYaw;
      c.pitch = this.aimPitch;
      return;
    }
    this.w = (this.w || 0) + dt;
    this.look(dt);
    const see = this.target && (this.visible || now - this.lost.t < 0.5);
    const T = this.throwing;
    if (T?.held && p.cur === 4) {
      this.aim(T.yaw, T.pitch, dt, 0.9);
      if (now - T.held < 0.14) c.fire = true;
      else this.throwing = null;
    } // letting go throws it, whatever turns up
    else if (now < this.blindT) this.panic(c, dt);
    else if (this.swatPests(c, dt)) {
      // a cockroach or an FPV drone is close
    } else if (now < this.shy && !see) {
      this.aim(this.aimYaw + 2.2, -0.2, dt, 1.4);
    } else if (this.swat(c, dt, see)) {
      /* a drone first */
    } else if (this.hide && !p.use) this.cover(c, dt, see);
    else if (see) this.fight(c, dt);
    else if (!p.use && this.tearDown(c, dt)) {
      /* busy with something somebody built */
    } else {
      this.travel(c, dt);
      if (!p.use) {
        this.tidy(c);
        this.smother(c, dt);
      }
    }
    this.evade(c);
    const n = Math.hypot(c.f, c.s);
    if (n > 1) {
      c.f /= n;
      c.s /= n;
    }
    c.yaw = this.aimYaw;
    c.pitch = this.aimPitch;
  }
  // a crate in the way is cut to pieces, and a turret in sight is shot
  tearDown(c, dt) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (!g.crates.length && !g.turrets.length) return false;
    if (this.block && (this.block.gone || now > this.blockT)) this.block = null;
    if (!this.block && this.stuck > 0) {
      this.block = g.crates.find((b) => Math.max(b.x0 - p.x, p.x - b.x1, b.z0 - p.z, p.z - b.z1) < 1 && b.y0 < p.y + 1.5 && b.y1 > p.y + 0.3) || null;
      this.blockT = now + 4;
    }
    if (this.block) {
      const b = this.block;
      g.select(p, 3);
      this.face((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, dt, 1);
      c.fire = p.cur === 3;
      c.f = 0.4;
      return true;
    }
    if (now > this.preyT) {
      this.preyT = now + 0.25;
      this.prey =
        g.turrets.find((b) => b.side !== p.army && Math.hypot(b.x - p.x, b.z - p.z) < 26 && g.world.clear(p.x, g.eye(p), p.z, b.x, b.y1 + 0.1, b.z)) || null;
    }
    const b = this.prey;
    if (!b || b.gone) return false;
    let it = g.held(p),
      w = it && W[it.id];
    if (!w || p.cur > 2 || w.mode === 'melee') {
      const s = p.prim && W[p.prim.id].mode !== 'melee' ? 1 : p.side ? 2 : 0;
      if (!s) return false;
      g.select(p, s);
      return true;
    }
    if (!it.mag && !it.res) return false;
    const y = b.y0 + BUILD.turret.h * 0.6,
      d = Math.hypot(b.x - p.x, b.z - p.z) || 1;
    this.face(b.x, y, b.z, dt, 1);
    const [yaw, pitch] = g.sight(p.x, g.eye(p), p.z, b.x, y, b.z),
      off = Math.hypot(wrap(yaw - this.aimYaw), pitch - this.aimPitch);
    if (w.mode === 'bow') c.fire = !(p.draw > 0.95 && off < 0.3 / d);
    else c.fire = off < 0.35 / d && (w.mode === 'auto' || !p.wasFire);
    c.s = Math.sin(now * 2 + this.salt) > 0 ? 0.8 : -0.8;
    return true;
  }
  // a slow sphere is best sent where someone just hid
  smother(c, dt) {
    const g = this.g,
      p = this.p,
      L = this.lost,
      it = g.held(p);
    if (!L || !it || !W[it.id].orb || !it.mag || p.reloadEnd || g.time - L.t > 2.6 || !L.q.alive) return;
    const y = L.y + 0.7,
      e = g.eye(p),
      d = Math.hypot(L.x - p.x, L.z - p.z);
    if (d < 4 || d > 30) return;
    const h = g.world.ray(p.x, e, p.z, (L.x - p.x) / d, (y - e) / d, (L.z - p.z) / d, d),
      short = h ? d - h.t : 0;
    if (short > 2.2) return;
    const [yaw, pitch] = g.sight(p.x, e, p.z, L.x, y, L.z);
    this.aim(yaw, pitch, dt, 1);
    if (Math.hypot(wrap(yaw - this.aimYaw), pitch - this.aimPitch) < 0.7 / d) c.fire = true;
  }
  // step out of the way of a slow sphere, if you see it coming
  evade(c) {
    const g = this.g,
      p = this.p;
    if (p.use) return;
    for (const s of g.shots) {
      if (!(s.w.orb || s.w.wave) || s.dead || s.side === p.army || g.time - s.t < this.sk.react * 1.3) continue;
      const v = Math.hypot(s.vx, s.vz) || 1,
        nx = s.vx / v,
        nz = s.vz / v,
        dx = p.x - s.x,
        dz = p.z - s.z,
        along = dx * nx + dz * nz;
      if (along < 0 || along > v * 1.1 || Math.abs(s.y - p.y - 0.9) > 2.4) continue;
      const side = dx * -nz + dz * nx;
      if (Math.abs(side) > 1.7 || Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)) > 1.2) continue;
      s.seen ||= {};
      if ((s.seen[p.id] ??= g.rand()) > [0.36, 0.34, 0.38][g.skill]) continue;
      const k = side >= 0 ? 1 : -1;
      this.go(-nz * k, nx * k, c);
      return;
    }
  }
  panic(c, dt) {
    const g = this.g;
    if (this.p.use) {
      c.use = true;
      return;
    }
    if (this.hide && this.hide.st !== 'peek') {
      this.walkTo(this.hide.at.hide, c, dt, 0.4);
      c.duck = this.hide.at.low;
      return;
    }
    this.aimYaw += Math.sin(g.time * 3 + this.salt) * dt * 1.2;
    c.s = Math.sin(g.time * 2 + this.salt * 5) > 0 ? 1 : -1;
    c.f = -0.6;
  }
  tidy(c) {
    const p = this.p,
      g = this.g,
      it = g.held(p);
    if (!it || c.fire) return;
    const w = W[it.id],
      safe = !this.lost || g.time - this.lost.t > 1.5;
    // blades out for the first dash, as long as nobody can be near
    if (this.runs && g.phase === 'live' && g.time - g.liveAt < 4.5 && !C_near(this)) {
      if (p.cur !== 3) g.select(p, 3);
      return;
    }
    if (this.snag || this.rig || this.sky) return;
    // walk in behind the umbrella while someone is waiting ahead
    if (p.prim && p.side && W[p.side.id].mode === 'shield') {
      const news = Math.max(this.lost?.t ?? -9, this.heard?.t ?? -9),
        up =
          p.team === 'atk' &&
          this.council.go &&
          !this.hide &&
          !this.throwing &&
          !p.reloadEnd &&
          g.time - news < 3 &&
          p.side.mag > 150 &&
          g.time > this.brollyT &&
          p.prim.mag > 0;
      if (up && p.cur < 3) {
        if (p.cur !== 2) g.select(p, 2);
        return;
      }
    }
    if (p.cur >= 3 && !this.throwing && (p.prim || p.side)) g.select(p, p.prim ? 1 : 2);
    else if (p.cur === 2 && p.prim && p.prim.mag + p.prim.res > 0 && safe) g.select(p, 1);
    else if (w.reload && it.mag < w.mag * 0.6 && it.res && !p.reloadEnd && safe) c.reload = true;
  }

  // ------------------------------------------------------------ cover
  foes() {
    const L = this.council.recent(2.2);
    if (!L.length && this.lost) L.push(this.lost);
    L.sort((a, b) => dist(this.p, a) - dist(this.p, b));
    return L.slice(0, 2);
  }
  mates(r = 14) {
    let n = 0;
    for (const q of this.g.players) if (q !== this.p && q.alive && q.team === this.p.team && dist(q, this.p) < r) n++;
    return n;
  }
  // look for a hiding place. st: run there, wait, look out again
  takeCover(foes, why, far = 8) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (now < this.noHide || this.hide || !foes.length) return false;
    this.noHide = now + 0.5;
    const at = g.nav.cover.find(p, foes, { far, taken: this.council.taken(p), rand: g.rand });
    if (!at) {
      this.noHide = now + 1.2;
      return false;
    }
    this.hide = { at, why, st: 'run', t: now, foe: { x: foes[0].x, y: foes[0].y, z: foes[0].z }, n: 0 };
    this.path = null;
    return true;
  }
  // is this a moment to get out of the way?
  // the attackers run out of time: no more waiting about
  get late_() {
    return this.p.team === 'atk' && this.g.phase === 'live' && this.g.phaseEnd - this.g.time < 38;
  }
  mood(d, w, busy) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (now < this.mind || this.hide || this.push || (this.late_ && !busy)) return;
    this.mind = now + 0.35;
    if (w.mode === 'melee' || (w.pellets && d < 12) || d < 4.5) return;
    const near = this.council.recent(2).filter((s) => dist(s, p) < 34).length,
      alone = this.mates() < near - 1,
      hurt = p.hp < 42,
      taking = this.pain > 1 && now - this.painT < 0.6,
      slow = w.cock;
    if (
      busy && d > 6
        ? this.wit()
        : hurt && this.target?.hp > 30
          ? this.wit(0.75)
          : alone
            ? this.wit(p.team === 'def' ? 0.85 : 0.5)
            : slow
              ? this.wit(0.6)
              : taking
                ? this.wit(0.4)
                : false
    )
      this.takeCover(
        this.foes(),
        busy ? 'busy' : hurt ? 'hurt' : alone && p.team === 'def' && g.phase === 'live' ? 'wait' : 'calm',
        hurt || slow || alone ? 11 : 7,
      );
    else if (busy || hurt) this.mind = now + 1;
  }
  cover(c, dt, see) {
    const g = this.g,
      p = this.p,
      now = g.time,
      H = this.hide,
      at = H.at,
      it = g.held(p),
      w = it ? W[it.id] : W.knife,
      q = this.target;
    if (this.lost) {
      H.foe.x = this.lost.x;
      H.foe.y = this.lost.y;
      H.foe.z = this.lost.z;
    }
    const quit = (t = 1.2) => {
      this.hide = null;
      this.noHide = now + t;
      this.path = null;
    };
    if (now - H.t > 14 || (p.cur >= 3 && !this.throwing && !p.prim && !p.side)) return quit();
    if (this.throwing) {
      this.finishThrow(c, dt);
      return;
    }
    // they came to you: stand and fight
    if (see && this.visible && dist(p, q) < 5.5 && H.st !== 'run') {
      quit(1.5);
      return this.fight(c, dt);
    }
    const L = see ? this.shoot(c, dt) : null;
    if (!this.hide) return;
    const need = !p.reloadEnd && it && w.mag && it.mag < (w.mag > 1 ? w.mag * 0.6 : 1) && it.res;
    if (!see) {
      const e = H.st === 'run' && now - H.t < 1 ? H.foe : at.peek && H.st !== 'run' ? H.foe : this.expect(H.foe) || H.foe;
      this.face(e.x, e.y + 1.45, e.z, dt, 0.85);
      if (p.cur >= 3) g.select(p, p.prim ? 1 : 2);
    }
    if (H.st === 'run') {
      const there = this.walkTo(at.hide, c, dt, 0.42);
      if (!see || !this.visible) c.fire = c.fire && w.mode === 'bow';
      if (need && !(see && this.visible)) c.reload = true;
      if (there) {
        H.st = 'in';
        H.t0 = now;
        H.until =
          now +
          (this.late_ ? 0.3 : 1) *
            (H.why === 'hurt' ? 1.6 + g.rand() * 2.2 : H.why === 'wait' ? 2 + g.rand() * 3 : 0.35 + g.rand() * (this.council.team === 'def' ? 1.9 : 1.1));
      } else if (now - H.t > 3.5 && H.n === 0) quit();
      return;
    }
    if (H.st === 'in') {
      if (at.low) c.duck = true;
      else if (Math.hypot(at.hide.x - p.x, at.hide.z - p.z) > 0.5) this.walkTo(at.hide, c, dt, 0.35);
      if (see && this.visible) {
        if (++H.bad > 20) {
          quit(0.3);
        }
        return;
      }
      H.bad = 0;
      if (need) {
        c.reload = true;
        return;
      }
      if (p.reloadEnd || now < p.next - 0.1) return;
      if (w.mode === 'bow' && at.peek) {
        c.fire = true;
        if (p.draw < 0.9) return;
      }
      // a grenade over the wall first
      if (!H.nade && p.nades.length && now - H.t0 > 0.25) {
        H.nade = true;
        if (this.wit(0.8) && this.tryLob([[H.foe.x, H.foe.z, H.foe.y]], 1, true)) return;
      }
      if (now < H.until && !(H.why === 'wait' && this.mates(16) >= this.council.recent(4).length)) return;
      const cold = now - (this.lost?.t ?? H.t) > 5;
      if (!at.peek || cold || H.n > 2) {
        quit(2);
        if (!cold && this.wit(0.5)) this.takeCover(this.foes(), 'move', 13);
        return;
      }
      H.st = 'peek';
      H.t1 = now;
      H.shots = 0;
      H.mag = it?.mag;
      return;
    }
    // look out, shoot, and get back before the answer comes
    if (at.low ? false : !this.walkTo(at.peek, c, dt, 0.3) && !(see && this.visible)) {
      if (now - H.t1 > 1.6) H.st = 'run';
      if (w.mode === 'bow') c.fire = true;
      return;
    }
    if (see && this.visible) {
      if (L && !L.early) {
        c.f = c.s = 0;
        this.halt(c);
      }
      if (p.shotAt > H.t1) H.shots = H.shots || now;
    } else if (w.mode === 'bow') c.fire = true;
    const empty = it && w.mag && !it.mag,
      out = now - H.t1,
      single = w.mag === 1 || w.cock,
      done =
        empty ||
        (single && H.shots) ||
        (H.shots && now - H.shots > (H.why === 'hurt' ? 0.45 : 0.8)) ||
        (this.pain > 1 && now - this.painT < 0.3 && p.hp < 60) ||
        (!H.shots && out > (this.council.team === 'def' ? 3.2 : 1.8));
    if (done) {
      if (!empty && !single && p.hp > 55 && !this.wit(0.62)) return quit(2.5);
      H.st = 'run';
      H.t = Math.max(H.t, now - 8);
      H.n++;
      this.path = null;
      if (H.n === 2 && this.wit(0.6)) {
        this.hide = null;
        this.noHide = 0;
        if (!this.takeCover(this.foes(), 'move', 10)) quit(1);
      }
    }
  }
  // stop dead: a short step against your own speed
  halt(c) {
    const p = this.p,
      v = Math.hypot(p.vx, p.vz);
    if (v < 0.8) return;
    const s = Math.sin(this.aimYaw),
      k = Math.cos(this.aimYaw),
      bx = -p.vx / v,
      bz = -p.vz / v,
      m = v < 1.8 ? 0.4 : 1;
    c.f = (-s * bx - k * bz) * m;
    c.s = (k * bx - s * bz) * m;
  }

  // ------------------------------------------------------------ shooting
  // aims and pulls the trigger; says what the feet should know
  shoot(c, dt) {
    const g = this.g,
      p = this.p,
      q = this.target,
      now = g.time,
      d = Math.max(0.5, dist(p, q)),
      sk = this.sk,
      reacted = now > this.seenAt;
    let it = g.held(p),
      w = it && W[it.id];
    if (!it || p.cur >= 4 || (p.cur === 3 && d > 2.6)) {
      g.select(p, p.prim && p.prim.mag + p.prim.res > 0 ? 1 : p.side ? 2 : 3);
      it = g.held(p);
      w = it ? W[it.id] : W.knife;
    }
    // behind the umbrella: close in, shove, and then the gun
    const brolly = p.side && W[p.side.id].mode === 'shield';
    if (w.mode === 'shield') {
      if (p.prim && p.prim.mag + p.prim.res > 0 && (this.hide || d < 8 || p.side.mag < 150 || this.stuck > 0 || now - p.drawAt > (this.pain ? 4 : 2.5))) {
        this.brollyT = now + 8;
        g.select(p, 1);
        return null;
      }
      const src = this.visible ? q : this.lost || q;
      this.aim(...g.sight(p.x, g.eye(p), p.z, src.x, src.y + 1.1, src.z), dt, 1);
      c.fire = d < w.range;
      return { w, d, v: Math.hypot(p.vx, p.vz), busy: false, empty: false, bow: false, still: false, reacted, early: false };
    }
    // a hammer is for arm's reach, a rocket is not
    if (
      p.cur === 1 &&
      p.side &&
      !brolly &&
      (w.mode === 'melee' ? d > 11 : w.pellets || w.wave ? d > (w.wave ? 14 : 17) && now > p.next + 0.3 : (w.rocket || w.falls) && d < 5.5)
    ) {
      g.select(p, 2);
      return null;
    }
    if (
      p.cur === 2 &&
      p.prim &&
      (W[p.prim.id].mode === 'melee'
        ? d < 9
        : W[p.prim.id].pellets || W[p.prim.id].wave
          ? d < 11 && p.prim.mag
          : (W[p.prim.id].rocket || W[p.prim.id].falls) && d > 9 && p.prim.mag && now > p.next + 1)
    ) {
      g.select(p, 1);
      return null;
    }
    const empty = !it || (w.mag && !it.mag);
    if (w.mag > 1 && empty && p.cur === 1 && p.side && !brolly && p.side.mag > 0 && d < 14) {
      g.select(p, 2);
      return null;
    }
    // steady the hand
    const settle = Math.exp(-dt * sk.track);
    this.errX *= settle;
    this.errY *= settle;
    const wob = sk.err * 0.3 * (1 + Math.hypot(q.vx, q.vz) * 0.13),
      wx = Math.sin(this.w * 2.3 + this.salt) * wob,
      wy = Math.sin(this.w * 3.1 + this.salt * 2) * wob * 0.7;
    const fly = w.speed ? d / (w.speed * (w.mode === 'bow' ? 0.3 + 0.7 * Math.max(p.draw, 0.9) : 1)) : 0;
    const src = this.visible ? q : this.lost,
      tx = src.x + (src.vx || 0) * fly * 0.85,
      tz = src.z + (src.vz || 0) * fly * 0.85;
    // the shins of someone behind an umbrella are bare while they stand
    const low = q.crouch < 0.4 && d < 25 && this.salt < sk.wit * 10 && !w.orb && !w.wave && !w.seek && g.guards(q, p.x, g.eye(p), p.z),
      high = !low && (this.part === 'head' || (this.headish && !w.orb && !w.rocket && !w.falls && !w.wave && !w.seek)),
      hd = high ? g.headOf(q).b : null,
      ty = src.y + (high ? hd[1] - q.y : q.h * (low ? 0.13 : w.rocket || w.falls ? 0.15 : w.orb ? 0.5 : 0.67)) + 0.5 * (w.grav || 0) * fly * fly;
    const e = g.eye(p),
      dx = tx - p.x + (high ? hd[0] - q.x : 0),
      dz = tz - p.z + (high ? hd[2] - q.z : 0),
      [toY, toP] = g.sight(p.x, e, p.z, p.x + dx, ty, p.z + dz);
    const yaw = toY + this.errX + wx - p.punchY * sk.comp,
      pitch = toP + this.errY + wy - p.punchP * sk.comp;
    const late = now > this.seenAt - sk.react * 0.55;
    if (late) this.aim(yaw, pitch, dt, 1);
    const off = Math.hypot(wrap(yaw - this.aimYaw), pitch - this.aimPitch);
    const tol = Math.atan(0.3 / d) + (w.pellets ? 0.03 : 0) + (w.orb || w.rocket || w.falls ? 0.25 / d : w.wave ? 0.06 : w.seek ? 0.08 : w.fat || 0) + 0.004;

    const bow = w.mode === 'bow',
      still = !bow && !w.orb && !w.pellets && !w.wave && !w.seek && d > 7 && w.mode !== 'melee',
      busy = p.reloadEnd || empty || (bow && p.draw < 0.6 && d < 26),
      v = Math.hypot(p.vx, p.vz),
      L = { w, d, v, busy, empty, bow, still, reacted, early: this.rest > now };
    if (w.mode === 'melee') {
      c.fire = d < w.range + (w.lunge ? 0.7 : 0) && off < 0.45;
      return L;
    }
    // step back out of the line while the sniper is wound
    if (w.zoom && !empty && !p.reloadEnd) {
      if (!p.zoom && reacted && d > 8 && now > p.next && !this.zoomed) {
        c.alt = true;
        this.zoomed = true;
      }
      if (p.zoom) this.zoomed = false;
      else if (now > p.next + 0.5) this.zoomed = false;
    }
    if (!this.visible || !reacted) {
      if (bow && it.mag) c.fire = true;
      return L;
    }

    if (bow) {
      const full = p.draw >= (d < 9 ? 0.75 : 0.99);
      c.fire = !(full && off < tol);
      if (p.draw === 0 && now < p.next) c.fire = true;
    } else if (off < tol * 1.25 && (v < 2.4 || !still) && now > this.rest) {
      if (w.mode === 'auto') {
        c.fire = true;
        if (p.shotAt >= now - dt * 1.5) this.burst++;
        const most = w.orb || w.seek ? 99 : d < 9 ? 14 : d < 18 ? 6 : 3;
        if (this.burst >= most) {
          this.burst = 0;
          this.rest = now + 0.22 + g.rand() * 0.25;
        }
      } else if (w.zoom && !p.zoom && d > 8) {
        /* wait for the scope */
      } else c.fire = !p.wasFire && spreadOf(w, p) < 0.09 + 0.5 / d && (!w.pellets || d < 11) && (!w.wave || d < 12);
    }
    return L;
  }
  fight(c, dt) {
    const g = this.g,
      p = this.p,
      q = this.target,
      now = g.time,
      L = this.shoot(c, dt);
    if (!L) return;
    const { w, d, v, busy, empty, bow, still, reacted } = L;
    if (w.mode === 'melee' || w.mode === 'shield') {
      this.walkTo(q, c, dt, 0.5);
      if (w.sweep && d > 3.5) c.s = this.strafe * 0.55;
      return;
    }
    // no use shooting at a shield: walk round it
    if (g.shieldStops(q, [q.x - p.x, 0, q.z - p.z])) {
      c.fire = false;
      c.s = this.salt > 5 ? 1 : -1;
      c.f = d > 4 ? 0.7 : 0.2;
      return;
    }
    this.mood(d, w, w.mode !== 'bow' && (p.reloadEnd || empty));
    if (this.hide) return;
    // side to side, never the same way for long, and never into a wall
    this.strafeT -= dt;
    if (this.strafeT < 0) {
      this.strafeT = 0.28 + g.rand() * 0.5;
      this.strafe = g.rand() < 0.72 ? -this.strafe : this.strafe;
      const k = this.strafe,
        x = Math.cos(this.aimYaw) * k,
        z = -Math.sin(this.aimYaw) * k;
      if (g.world.ray(p.x, p.y + 0.6, p.z, x, 0, z, 0.95, true)) this.strafe = -k;
    }
    if (busy || (!still && !(bow && p.draw > 0.85))) {
      c.s = this.strafe;
      if (w.pellets && d > 4) c.f = 1;
      else if (busy && d < 12) c.f = -0.5;
    } else if (this.rest > now || (!reacted && d < 20)) c.s = this.strafe * 0.95;
    else this.halt(c);
    if (w.reach && d > w.reach * 0.85) c.f = 1;
    if (this.push && now < this.push.t && d > 5 && this.rest > now) c.f = 0.8;
    // spray low up close
    if ((this.crouchy && !busy && v < 1.5) || (w.mode === 'auto' && !w.orb && d < 13 && this.burst > 4 && this.salt > 4)) c.duck = true;
  }

  travel(c, dt) {
    const g = this.g,
      p = this.p,
      now = g.time,
      C = this.council,
      r = g.objective;
    // out of the fire
    if (now < this.flee) {
      const cl = g.clouds.find((k) => (k.kind === 'burn' || k.kind === 'poison') && Math.hypot(k.x - p.x, k.z - p.z) < k.r + 0.6);
      if (cl) {
        const dx = p.x - cl.x,
          dz = p.z - cl.z,
          d = Math.hypot(dx, dz) || 1;
        if (!p.use || p.hp < 40) {
          this.go(dx / d, dz / d, c);
          return;
        }
      }
    }
    if (this.throwing) {
      this.finishThrow(c, dt);
      return;
    }
    if (this.wary(c, dt)) return;
    if (this.sendOff(c)) return;
    // sounds and shadows
    let alert = null;
    if (this.lost && now - this.lost.t < 3.2) alert = this.lost;
    else if (this.heard && now - this.heard.t < 2.4) alert = this.heard;
    let goal = null,
      look = null,
      near = 0.9,
      quiet = false,
      use = false,
      post = false;
    if (this.push && now > this.push.t) this.push = null;

    if (p.team === 'atk') {
      if (g.phase === 'planted') {
        if (r.defuser && r.defuser.use && r.defuser.alive) {
          goal = r;
          near = 3;
          look = r;
        } else {
          if (this.afterHold === null) {
            const o = holds.atk[r.site].filter((h) => !g.players.some((q) => q !== p && q.brain?.afterHold === h));
            this.afterHold = pick(g.rand, o.length ? o : holds.atk[r.site]);
          }
          if (!this.stand || this.standAt !== this.afterHold) {
            this.standAt = this.afterHold;
            const q = V(this.afterHold.p),
              s = g.nav.cover.post(q, r, { far: 5, taken: C.taken(p), rand: g.rand });
            this.stand = s && g.world.clear(s.x, s.y + 1.5, s.z, r.x, r.y + 1.2, r.z) ? s : q;
          }
          goal = this.stand;
          look = V(this.afterHold.l);
          post = true;
        }
      } else if (C.fetch === p) {
        goal = C.fetchAt;
        near = 0.3;
      } else if (p.bomb && C.go && (this.leg >= (this.route?.w.length ?? 0) || g.siteAt(p) || g.phaseEnd - now < 28)) {
        const s = sites[C.site];
        if (!this.plan) this.plan = { x: s.x0 + 2.5 + g.rand() * (s.x1 - s.x0 - 5), z: s.z0 + 2 + g.rand() * (s.z1 - s.z0 - 4) };
        if (this.plan && !this.planOk) {
          const n = g.nav.near(this.plan.x, s.center[2] || 0, this.plan.z);
          if (n) this.plan = { x: n.x, y: n.y, z: n.z };
          this.planOk = !!n && Math.abs(n.y - (s.center[2] || 0)) < 0.2 && n.x > s.x0 + 0.6 && n.x < s.x1 - 0.6 && n.z > s.z0 + 0.6 && n.z < s.z1 - 0.6;
          if (!this.planOk) this.plan = null;
        }
        goal = this.plan;
        near = 0.7;
        if (g.siteAt(p) && (!goal || dist(p, goal) < 1.2 || p.use) && (!alert || g.phaseEnd - now < 12 || alert === this.heard)) use = true;
      } else {
        const R = this.route;
        if (R && this.leg < R.w.length) {
          const q = g.nav.ground(...R.w[this.leg]);
          goal = { x: q.x, y: q.y, z: q.z };
          near = 2.6;
          if (C.go) this.tryLob(lobs[C.site], 0.5);
          if (dist(p, goal) < (this.leg === 0 && !C.go && this.stand ? 9 : 3) && Math.abs(p.y - goal.y) < 2) {
            if (this.leg === 0 && !C.go) {
              if (!this.stand || now > this.holdT) {
                this.holdT = now + 3 + g.rand() * 5;
                const a = g.rand() * TAU,
                  f = 2 + g.rand() * 5,
                  n = g.nav.near(p.x + Math.sin(a) * f, p.y, p.z + Math.cos(a) * f);
                this.stand = n && dist(n, goal) < 8 ? g.nav.cover.post(n, V(R.w[1]), { taken: C.taken(p), rand: g.rand }) || p : { x: p.x, y: p.y, z: p.z };
              }
              look = V(R.w[1]);
              goal = this.stand;
              near = 0.6;
              post = true;
              quiet = dist(p, goal) < 2;
            } else if (C.go && this.leg === R.w.length - 1 && !C.enter(p)) {
              this.tryLob(lobs[C.site], 0.9);
              near = 2.2;
              quiet = true;
              look = V(sites[C.site].center);
            } else {
              this.leg++;
            }
          }
          if (p.bomb && this.leg > 0 && this.late < 3) this.late += 0;
        } else {
          // on the site: clear it and guard whoever paints
          if (!this.clear || now > this.clearT) {
            this.clear = V(pick(g.rand, holds.atk[C.site]).p);
            if (g.rand() < 0.5) this.clear = V(sites[C.site].center);
            this.clearT = now + 5;
          }
          goal = this.clear;
          const s = g.objective.by;
          if (s && s.use) look = { x: 2 * p.x - s.x, y: 1.5, z: 2 * p.z - s.z };
        }
      }
    } else {
      if (g.phase === 'planted') {
        if (this.save) {
          const far = pick(() => 0.5, spawns.def),
            q = pick(() => 0.5, spawns.atk),
            flee = Math.hypot(far[0] - r.x, far[1] - r.z) > Math.hypot(q[0] - r.x, q[1] - r.z) ? far : q;
          goal = V(flee);
        } else if (C.defuser === p) {
          const safe = C.calm || !alert || now - (this.lost?.t ?? -9) > 1.3,
            left = r.end - now,
            must = left < g.defuseTime(p) + 1.6;
          goal = r;
          near = 1.4;
          if (dist(p, r) < 1.9 && g.canDefuse(p) && (safe || must || p.use)) use = true;
        } else {
          goal = r;
          near = 4.5;
          if (!C.ready && dist(p, r) < 25) {
            goal = null;
            quiet = true;
            look = r;
            if (!this.stand || this.standAt !== r) {
              this.standAt = r;
              this.stand = g.nav.cover.post(p, r, { far: 6, taken: C.taken(p), rand: g.rand });
            }
            goal = this.stand;
            near = 0.6;
          } else if (dist(p, r) < 6) {
            if (!this.guard || now > this.holdT) {
              this.guard = V(pick(g.rand, holds.atk[r.site]).p);
              this.holdT = now + 3;
            }
            look = this.guard;
            goal = null;
          }
        }
        if (dist(p, r) < 34 && dist(p, r) > 9) this.tryLob([[r.x, r.z, r.y], ...lobs[r.site]], 0.25);
      } else if (now > this.delay) {
        if (this.hold) {
          if (this.stand === null || this.standAt !== this.hold) {
            this.standAt = this.hold;
            const q = V(this.hold.p);
            q.y = g.nav.near(q.x, q.y, q.z)?.y ?? 0;
            this.stand = g.nav.cover.post(q, V(this.hold.l), { taken: C.taken(p), rand: g.rand }) || q;
          }
          goal = this.stand;
          look = V(this.hold.l);
          post = true;
          near = 0.55;
          if (this.holdT && now > this.holdT) {
            const o = holds.def[this.post].filter((h) => !g.players.some((q) => q.team === 'def' && q.brain?.hold === h));
            if (o.length) this.hold = pick(g.rand, o);
            this.holdT = now + 14 + g.rand() * 18;
          }
          if (!this.holdT) this.holdT = now + 18 + g.rand() * 22;
          if (C.sent === this.post && C.recent(4).length)
            this.tryLob(
              C.recent(4).map((s) => [s.x, s.z, s.y]),
              0.5,
            );
        }
      }
    }
    if (this.rig && !alert && this.putUp(c, dt)) return;
    this.rig = null;
    if (p.use) use = use || (p.use.kind === 'defuse' && this.council.defuser === p) || (p.use.kind === 'plant' && !this.visible);
    if (use) {
      c.use = true;
      if (r.state === 'planted') this.face(r.x, r.y, r.z, dt);
      else this.aim(this.aimYaw, -0.8, dt, 0.4);
      return;
    }

    // strike while the foe is busy, or pick up something better from the floor
    if (this.push && !p.bomb && C.defuser !== p) {
      goal = this.push;
      near = 3;
      quiet = post = false;
    } else if (!p.prim && !alert && g.phase !== 'freeze') {
      if (now > this.lootT) {
        this.lootT = now + 1;
        this.loot = null;
        let bd = 11;
        for (const o of g.items) {
          const d = dist(o, p);
          if (W[o.it.id]?.slot === 1 && !W[o.it.id].people && d < bd && Math.abs(o.y - p.y) < 2) {
            bd = d;
            this.loot = o;
          }
        }
      }
      if (this.loot && !this.loot.gone && g.items.includes(this.loot)) {
        goal = this.loot;
        near = 0.4;
        look = null;
        post = false;
      }
    }
    const atGoal = goal ? this.walkTo(goal, c, dt, near) : true;
    if (atGoal && post && look && !alert && now > this.rigT && (p.team === 'def' ? g.phase === 'live' : g.phase === 'planted')) this.planTrap(look);
    // soft steps when they are near and do not know you are
    if (
      quiet ||
      (alert && alert.kind !== 'trade' && !this.push && dist(p, alert) < 16 && dist(p, alert) > 5 && this.sk.wit > 0.6 && g.phaseEnd - now > 25 && !p.bomb)
    )
      c.walk = true;
    // something moves close by: hold the angle a moment, then go on
    if (alert && !this.push && (alert.d !== undefined ? alert.d < 14 && p.team === 'def' && g.phase === 'live' : now - alert.t < 1.2)) {
      if (g.phase === 'live' || p.team === 'atk') {
        c.f *= 0.25;
        c.s *= 0.25;
      }
    }
    // someone who has just hidden: a nade flushes them out
    if (this.lost && now - this.lost.t < 3 && now - this.lost.t > 0.5 && this.sk.wit > g.rand() * 30)
      this.tryLob([[this.lost.x, this.lost.z, this.lost.y]], 0.8, true);

    if (alert) {
      const e = this.expect(alert);
      if (e) this.face(e.x, e.y + 1.45, e.z, dt, 0.85);
      else if (this.path && !atGoal) this.watch(dt);
      else this.face(alert.x, alert.y + 1.4, alert.z, dt, 0.8);
    } else if (atGoal && look) {
      // hold the angle, as people do: a step out and back, a crouch, a glance to the side
      if (now > this.fidT) {
        this.fidT = now + 2.5 + g.rand() * 5;
        const x = g.rand();
        this.fid = {
          t: now + (x < 0.35 ? 0.3 : 1.2 + g.rand() * 1.6),
          k: x < 0.35 ? 'step' : x < 0.55 ? 'low' : x < 0.75 ? 'side' : '',
          s: g.rand() < 0.5 ? 1 : -1,
        };
      }
      const F = this.fid && now < this.fid.t ? this.fid : null,
        s = Math.sin(this.w * 0.7 + this.salt) * 0.07 + (F?.k === 'side' ? F.s * 0.7 : 0),
        dx = look.x - p.x,
        dz = look.z - p.z;
      this.aim(Math.atan2(-dx, -dz) + s, -0.03, dt, 0.5);
      if (F && post && this.sk.wit > 0.5) {
        if (F.k === 'low') c.duck = true;
        else if (F.k === 'step') {
          c.s = F.s;
          c.walk = true;
        }
      }
    } else if (this.path) this.watch(dt);
    // bows go in drawn when danger is near
    const it = g.held(p);
    if (it && W[it.id].mode === 'bow' && alert && now - alert.t < 1.5) c.fire = true;
  }
  // ------------------------------------------------------------ eyes on the way
  // where will they come into sight? The first visible step of their way to you
  expect(src) {
    const g = this.g,
      p = this.p,
      now = g.time,
      E = this.exp;
    if (E && now < E.t && Math.hypot(E.sx - src.x, E.sz - src.z) < 2.5) return E.at;
    const e = g.eye(p),
      sees = (n) => g.world.clear(p.x, e, p.z, n.x, n.y + 1.45, n.z);
    let at = null;
    if (sees({ x: src.x, y: src.y || 0, z: src.z })) at = { x: src.x, y: src.y || 0, z: src.z };
    else {
      const P = g.nav.path(src, p);
      if (P)
        for (let i = 0; i < P.length; i++)
          if (sees(P[i])) {
            at = Math.hypot(P[i].x - p.x, P[i].z - p.z) > 1.8 ? P[i] : null;
            break;
          }
    }
    this.exp = { t: now + 0.5 + g.rand() * 0.3, sx: src.x, sz: src.z, at };
    return at;
  }
  // moving eyes: check the corners someone could stand in, then the bend ahead
  watch(dt) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (now > this.scanT) {
      this.scanT = now + 0.28 + g.rand() * 0.3;
      this.scan = null;
      const e = g.eye(p),
        v = Math.hypot(p.vx, p.vz),
        way = v > 1 ? Math.atan2(-p.vx, -p.vz) : this.aimYaw;
      if (this.sk.wit > 0.5 || g.rand() < 0.4) {
        let bs = 1.9;
        for (const a of this.council.angles) {
          if (now - (this.seenSpots.get(a) ?? -99) < 7) continue;
          const d = dist(p, a);
          if (d < 3 || d > 26) continue;
          const off = Math.abs(wrap(Math.atan2(p.x - a.x, p.z - a.z) - way)) + d * 0.02;
          if (off < bs && g.world.clear(p.x, e, p.z, a.x, a.y + 1.4, a.z)) {
            bs = off;
            this.scan = a;
          }
        }
        if (this.scan) this.seenSpots.set(this.scan, now);
      }
      if (!this.scan && this.path) {
        const P = this.path,
          m = Math.min(P.length - 1, this.pi + 22);
        let i = this.pi;
        while (i < m && g.world.clear(p.x, e, p.z, P[i + 1].x, P[i + 1].y + 1.4, P[i + 1].z)) i++;
        if (Math.hypot(P[i].x - p.x, P[i].z - p.z) < 2.2) i = Math.min(P.length - 1, i + 3);
        this.scan = P[i];
      }
    }
    if (this.scan && Math.hypot(this.scan.x - p.x, this.scan.z - p.z) > 0.8) this.face(this.scan.x, this.scan.y + 1.5, this.scan.z, dt, 0.62);
  }

  // ------------------------------------------------------------ traps
  // find a wall near by whose beam would cut the way from there to here
  planTrap(from) {
    const g = this.g,
      p = this.p,
      w = g.world;
    this.rigT = g.time + 12 + g.rand() * 10;
    if (!p.nades.includes('trap')) return;
    const P = g.nav.path(from, p);
    if (!P) return;
    let best = null,
      bs = 1e9;
    for (let i = 0; i < 40; i++) {
      const a = g.rand() * TAU,
        f = 2 + g.rand() * 8,
        n = g.nav.near(p.x + Math.sin(a) * f, p.y, p.z + Math.cos(a) * f);
      if (!n || Math.abs(n.y - p.y) > 1.5) continue;
      const y = n.y + 0.45 + g.rand() * 0.6;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const h = w.ray(n.x, y, n.z, dx, 0, dz, 1.4);
        if (!h || (h.nx !== -dx && h.nz !== -dz)) continue;
        const t = h.t,
          x = n.x + dx * t,
          z = n.z + dz * t,
          o = w.ray(x - dx * 0.05, y, z - dz * 0.05, -dx, 0, -dz, TRAP.beam),
          len = o ? o.t : TRAP.beam;
        if (len < 2) continue;
        // where does their way cross it? The closer to the box, the harder it hits
        for (let k = 1; k < P.length; k++) {
          const A = P[k - 1],
            B = P[k],
            u = (q) => (q.x - x) * -dx + (q.z - z) * -dz,
            v = (q) => (q.x - x) * dz - (q.z - z) * dx,
            va = v(A),
            vb = v(B);
          if (va * vb > 0 || va === vb || Math.abs(A.y - n.y) > 0.6) continue;
          const at = u(A) + ((u(B) - u(A)) * va) / (va - vb);
          if (at < 0.3 || at > len - 0.2) continue;
          const s = at + Math.abs(dist(n, p) - 6) * 0.5;
          if (s < bs) {
            bs = s;
            best = { stand: { x: n.x, y: n.y, z: n.z }, x, y, z, t: g.time, n: p.nades.filter((q) => q === 'trap').length };
          }
          break;
        }
      }
    }
    this.rig = best;
  }
  // walk over and put it up. False when it is done, or not worth it any more
  putUp(c, dt) {
    const g = this.g,
      p = this.p,
      R = this.rig;
    if (g.time - R.t > 10 || p.nades.filter((q) => q === 'trap').length < R.n) return false;
    if (!this.walkTo(R.stand, c, dt, 0.4)) {
      if (this.path) this.watch(dt);
      return true;
    }
    p.nadeI = p.nades.indexOf('trap');
    if (p.cur !== 4) g.select(p, 4);
    const off = this.aim(...g.sight(p.x, g.eye(p), p.z, R.x, R.y, R.z), dt, 0.9);
    if (off < 0.06 && g.time > p.next && !p.wasFire) c.fire = true;
    return true;
  }
  // an enemy trap ahead: those who notice it step back and shoot it
  wary(c, dt) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (!g.traps.length || p.use) {
      this.snag = null;
      return false;
    }
    const e = g.eye(p),
      sees = (o) => g.world.clear(p.x, e, p.z, o.x + o.nx * 0.05, o.y, o.z + o.nz * 0.05);
    if (!this.snag)
      for (const o of g.traps) {
        if (o.team === p.team || dist(o, p) > 14 || (o.seen ||= {})[p.id] !== undefined) continue;
        if (Math.abs(wrap(Math.atan2(p.x - o.x, p.z - o.z) - p.yaw)) > 0.9 || !sees(o)) continue;
        o.seen[p.id] = this.wit([0.6, 0.75, 0.85][g.skill]);
        if (o.seen[p.id]) this.snag = { o, t: now, until: now + 4.5 };
        break;
      }
    const S = this.snag;
    if (!S) return false;
    const o = S.o,
      d = dist(p, o);
    if (!g.traps.includes(o) || now > S.until || !sees(o)) {
      this.snag = null;
      return false;
    }
    let it = g.held(p),
      w = it && W[it.id];
    const gun = (q) => q && q.mag + q.res > 0 && !W[q.id].zoom && W[q.id].mode !== 'melee' && W[q.id].mode !== 'shield';
    if (!w?.mag || w.zoom || !gun(it)) {
      const s = gun(p.prim) ? 1 : gun(p.side) ? 2 : 0;
      if (!s) {
        this.snag = null;
        return false;
      }
      g.select(p, s);
      return true;
    }
    const fly = w.speed ? d / w.speed : 0,
      [yaw, pitch] = g.sight(p.x, e, p.z, o.x, o.y + 0.5 * (w.grav || 0) * fly * fly, o.z),
      off = this.aim(yaw - p.punchY, pitch - p.punchP, dt, 0.9);
    // out of its blast first, if there is room
    if (d < TRAP.r - 1.5 && now - S.t < 2) {
      c.f = -1;
      return true;
    }
    if (!it.mag) c.reload = true;
    else if (now - S.t < this.sk.react) return true;
    else if (w.mode === 'bow') c.fire = !(p.draw > 0.95 && off < 0.02);
    else if (off < 0.02) c.fire = w.mode === 'auto' || !p.wasFire;
    return true;
  }
  // ------------------------------------------------------------ drones
  // an enemy drone in the air: those who notice it shoot it down
  swat(c, dt, see) {
    const g = this.g,
      p = this.p,
      now = g.time;
    if (!g.drones.length || p.use) return false;
    const e = g.eye(p),
      sees = (o) => g.world.clear(p.x, e, p.z, o.x, o.y + 0.09, o.z);
    if (!this.bug || !this.bug.o.on || !g.drones.includes(this.bug.o)) {
      this.bug = null;
      for (const o of g.drones) {
        const d = dist(p, o);
        if (!o.on || o.team === p.team || d > 24 || (o.seen ||= {})[p.id] > now) continue;
        if ((d > 6 && Math.abs(wrap(Math.atan2(p.x - o.x, p.z - o.z) - p.yaw)) > 1.1) || !sees(o)) continue;
        o.seen[p.id] = now + 1.5; // whoever overlooks it may see it a little later
        if (this.wit(0.9)) {
          this.bug = { o, t: now + this.sk.react * (0.8 + g.rand() * 0.5) };
          break;
        }
      }
    }
    const B = this.bug;
    if (!B || !sees(B.o)) return false;
    const o = B.o,
      d = Math.max(0.5, Math.hypot(o.x - p.x, o.z - p.z));
    if (see && d > 8) return false; // someone with a gun is worse
    const gun = (q) => q && q.mag > 0 && !W[q.id].zoom && !['melee', 'shield'].includes(W[q.id].mode) && !W[q.id].falls;
    if (p.cur > 2 || !gun(g.held(p))) {
      const s = gun(p.prim) ? 1 : gun(p.side) ? 2 : 0;
      if (!s) return false;
      g.select(p, s);
      return true;
    }
    const w = W[g.held(p).id],
      fly = w.speed ? d / w.speed : 0,
      wob = this.sk.err * 0.55,
      [yaw, pitch] = g.sight(p.x, e, p.z, o.x + o.vx * fly, o.y + 0.09 + o.vy * fly + 0.5 * (w.grav || 0) * fly * fly, o.z + o.vz * fly),
      off = this.aim(
        yaw + Math.sin(this.w * 3.7 + this.salt) * wob - p.punchY * this.sk.comp,
        pitch + Math.sin(this.w * 4.9 + this.salt * 2) * wob * 0.7 - p.punchP * this.sk.comp,
        dt,
        1,
      );
    c.f = d < 9 ? -1 : 0;
    c.s = Math.sin(now * 2 + this.salt) > 0 ? 0.7 : -0.7;
    if (now < B.t) return true;
    if (w.mode === 'bow') c.fire = !(p.draw > 0.8 && off < 0.05);
    else if (off < 0.05 + (w.pellets ? 0.03 : 0)) c.fire = w.mode === 'auto' || !p.wasFire;
    return true;
  }
  // in a quiet moment, with a foe reported far enough away: send the drone off
  sendOff() {
    const g = this.g,
      p = this.p,
      now = g.time,
      S = this.sky;
    if (S) {
      if (now > S.t + 2.5 || !p.nades.includes('mayfly')) {
        this.sky = null;
        return false;
      }
      p.nadeI = p.nades.indexOf('mayfly');
      if (p.cur !== 4) g.select(p, 4);
      else if (now > p.next && !p.wasFire) p.cmd.fire = true;
      return true;
    }
    if (now < this.skyT || !p.nades.includes('mayfly') || p.use || p.bomb || !p.ground || p.reloadEnd || g.canDefuse(p)) return false;
    this.skyT = now + 1.5;
    if (C_near(this) || now - this.painT < 4 || !this.wit()) return false;
    const L = this.council.recent(6).filter((s) => dist(s, p) > 13 && dist(s, p) < 55);
    if (!L.length || !g.launchSpot(p)) return false;
    const s = pick(g.rand, L);
    this.sky = { t: now, x: s.x, y: s.y, z: s.z, P: null, at: 0 };
    return true;
  }
  // flying: along the way someone would walk there, and then straight at whoever it sees
  pilot(c, dt) {
    const g = this.g,
      p = this.p,
      d = p.fly,
      now = g.time,
      S = (this.sky ||= { t: now, x: d.x, y: d.y - 1.4, z: d.z, P: null, at: 0 }),
      y = d.y + 0.09;
    c.yaw = d.yaw;
    c.pitch = d.pitch;
    this.look(dt);
    // someone is at the body: drop everything
    if ((now - this.painT < 0.3 || (this.visible && dist(p, this.target) < 14)) && now > d.t0 + 0.5 && this.wit(0.12)) {
      c.alt = true;
      return;
    }
    let to = null,
      near = 26;
    for (const q of g.players) {
      if (!q.alive || q.team === p.team) continue;
      const l = Math.hypot(q.x - d.x, q.z - d.z);
      if (l < near && g.world.clear(d.x, y, d.z, q.x, q.y + 1.3, q.z)) {
        near = l;
        to = { x: q.x + q.vx * 0.2, y: q.y + 0.9, z: q.z + q.vz * 0.2 };
        Object.assign(S, { x: q.x, y: q.y, z: q.z, P: null });
      }
    }
    if (to && near < 1.6 && now > d.t0 + 0.5) c.fire = !p.wasFire;
    if (!to) {
      if (!S.P || (S.at >= S.P.length - 1 && now > S.again)) {
        // there, and nobody home: on to the next one anybody has seen
        const L = this.council.recent(9);
        if (S.P && L.length)
          Object.assign(
            S,
            pick(
              g.rand,
              L.map(({ x, y, z }) => ({ x, y, z })),
            ),
          );
        const from = g.nav.near(d.x, Math.max(0, d.y - 1.5), d.z);
        S.P = (from && g.nav.path(from, S)) || [];
        S.at = 0;
        S.again = now + 1;
      }
      const P = S.P,
        open = (n) => {
          const h = Math.min(n.y + 1.5, MAYFLY.top),
            l = Math.hypot(n.x - d.x, n.z - d.z) || 1,
            a = ((n.z - d.z) / l) * 0.3,
            b = (-(n.x - d.x) / l) * 0.3;
          return g.world.clear(d.x + a, y, d.z + b, n.x + a, h, n.z + b) && g.world.clear(d.x - a, y, d.z - b, n.x - a, h, n.z - b);
        };
      while (S.at < P.length - 1 && open(P[S.at + 1])) S.at++;
      const n = P[S.at];
      if (!n) return;
      to = { x: n.x, y: Math.min(n.y + 1.5, MAYFLY.top), z: n.z };
    }
    const dx = to.x - d.x,
      dz = to.z - d.z,
      l = Math.hypot(dx, dz),
      yaw = wrap(Math.atan2(-dx, -dz) - d.yaw),
      m = dt * (2 + g.skill),
      up = Math.atan2(to.y - y, Math.max(0.6, l)) - d.pitch;
    c.yaw = d.yaw + Math.max(-m, Math.min(m, yaw));
    c.pitch = d.pitch + Math.max(-m, Math.min(m, up));
    c.f = Math.abs(yaw) > 0.5 ? 0 : 1;
    c.walk = near > 25 && l < 5;
  }
  // ------------------------------------------------------------ grenades
  tryLob(pts, chance, flush = false) {
    const g = this.g,
      p = this.p,
      now = g.time;
    const pots = p.nades.filter((k) => W[k].mode === 'grenade');
    if (!pots.length || now < this.potT || this.throwing || p.use) return false;
    this.potT = now + 1;
    const L0 = flush && pots.some((k) => !SOFT.includes(k)) ? pots.filter((k) => !SOFT.includes(k)) : pots,
      id = pick(g.rand, L0),
      min = SOFT.includes(id) ? 5 : id === 'vortex' ? 9 : 8;
    const inReach = pts.filter((t) => {
      const d = Math.hypot(t[0] - p.x, t[1] - p.z);
      return d > min && d < 25;
    });
    if (!inReach.length || g.rand() > chance) return false;
    const t = pick(g.rand, inReach),
      gy = g.nav.near(t[0], t[2] || 0, t[1]);
    const L = { x: t[0], y: (gy ? gy.y : 0) + 0.1, z: t[1] },
      D = dist(p, L);
    if (id !== 'fog' && id !== 'vortex') for (const q of g.players) if (q.alive && q !== p && q.team === p.team && dist(q, L) < 4) return false;
    const e = g.eye(p),
      yaw = Math.atan2(p.x - L.x, p.z - L.z);
    for (const lift of [0, 1]) {
      const v = LOB,
        gr = 15,
        dy = L.y - e,
        disc = v ** 4 - gr * (gr * D * D + 2 * dy * v * v);
      if (disc < 0) return false;
      const pitch = Math.atan2(v * v + (lift ? 1 : -1) * Math.sqrt(disc), gr * D);
      // fly it in the mind first
      let x = p.x,
        y = e,
        z = p.z,
        vy = Math.sin(pitch) * v,
        hv = Math.cos(pitch) * v,
        ok = true;
      const dx = -Math.sin(yaw),
        dz = -Math.cos(yaw);
      for (let i = 0; i < 60; i++) {
        const nx = x + dx * hv * 0.05,
          nz = z + dz * hv * 0.05;
        vy -= gr * 0.05;
        const ny = y + vy * 0.05;
        if (!g.world.clear(x, y, z, nx, ny, nz)) {
          ok = Math.hypot(nx - L.x, nz - L.z) < 2.6;
          break;
        }
        x = nx;
        y = ny;
        z = nz;
      }
      if (!ok) continue;
      this.potT = now + 4 + g.rand() * 6;
      this.throwing = { id, yaw, pitch: pitch - 0.12, t: now };
      p.nadeI = p.nades.indexOf(id);
      g.select(p, 4);
      return true;
    }
    return false;
  }
  finishThrow(c, dt) {
    const g = this.g,
      p = this.p,
      T = this.throwing;
    if (g.time - T.t > 2.5 || p.cur !== 4) {
      this.throwing = null;
      return;
    }
    const off = this.aim(T.yaw, T.pitch, dt, 0.9);
    if (off < 0.03 && g.time > p.next && Math.hypot(p.vx, p.vz) < 1) {
      p.nadeI = Math.max(0, p.nades.indexOf(T.id));
      c.fire = true;
      T.held = T.t = g.time;
      if (T.id === 'blind') this.shy = g.time + 1.1;
    }
  }
}
const C_near = (b) => (b.heard && b.g.time - b.heard.t < 3) || (b.lost && b.g.time - b.lost.t < 4);

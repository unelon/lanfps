// Which map is being played. Everything here changes when useMap is called; importers always see the current one.
import { GW, GH, CELL, zonesOf, resize } from './kit.js';
import * as arena from './maps/arena.js';
import * as qanat from './maps/qanat.js';
import * as planet from './maps/planet.js';
import * as udpost from './maps/udpost.js';
export { GW, GH, CELL };
export const MAPS = { planet, udpost, arena, qanat };
export let map, zones, facing, sites, spawns, buyZones, sunDir, holds, routes, lobs, bridges, buildMap;
export function useMap(id) {
  map = MAPS[id] || arena;
  resize(map.size);
  zones = zonesOf(map.carves);
  ({ facing, sites, spawns, buyZones, sunDir, holds, routes, lobs, bridges } = map);
  buildMap = map.build;
  return map;
}
export function zoneName(x, z, y = 0) {
  let n = '';
  for (const c of zones) if (x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1) n = c.name;
  return map.placeName ? map.placeName(n, y, x, z) : n;
}
export const inRect = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
// points on a plan are [x, z], or [x, z, height] where one floor lies above another
export const heightOf = (s) => s.center[2] || 0;
useMap('arena');

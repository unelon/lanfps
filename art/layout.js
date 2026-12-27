import { writeFileSync } from 'node:fs';
import { Group } from 'three';
import { buildMap } from '../src/sim/map.js';
import { atlas } from '../src/render/atlas.js';
import { terminal } from '../src/render/terminal.js';

const map = buildMap();
const all = map.boxes.filter(b=>b.v);
const tiles = atlas(all);
const lamps = terminal(map,new Group(),()=>{}).map(({x,y,z,nx,nz,color}) => [x,y,z,nx,nz,color.r>1]);
writeFileSync('node_modules/pier-layout.json', JSON.stringify({
  lamps, boxes: all.map(b=>({...b, uv:tiles.get(b).map(tile=>tile.uv)})),
}));

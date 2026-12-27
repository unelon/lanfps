// Share deterministic lightmap islands between Three and the Blender bake.
// Six quads per box in scenery.js order. Leave a gutter for filtered lookups.
export function atlas(boxes) {
  const size=2048, padding=4;
  const tiles=[], result=new Map();
  for(const b of boxes){
    const w=b.x1-b.x0, h=b.y1-b.y0, d=b.z1-b.z0;
    const islands=[];
    result.set(b,islands);
    for(const [u,v] of [[w,d],[w,d],[d,h],[d,h],[w,h],[w,h]]) {
      const tile={u,v};
      tiles.push(tile);
      islands.push(tile);
    }
  }
  tiles.sort((a,b)=>b.v-a.v);
  for(let density=13; density>0; density--) {
    let x=0,y=0,row=0;
    for(const tile of tiles) {
      const w=Math.ceil(tile.u*density)+2*padding,h=Math.ceil(tile.v*density)+2*padding;
      if(x+w>size) {x=0;y+=row;row=0;}
      tile.uv=[(x+padding)/size,(y+padding)/size,(x+w-padding)/size,(y+h-padding)/size];
      x+=w;
      row=Math.max(row,h);
    }
    if(y+row<=size) return result;
  }
  throw new Error('Lightmap overflow');
}

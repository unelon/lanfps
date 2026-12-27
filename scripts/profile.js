// Track allocations in the test context only. Excludes GPU driver padding,
// transient stores, backing renderbuffers and the browser compositor.
export function allocations() {
  const api=WebGL2RenderingContext.prototype;
  const bytes=new Map(), links=new WeakMap();
  const formats={RGBA:4,RGB:3,R8:1,RG8:2,RGB8:3,SRGB8:3,RGBA8:4,SRGB8_ALPHA8:4,RGBA16F:8,RGBA32F:16,
    R16F:2,R32F:4,RG16F:4,RG32F:8,DEPTH_COMPONENT16:2,DEPTH_COMPONENT24:4,
    DEPTH_COMPONENT32F:4,DEPTH24_STENCIL8:4,RGB10_A2:4};
  for(const name of ['texStorage2D','texStorage3D','texImage2D','deleteTexture','linkProgram']){
    const fn=api[name];
    api[name]=function(...args){
      const res=fn.apply(this,args);
      if(name==='deleteTexture')bytes.delete(args[0]);
      else if(name==='linkProgram') links.set(this,(links.get(this)||0)+1);
      else {
        let [target,levels,format,w,h,d=1]=args;
        if(name==='texImage2D'){
          if(target!==this.TEXTURE_2D || levels!==0)return res;
          if(args.length===6){w=args[5].width;h=args[5].height;}
          levels=1;
          d=1;
        }
        const cube=target===this.TEXTURE_CUBE_MAP;
        const token=cube?this.TEXTURE_BINDING_CUBE_MAP:target===this.TEXTURE_3D?this.TEXTURE_BINDING_3D:
          target===this.TEXTURE_2D_ARRAY?this.TEXTURE_BINDING_2D_ARRAY:this.TEXTURE_BINDING_2D;
        const bpp=Object.entries(formats).find(([name])=>this[name]===format)?.[1];
        let size=0;
        for(let i=0;i<levels;i++)size+=Math.max(1,w>>i)*Math.max(1,h>>i)*
          Math.max(1,target===this.TEXTURE_3D?d>>i:d)*(cube?6:1);
        bytes.set(this.getParameter(token),{gl:this,size:size*bpp});
      }
      return res;
    };
  }
  window.linkCount=gl=>links.get(gl)||0;
  window.alloc=gl=>{
    const stores=[...bytes.values()].filter(s=>s.gl===gl);
    return {mappedTextures:stores.filter(x=>x.size).length,unknownFormats:stores.filter(x=>!x.size).length,
      storageMiB:+(stores.reduce((sum,x)=>sum+(x.size||0),0)/1048576).toFixed(1),links:links.get(gl)};
  };
}

// Executed in a disposable, offline test page. Report CPU submission and GPU
// elapsed queries separately. Never infer GPU time from the RAF interval.
export async function benchmark(presets) {
  const {stage,fx,opt}=window.game, r=stage.renderer, gl=r.getContext();
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  const result={gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'Unknown',
    readyMS:window.firstFrame,viewport:[innerWidth,innerHeight],presets:{}};
  const mean=list=>list.length?+(list.reduce((a,b)=>a+b,0)/list.length).toFixed(3):null;
  const frame=()=>new Promise(requestAnimationFrame);
  for(const [name,settings] of Object.entries(presets)){
    Object.assign(opt,settings,{auto:0,cap:0,quality:name});
    game.apply();
    game.begin({seed:7405});
    const g=game.g;
    // Keep all ten bodies active so that runs of different speeds draw
    // comparable crowds instead of ending in a kill replay.
    g.hurt=()=>{};
    g.phaseEnd=g.time+.04;
    Object.assign(g.me,{x:10,z:36,yaw:-.59,cur:1,prim:{id:'carbine',mag:30,res:90}});
    game.look.yaw=-.59;
    game.look.pitch=.15;
    g.players.slice(1).forEach((p,i)=>{
      Object.assign(p,{x:12+i%3*2.35+Math.floor(i/3)*3,z:30-Math.floor(i/3)*5,armor:100,helm:true,yaw:Math.PI});
    });
    let count=0,start=0,last=0,warmMaxMS=0,linkMaxMS=0,combatLinkMS=0;
    let links=window.alloc(gl).links;
    const linkStart=links;
    let warmLinks=links;
    const step=g.step.bind(g), render=stage.render.bind(stage);
    const gpu=[],cpu=[],delta=[],calls=[],tris=[],queries=[];
    let next=0,emit=0;
    r.info.autoReset=false;
    g.step=dt=>{
      if(!start)start=performance.now();
      step(dt);
      game.look.yaw=-.60+.35*Math.sin(g.time*1.35);
      game.look.pitch=.15+.16*Math.cos(g.time*1.45);
      if(g.time>next) {
        next=g.time+.093;
        const x=14+(emit++%3)*3;
        fx.flash([x,1.56,28],g.players[2],'rifle');
        fx.impact({x:8.19,y:1.75,z:24,nx:1,ny:0,nz:0,m:'block'});
        fx.line([x,1.56,28],[8.19,1.75,24],0xffc583);
        if(emit%14===0)fx.burst({x:21,y:.4,z:25,w:{blast:2.6,rocket:true}});
      }
      if(!g.clouds.some(c=>c.kind==='fog'))g.clouds.push({kind:'fog',x:22,y:0,z:19,r:3.9,t0:g.time-1,t1:g.time+30,by:g.me,acc:{}});
    };
    stage.render=dt=>{
      r.info.reset();
      const warm=count++<65;
      let query;
      if(ext && !warm && queries.length<32){
        query=gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      }
      render(dt);
      if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(query);}
      const stop=performance.now();
      const linked=window.linkCount(gl);
      if(linked>links) linkMaxMS=Math.max(linkMaxMS,stop-start);
      if(!warm && linked>links) combatLinkMS=Math.max(combatLinkMS,stop-start);
      links=linked;
      if(warm)warmLinks=links;
      if(warm) warmMaxMS=Math.max(warmMaxMS,stop-start);
      else {
        cpu.push(stop-start);
        delta.push(stop-last);
        calls.push(r.info.render.calls);
        tris.push(r.info.render.triangles);
      }
      last=stop; start=0;
      while(queries.length&&gl.getQueryParameter(queries[0],gl.QUERY_RESULT_AVAILABLE)) {
        const q=queries.shift();
        if(!gl.getParameter(ext.GPU_DISJOINT_EXT))gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
        gl.deleteQuery(q);
      }
    };
    while(count<66) await frame();
    const startMeasure=performance.now();
    while(performance.now()-startMeasure<8500) await frame();
    stage.render=render;
    r.info.autoReset=true;
    for(const q of queries)gl.deleteQuery(q);
    delta.sort((a,b)=>b-a);
    const worst=mean(delta.slice(0,Math.ceil(delta.length*.01)));
    result.presets[name]={frames:delta.length,active:g.players.filter(p=>p.alive).length,shots:emit,
      size:[gl.drawingBufferWidth,gl.drawingBufferHeight],fps:+(1000/mean(delta)).toFixed(1),low1:+(1000/worst).toFixed(1),
      meanMS:mean(delta),maxMS:+delta[0].toFixed(2),cpuMS:mean(cpu),gpuMS:mean(gpu),queries:gpu.length,
      combatLinkMS:+combatLinkMS.toFixed(2),warmMaxMS:+warmMaxMS.toFixed(2),linkMaxMS:+linkMaxMS.toFixed(2),newLinks:links-linkStart,postWarmLinks:links-warmLinks,
      ...window.alloc(gl),over16:delta.filter(x=>x>16.67).length,
      calls:mean(calls),triangles:mean(tris),textures:r.info.memory.textures,programs:r.info.programs.length};
    console.log(JSON.stringify(result.presets[name]));
  }
  return result;
}

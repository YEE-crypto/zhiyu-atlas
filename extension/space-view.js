/* Local Canvas 2D renderer with a perspective camera and depth-sorted geometry. */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const labelFont = '"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
  // A touch on a bubble or tab can open a view before its canvas exists.
  let lastPointer='';
  globalThis.addEventListener?.('pointerdown',e=>{lastPointer=e.pointerType;},{capture:true,passive:true});

  function div(cls, text) {
    const node = document.createElement('div');
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function rgb(color, fallback) {
    const value = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color || '');
    if (!value) return fallback;
    let digits = value[1];
    if (digits.length === 3) digits = [...digits].map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(digits.slice(i, i + 2), 16));
  }

  function ink(c, alpha, light = 1) {
    return 'rgba(' + c.map(v => Math.round(clamp(v * light, 0, 255))).join(',') + ',' + alpha + ')';
  }

  function between(c, d, p) { return c.map((v, i) => v + (d[i] - v) * p); }

  function ambientStars(count) {
    let seed = 841731;
    const next = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    return Array.from({length:count}, () => ({x:next(), y:next(), r:.22 + next() ** 3 * .9, a:.18 + next() * .48}));
  }

  function bounds(scene) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const accept = p => {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      for (const [i, v] of [p.x, p.y, p.z || 0].entries()) {
        lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v);
      }
    };
    for (const n of scene.nodes || []) accept(n);
    for (const s of scene.strokes || []) for (const p of s.points || []) accept(p);
    if (lo[0] === Infinity) return {x:0,y:0,z:0,r:1};
    return {
      x:(lo[0]+hi[0])/2, y:(lo[1]+hi[1])/2, z:(lo[2]+hi[2])/2,
      r:Math.max(.65, Math.hypot(hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2]) / 2)
    };
  }

  function cameraFor(scene) {
    const tree = scene.kind === 'tree';
    return {yaw:tree ? -.17 : -.18, pitch:tree ? -.035 : .30, zoom:1, panX:0, panY:0};
  }

  function basis(camera, center) {
    const cy=Math.cos(camera.yaw), sy=Math.sin(camera.yaw), cp=Math.cos(camera.pitch), sp=Math.sin(camera.pitch);
    const focal = Math.max(2.5, center.r * 4.1);
    return p => {
      const x = p.x-center.x, y=p.y-center.y, z=(p.z||0)-center.z;
      const horizontal = x*cy + z*sy;
      const rotatedZ = z*cy - x*sy;
      const vertical = y*cp - rotatedZ*sp;
      const depth = y*sp + rotatedZ*cp;
      const perspective = focal / Math.max(focal - depth, focal * .18);
      return {x:horizontal*perspective, y:-vertical*perspective, depth, perspective};
    };
  }

  // Fit at the initial view only. Rotation must preserve the model's scale.
  function fitting(scene, center) {
    const project = basis(cameraFor(scene), center);
    let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
    function include(p) {
      const q=project(p);
      left=Math.min(left,q.x); right=Math.max(right,q.x);
      top=Math.min(top,q.y); bottom=Math.max(bottom,q.y);
    }
    // Frame the actual stars and links. Background dust can extend off-screen.
    for (const n of scene.nodes || []) include(n);
    for (const s of scene.strokes || []) for (const p of s.points || []) include(p);
    if (left === Infinity) return {x:0,y:0,w:1,h:1};
    return {x:(left+right)/2, y:(top+bottom)/2, w:Math.max(.90,right-left), h:Math.max(.88,bottom-top)};
  }

  function connectedWood(strokes) {
    const output=[];
    const same=(a,b)=>a && b && a.x===b.x && a.y===b.y && (a.z||0)===(b.z||0);
    for(const stroke of strokes) {
      if(stroke.type==='link'||!stroke.points?.length){output.push(stroke);continue;}
      const prev=output[output.length-1];
      const merge=prev?.samples && prev.type===stroke.type && prev.group===stroke.group &&
        same(prev.points[prev.points.length-1],stroke.points[0]);
      const item=merge?prev:{...stroke,points:[],samples:[]};
      const start=merge?item.points.length-1:0;
      item.points.push(...stroke.points.slice(merge?1:0));
      item.samples.push({i:(start+item.points.length-1)/2,w:stroke.width});
      if(!merge)output.push(item);
    }
    for(const s of output) {
      if(!s.samples)continue;
      let index=0;
      s.widths=s.points.map((_,i)=>{
        while(index+1<s.samples.length-1 && i>s.samples[index+1].i)index++;
        const a=s.samples[index],b=s.samples[index+1];
        if(!b)return a.w;
        const t=clamp((i-a.i)/(b.i-a.i||1),-.5,1.5);
        return Math.max(.0007,a.w+(b.w-a.w)*t);
      });
    }
    return output;
  }

  function sprite(kind, color, cache) {
    const key=kind+color;
    if (cache.has(key)) return cache.get(key);
    const image=document.createElement('canvas');
    image.width=image.height=64;
    const c=image.getContext('2d');
    const source=rgb(color, [183,218,222]);
    const botanical=kind==='leaf'||kind==='leaf-detail';
    const tint=botanical?between(source,[176,175,151],.28):source;
    if (botanical) {
      c.translate(32,32);
      const fill=c.createLinearGradient(-11,-16,12,19);
      fill.addColorStop(0, ink(between(tint,[245,238,211],.33),1));
      fill.addColorStop(.47, ink(tint,1));
      fill.addColorStop(1, ink(between(tint,[40,62,66],.60),1));
      c.beginPath(); c.moveTo(0,27);
      c.bezierCurveTo(-16,12,-16,-6,1,-27);
      c.bezierCurveTo(17,-7,15,10,0,27);
      c.fillStyle=fill; c.fill();
      c.strokeStyle=ink(between(tint,[245,234,209],.32),.50); c.lineWidth=.85; c.stroke();
      c.beginPath(); c.moveTo(0,26); c.quadraticCurveTo(3,2,1,-23);
      const veins=kind==='leaf-detail'?[[-9,6],[0,9],[9,8],[17,5]]:[[1,8],[12,7]];
      for(const [y, span] of veins) {
        c.moveTo(1,y); c.lineTo(-span,y-8); c.moveTo(1,y-2); c.lineTo(span,y-10);
      }
      c.strokeStyle=ink([48,53,46],.40); c.lineWidth=1.0; c.stroke();
    } else {
      const g=c.createRadialGradient(32,32,0,32,32,30);
      g.addColorStop(0,ink(tint,.95));
      g.addColorStop(.12,ink(tint,.82)); g.addColorStop(.36,ink(tint,.28));
      g.addColorStop(.67,ink(tint,.075)); g.addColorStop(1,ink(tint,0));
      c.fillStyle=g; c.fillRect(0,0,64,64);
    }
    // Scene generators use a small palette. Bound the cache if a custom scene does not.
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(key,image);
    return image;
  }

  function create() {
    const element=div('zx3-view');
    element.style.position='relative';
    element.style.overflow='hidden';
    const canvas=document.createElement('canvas');
    canvas.className='zx3-canvas';
    canvas.tabIndex=0;
    canvas.setAttribute('role','application');
    canvas.setAttribute('aria-label','三维视图。方向键旋转，加减键缩放，方括号切换节点，回车打开，Home 复位。');
    Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',touchAction:'none'});
    const ctx=canvas.getContext('2d', {alpha:false});
    const toolbar=div('zx3-tools'), hint=div('zx3-help');
    const coarse=window.matchMedia('(pointer: coarse)');
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    hint.title='Shift 拖动平移 · 手机双指缩放和平移';
    const readout=div('zx3-readout');
    readout.setAttribute('aria-live','polite');
    Object.assign(readout.style,{position:'absolute',width:'1px',height:'1px',overflow:'hidden',clipPath:'inset(50%)'});
    toolbar.setAttribute('role','group'); toolbar.setAttribute('aria-label','视角控制');
    element.append(canvas,hint,toolbar,readout);

    let scene={kind:'tree',nodes:[],strokes:[],dust:[]}, options={};
    let lastScene=null, sceneKey='', center=bounds(scene), fit=fitting(scene,center), strokes=[];
    let camera=cameraFor(scene);
    let orbit=null, followPending=false;
    const cameras=new Map(), images=new Map(), stars=ambientStars(64);
    const controller=new AbortController();
    const listen=(target,event,handler,extra={}) => target.addEventListener(event,handler,{signal:controller.signal,...extra});
    let frame=0, dirty=true, dead=false;
    let width=10, height=10, ratio=1;
    let selected=null, hovered=null, hoveredLink=null, keyboardId=null, activeLink=null;
    let points=[], links=[], pointById=new Map(), pointer=new Map();
    let lastGesture=null, pointerTarget=null;
    let background=null, backgroundKey='';

    function invalidate() {
      dirty=true;
      if (!dead && !frame) frame=requestAnimationFrame(render);
    }
    function updateHint() {
      const text=coarse.matches || lastPointer==='touch' ? '单指旋转 · 双指缩放 · 点节点查看'
        : scene.kind==='universe' ? '拖动旋转 · 滚轮缩放 · 点星星或连线看关联' : '拖动旋转 · 滚轮缩放 · 点叶片看回答';
      if (hint.textContent!==text) hint.textContent=text;
    }
    listen(coarse,'change',updateHint);
    listen(window,'pointerdown',updateHint,{capture:true,passive:true});
    listen(reducedMotion,'change',invalidate);
    updateHint();

    function sceneScale(zoom) {
      const padX=Math.min(width*.075,51), padY=Math.min(height*.080,31);
      return Math.min((width-2*padX)/fit.w,(height-2*padY)/fit.h)*zoom;
    }
    function stopFollowing() {
      orbit=null;
      followPending=false;
    }
    function followLeaf() {
      const leaf=scene.nodes?.find(n=>n.kind==='leaf' && String(n.id)===selected);
      if (!leaf) return;
      const dx=leaf.x-center.x, dy=leaf.y-center.y, dz=(leaf.z||0)-center.z;
      const scale=sceneScale(camera.zoom), here=basis(camera,center)(leaf);
      const offsetX=(here.x-fit.x)*scale+camera.panX, offsetY=(here.y-fit.y)*scale+camera.panY;
      if (here.depth>=.35*Math.hypot(dx,dy,dz) && Math.abs(offsetX)<width*.18 && Math.abs(offsetY)<height*.22) return;

      // Positive camera-space depth faces the viewer. Take the shortest turn
      // and keep the trunk upright even when the leaf is near the treetop.
      const radius=Math.hypot(dx,dz);
      const heading=radius>.001 ? Math.atan2(-dx,dz) : camera.yaw;
      const delta=Math.atan2(Math.sin(heading-camera.yaw),Math.cos(heading-camera.yaw));
      const to={...camera, yaw:camera.yaw+delta, pitch:clamp(.42*Math.atan2(dy,radius),-.32,.32)};
      const front=basis(to,center)(leaf);
      const x=(front.x-fit.x)*scale+to.panX, y=(front.y-fit.y)*scale+to.panY;
      to.panX+=clamp(x,-width*.12,width*.12)-x;
      to.panY+=clamp(y,-height*.16,height*.16)-y;
      orbit={from:{...camera}, to, start:performance.now(), duration:330+Math.abs(delta)*90};
    }
    function advanceOrbit() {
      if (followPending) {
        followPending=false;
        followLeaf();
      }
      if (!orbit) return;
      const t=reducedMotion.matches ? 1 : clamp((performance.now()-orbit.start)/orbit.duration,0,1);
      const eased=t*t*(3-2*t);
      for (const prop of ['yaw','pitch','panX','panY']) {
        camera[prop]=orbit.from[prop]+(orbit.to[prop]-orbit.from[prop])*eased;
      }
      if (t===1) orbit=null;
      else invalidate();
    }
    function limitPan() {
      const extent=Math.max(1,camera.zoom);
      camera.panX=clamp(camera.panX,-width*extent*1.6,width*extent*1.6);
      camera.panY=clamp(camera.panY,-height*extent*1.6,height*extent*1.6);
    }
    function setCameraData() {
      for (const prop of ['yaw','pitch','zoom','panX','panY']) element.dataset[prop]=camera[prop].toFixed(4);
    }
    function resize() {
      const rect=canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      const w=Math.max(1,rect.width), h=Math.max(1,rect.height);
      const dpr=Math.max(1,Math.min(window.devicePixelRatio||1,2));
      if (w!==width || h!==height || ratio!==dpr) {
        width=w; height=h; ratio=dpr;
        canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
        dirty=true; backgroundKey='';
      }
      return true;
    }
    function backdrop(tree) {
      const key=[width,height,tree].join('/');
      if (!background || key!==backgroundKey) {
        background=document.createElement('canvas');
        // Broad soft color fields need less resolution than text and geometry.
        background.width=Math.max(90,Math.ceil(width*.55)); background.height=Math.max(90,Math.ceil(height*.55));
        const c=background.getContext('2d'), w=background.width,h=background.height;
        const base=c.createLinearGradient(0,0,0,h);
        base.addColorStop(0,tree?'#131516':'#0d0f13'); base.addColorStop(1,tree?'#191b1b':'#101114');
        c.fillStyle=base; c.fillRect(0,0,w,h);
        function cloud(x,y,rx,ry,co) {
          c.save(); c.translate(x*w,y*h); c.scale(rx*w,ry*h);
          const g=c.createRadialGradient(0,0,0,0,0,1);
          g.addColorStop(0,co); g.addColorStop(1,'rgba(0,0,0,0)');
          c.fillStyle=g; c.fillRect(-1,-1,2,2); c.restore();
        }
        if (tree) {
          cloud(.48,.38,.56,.64,'rgba(106,103,77,.09)');
        }
        const rim=c.createLinearGradient(0,0,0,h*.15);
        const edge=tree?'19,21,22':'13,15,19';
        rim.addColorStop(0,'rgba('+edge+',1)'); rim.addColorStop(1,'rgba('+edge+',0)');
        c.fillStyle=rim;c.fillRect(0,0,w,h*.15);
        backgroundKey=key;
      }
      ctx.drawImage(background,0,0,width,height);
      const dx=Math.sin(camera.yaw)*.021, dy=Math.sin(camera.pitch)*.043;
      ctx.fillStyle='#d6d2c4';
      for (let i=0;i<stars.length;i+=tree?4:1) {
        const p=stars[i];
        const x=((p.x+dx+1)%1)*width, y=((p.y+dy+1)%1)*height;
        ctx.globalAlpha=Math.min(.18,p.a*(tree?.21:.23));
        ctx.fillRect(x,y,p.r,p.r);
      }
      ctx.globalAlpha=1;
    }

    function render() {
      if (frame) cancelAnimationFrame(frame);
      frame=0;
      if (dead || !resize() || !dirty) return;
      dirty=false; advanceOrbit(); setCameraData();
      ctx.setTransform(ratio,0,0,ratio,0,0);
      const tree=scene.kind==='tree';
      backdrop(tree);
      const rotation=basis(camera,center);
      const scale=sceneScale(camera.zoom);
      const originX=width/2+camera.panX-fit.x*scale;
      const originY=height/2+camera.panY-fit.y*scale;
      const project=p=>{
        const q=rotation(p);
        return {x:originX+q.x*scale,y:originY+q.y*scale,depth:q.depth,k:q.perspective*scale};
      };
      const visible=(p,pad)=>p.x >=-pad && p.y>=-pad && p.x<=width+pad && p.y<=height+pad;
      const pixel=(s, factor, def)=> s>0 ? (s<.5 ? s*factor : s*camera.zoom) : def;
      // Only real connected components get a diffuse footprint. Isolated saves
      // remain individual points in space regardless of how many there are.
      if (!tree) for (const cluster of scene.clusters || []) {
        if (!cluster.linked || cluster.count<2) continue;
        const p=project(cluster), r=clamp(p.k*(.13+.023*Math.sqrt(cluster.count)),18,105);
        if (!visible(p,r)) continue;
        const color=rgb(cluster.color,[163,166,181]);
        const haze=ctx.createRadialGradient(0,0,0,0,0,1);
        haze.addColorStop(0,ink(color,.075)); haze.addColorStop(.55,ink(color,.032)); haze.addColorStop(1,ink(color,0));
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.18);ctx.scale(r,r*.62);
        ctx.fillStyle=haze;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }
      const dust=scene.dust||[];
      const grainStep=tree?3:1;
      for (let i=0;i<dust.length;i+=grainStep) {
        const d=dust[Math.min(dust.length-1,i+(Math.floor(i/grainStep)%grainStep))];
        const p=project(d);
        if (!visible(p,18)) continue;
        ctx.fillStyle=d.color || (tree?'#aab591':'#bbcede');
        if (tree) {
          const size=clamp(pixel(d.size,p.k,.7)*.72,.34,1.9);
          ctx.globalAlpha=clamp(.26+p.depth/Math.max(1,center.r)*.07,.13,.37);
          ctx.beginPath();ctx.ellipse(p.x,p.y,size*.59,size,.42,0,TAU);ctx.fill();
        } else {
          const diameter=clamp(d.size>=.1?d.size:pixel(d.size,p.k,.7),.45,1.15);
          ctx.globalAlpha=clamp(d.alpha??.14,0,.20);
          ctx.fillRect(p.x-diameter/2,p.y-diameter/2,diameter,diameter);
        }
      }
      ctx.globalAlpha=1;
      points=[]; links=[]; pointById=new Map();
      const queue=[];
      for (const stroke of strokes) {
        const path=(stroke.points || []).map(project);
        if (path.length<2) continue;
        let xMin=Infinity,xMax=-Infinity,yMin=Infinity,yMax=-Infinity,z=0,k=0;
        for (const q of path) {xMin=Math.min(xMin,q.x);xMax=Math.max(xMax,q.x);yMin=Math.min(yMin,q.y);yMax=Math.max(yMax,q.y);z+=q.depth;k+=q.k;}
        if (xMax< -18 || xMin>width+18 || yMax< -18 || yMin>height+18) continue;
        const projection={stroke,path,depth:z/path.length,k:k/path.length,xMin,xMax,yMin,yMax};
        queue.push(projection);
        if(stroke.type==='link' && stroke.id!=null) links.push(projection);
      }
      for (const n of scene.nodes || []) {
        const projected=project(n);
        const r=n.kind==='star' ? clamp(n.size>=3?n.size:3+.54*Math.log2(1+(n.degree||0)),3,5)
          : clamp(pixel(n.size,projected.k,n.kind==='leaf'?5:3),n.kind==='leaf'?1.9:2.2,29);
        const p={...projected,r,node:n};
        pointById.set(String(n.id),p);
        if (!visible(p,48)) continue;
        queue.push(p); points.push(p);
      }
      queue.sort((a,b)=>a.depth-b.depth || Number(!!a.node)-Number(!!b.node));
      const focus=selected==null?null:pointById.get(selected);
      const selectedGroup=focus?.node.group;
      if(tree) {
        for (const entry of queue) {
          if (entry===focus && entry.node?.kind==='leaf') continue;
          if (entry.node) drawNode(entry,true);
          else drawStroke(entry,selectedGroup);
        }
        if(focus?.node.kind==='leaf' && visible(focus,48))drawNode(focus,true);
      } else {
        links.sort((a,b)=>linkPriority(a.stroke)-linkPriority(b.stroke)||a.depth-b.depth);
        for(const edge of links) drawStroke(edge);
        for(const entry of queue) if(entry.node) drawNode(entry,false);
      }
      drawLabels(tree);
      ctx.globalAlpha=1;
    }

    function polyline(path) {
      ctx.beginPath(); ctx.moveTo(path[0].x,path[0].y);
      for(let i=1;i<path.length;i++) ctx.lineTo(path[i].x,path[i].y);
    }
    function linkPriority(s) {
      if(String(s.id)===hoveredLink) return 4;
      if(String(s.id)===activeLink) return 3;
      if(String(s.a)===selected || String(s.b)===selected || String(s.a)===hovered || String(s.b)===hovered) return 2;
      return s.primary===false ? 0 : 1;
    }
    function linkCenter(path) {
      const i=Math.floor((path.length-1)/2), p=path[i], q=path[i+1] || p;
      return path.length%2 ? p : {x:(p.x+q.x)/2, y:(p.y+q.y)/2};
    }
    function drawStroke(entry, group) {
      const {stroke:s,path,k,depth}=entry;
      const link=s.type==='link';
      const family=group!=null && group===s.group;
      const color=rgb(s.color,link?[151,171,177]:[139,123,105]);
      const tint=link?color:between(color,[136,128,115],.30);
      let w=s.width>0 ? (s.width<.5?s.width*k:s.width*camera.zoom) : link?1.2:1.7;
      const shade=clamp(.81+.18*depth/center.r,.58,1.1);
      ctx.lineCap='round'; ctx.lineJoin='round';
      if (link) {
        const priority=linkPriority(s),active=priority>=3,near=priority===2,dense=links.length>10;
        const stronger=clamp(s.weight??.45,0,1), primary=priority>0;
        if (active) {
          polyline(path); ctx.lineWidth=5; ctx.strokeStyle=ink([229,205,159],.15); ctx.stroke();
        }
        polyline(path);ctx.lineWidth=active?1.7:near?1.15:dense&&!primary?.55:.68+.27*stronger;
        ctx.strokeStyle=active?'#e8d8b0':ink(tint,near?.69:dense?(primary?.32:.15):.46,shade);ctx.stroke();
        const {x,y}=linkCenter(path);
        const r=active?3.35:near?2.35:dense?(primary?1.65:1.05):1.95;
        ctx.fillStyle=active?'#f9ddaa':ink(tint,near?.77:primary?.47:.29);
        ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();ctx.fill();
        return;
      }
      w=clamp(w*.80,.33,25);
      if (w<2.1) {
        polyline(path);ctx.lineWidth=w;ctx.strokeStyle=ink(tint,clamp(.41+w*.12+(family?.17:0),.40,.80),shade);ctx.stroke();
        return;
      }
      // Taper a projected branch along its centerline; a single shaded silhouette
      // joins smoothly even when the world-space skeleton changes direction.
      const left=[],right=[];
      for(let i=0;i<path.length;i++) {
        const start=path[Math.max(0,i-1)],end=path[Math.min(path.length-1,i+1)];
        const len=Math.hypot(end.x-start.x,end.y-start.y) || 1;
        const local=s.widths?.[i];
        const radius=local>0?Math.min(25,(local<.5?local*path[i].k:local*camera.zoom)*.80)/2:w*.5;
        const nx=-(end.y-start.y)/len*radius, ny=(end.x-start.x)/len*radius;
        left.push({x:path[i].x+nx,y:path[i].y+ny}); right.push({x:path[i].x-nx,y:path[i].y-ny});
      }
      const middle=Math.floor(path.length/2), l=left[middle], r=right[middle];
      const fill=ctx.createLinearGradient(l.x,l.y,r.x,r.y);
      fill.addColorStop(0,ink(tint,.94,.63*shade)); fill.addColorStop(.54,ink(tint,.96,shade));
      fill.addColorStop(1,ink(between(tint,[212,198,157],.29),.96,shade));
      ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(left[0].x,left[0].y);
      for(const p of left) ctx.lineTo(p.x,p.y);
      for(let i=right.length-1;i>=0;i--) ctx.lineTo(right[i].x,right[i].y);
      ctx.closePath();ctx.fill();
    }

    function drawNode(p,tree) {
      const {x,y,r,node:n}=p, id=String(n.id);
      const active=id===selected, hover=id===hovered || id===keyboardId;
      const color=n.color || (tree?'#c5cf91':'#b5d5f1');
      const light=clamp(.82+p.depth/center.r*.22,.52,1);
      if(n.kind==='leaf') {
        const weight=clamp(n.weight??0,0,1),lit=weight>.70||n.isRepresentative;
        if(active||hover||lit) {
          const sz=Math.max(8,r*(active||hover?2.3:1.65));
          ctx.globalAlpha=active||hover?.49:.12+.10*weight;
          ctx.drawImage(sprite('glow',color,images),x-sz,y-sz,sz*2,sz*2);
        }
        ctx.save();ctx.translate(x,y);
        const angle=(n.angle||0)*Math.cos(camera.yaw)+Math.sin(camera.yaw)*(.26+(n.z||0)*.42);
        ctx.rotate(angle);
        const side=.63+.37*Math.abs(Math.cos(camera.yaw+(n.angle||0)*.21));
        const crowded=points.length>32;
        const size=r*(active||hover?2.33:crowded?1.98:2.17);
        ctx.globalAlpha=active||hover?1:light*(lit?.98:crowded?.78:.91);
        const detail=active||hover||camera.zoom>1.55;
        ctx.drawImage(sprite(detail?'leaf-detail':'leaf',color,images),-size*side/2,-size/2,size*side,size);
        ctx.restore();
      } else if(n.kind==='star') {
        const tint=active?'#ffe1a6':color;
        const core=r+(active||hover?.35:0), glow=core*(active||hover?4.4:3.55);
        ctx.globalAlpha=active?.84:hover?.74:light*.45;
        ctx.drawImage(sprite('glow',tint,images),x-glow,y-glow,glow*2,glow*2);
        ctx.globalAlpha=1;
        const body=ink(between(rgb(tint,[202,219,225]),[255,250,231],.44),.95);
        const spike=core*(active||hover?2:1.52);
        ctx.beginPath();
        for(let i=0;i<8;i++) {
          const a=i*Math.PI/4,rr=i%2?core*.27:(i%4?spike*1.12:spike);
          const sx=x+Math.cos(a)*rr,sy=y+Math.sin(a)*rr;if(!i)ctx.moveTo(sx,sy);else ctx.lineTo(sx,sy);
        }
        ctx.closePath();ctx.fillStyle=ink(rgb(tint,[218,225,228]),active||hover?.80:.48);ctx.fill();
        ctx.beginPath();ctx.arc(x,y,core,0,TAU);ctx.fillStyle=active?'#ffffe7':body;ctx.fill();
      } else {
        const rr=clamp(r*.42,1.5,5.8);ctx.globalAlpha=hover?.95:.73;
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,rr,0,TAU);ctx.fill();
      }
      ctx.globalAlpha=1;
      if(active||hover) {
        const ring=n.kind==='star'?r+5:Math.max(7,r*1.18+2);
        ctx.beginPath();ctx.arc(x,y,ring,0,TAU);ctx.strokeStyle=active?'rgba(228,207,155,.60)':'rgba(220,229,218,.65)';ctx.lineWidth=.8;ctx.stroke();
      }
    }

    const labelTargets=[];
    function drawLabels(tree) {
      labelTargets.length=0;
      const boxes=[], branches=points.filter(p=>p.node.kind==='branch'), small=width<500;
      const moving=canvas.classList.contains('is-dragging');
      const gap=small?4:8, margin=6;
      const focusId=id=>id===selected||id===hovered||id===keyboardId;
      const overlaps=(a,b,g)=>a.x<b.x+b.w+g && a.x+a.w>b.x-g && a.y<b.y+b.h+g && a.y+a.h>b.y-g;
      const onCanvas=b=>b.x>=margin && b.y>=margin && b.x+b.w<=width-margin && b.y+b.h<=height-margin;
      const font=(active,size)=>{ctx.font=(active?'550 ':'400 ')+size+'px '+labelFont;ctx.textBaseline='middle';};
      function leader(p,b,strong) {
        const x=clamp(p.x,b.x,b.x+b.w),y=clamp(p.y,b.y+2,b.y+b.h-2);
        if(Math.hypot(x-p.x,y-p.y)<8)return;
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(x,y);
        ctx.lineWidth=.75;ctx.strokeStyle=strong?'#b8aa8e87':'#aba89b55';ctx.stroke();
      }
      function write(p,b,text,active,branch=false) {
        const tx=b.x+4,ty=b.y+b.h/2;
        if(active||branch){
          ctx.fillStyle=active?'rgba(21,22,23,.90)':'rgba(22,24,23,.74)';
          ctx.beginPath();ctx.roundRect(b.x,b.y,b.w,b.h,3);ctx.fill();
        } else {
          ctx.strokeStyle='rgba(14,16,19,.73)';ctx.lineJoin='round';ctx.lineWidth=2.4;ctx.strokeText(text,tx,ty);
        }
        ctx.fillStyle=active?'#f3e7c9':branch?'#d3d1bf':'#bfc1bb';ctx.fillText(text,tx,ty);
        boxes.push(b);
        labelTargets.push({...b,node:p.node});
      }

      // Split projected branch anchors into two ordered lanes. This leaves space
      // between labels even when rotation projects several crowns onto one spot.
      if(tree && branches.length){
        const branchSize=small?11:12;
        const sorted=[...branches].sort((a,b)=>a.x-b.x);
        const midpoint=Math.floor(sorted.length/2);
        for(const [lane,items] of [sorted.slice(0,midpoint),sorted.slice(midpoint)].entries()){
          if(!items.length)continue;
          const h=branchSize+6,step=h+gap;
          const top=margin,bottom=Math.max(top,height-h-margin-22);
          const spans=items.sort((a,b)=>a.y-b.y).map(p=>{
            const active=focusId(String(p.node.id)) || pointById.get(selected)?.node.group===p.node.group;
            font(active,branchSize);
            const raw=String(p.node.label||p.node.group||'');
            const text=p.node.count && !raw.includes(' · ')?raw+' · '+p.node.count:raw;
            const w=Math.ceil(ctx.measureText(text).width)+8, half=width/2;
            const minX=lane?half+gap/2:margin,maxX=lane?width-w-margin:half-w-gap/2;
            const x=clamp(lane?p.x+11:p.x-w-11,Math.min(minX,maxX),Math.max(minX,maxX));
            return {p,active,text,x,w,y:clamp(p.y-h-8,top,bottom)};
          });
          for(let i=1;i<spans.length;i++)spans[i].y=Math.max(spans[i].y,spans[i-1].y+step);
          spans.at(-1).y=Math.min(bottom,spans.at(-1).y);
          for(let i=spans.length-2;i>=0;i--)spans[i].y=Math.min(spans[i].y,spans[i+1].y-step);
          for(const {p,active,text,x,w,y} of spans){
            const box={x,y,w,h};leader(p,box,active);font(active,branchSize);write(p,box,text,active,true);
          }
        }
      }
      const groupRanks=p=>{
        const n=p.node,id=String(n.id);
        if(id===selected)return 1000;
        if(id===hovered||id===keyboardId)return 950;
        if(tree) return n.kind==='root'?8:n.isRepresentative?5:n.weight||0;
        return (n.degree||0)*2+(n.isRepresentative?3:0);
      };
      const targets=points.filter(p=>p.node.label && p.node.kind!=='branch');
      const ordered=targets.sort((a,b)=>groupRanks(b)-groupRanks(a)||b.depth-a.depth);
      const visited=new Set(), labels=new Set();
      const max=tree?(branches.length?1:3):small?(width<360?3:4):(width<780?6:8);
      const obstacles=tree?[]:targets.map(p=>({id:p.node.id,x:p.x-p.r-2,y:p.y-p.r-2,w:p.r*2+4,h:p.r*2+4}));
      for(const l of links){
        const mid=linkCenter(l.path);obstacles.push({x:mid.x-2,y:mid.y-2,w:4,h:4});
      }
      let count=0;
      function place(p) {
        const id=String(p.node.id),active=focusId(id);
        if(count>=max || visited.has(id) || (moving&&!active) || (tree&&branches.length&&!active))return;
        const raw=String(p.node.label),limit=active?22:12;
        const text=[...raw].length>limit?[...raw].slice(0,limit).join('')+'…':raw;
        if(!active && labels.has(text))return;
        const size=active?13:small?11:12,h=size+5; font(active,size);
        const w=Math.ceil(ctx.measureText(text).width)+8;
        const space=tree?Math.min(16,p.r)+5:p.r+4;
        let best=null,bestCost=Infinity;
        for(const extra of [0,12,28,44,60]){
          const d=space+extra;
          const coords=[[p.x+d,p.y-h/2],[p.x-w-d,p.y-h/2],[p.x-w/2,p.y-d-h],[p.x-w/2,p.y+d],
            [p.x+d*.7,p.y-d*.7-h],[p.x-w-d*.7,p.y-d*.7-h],[p.x+d*.7,p.y+d*.7],[p.x-w-d*.7,p.y+d*.7]];
          for(let i=0;i<coords.length;i++){
            const [x,y]=coords[i],box={x,y,w,h};
            if(!onCanvas(box)||boxes.some(b=>overlaps(box,b,gap)))continue;
            const covered=obstacles.reduce((n,b)=>n+Number(b.id!==p.node.id&&overlaps(box,b,1)),0);
            const cost=covered*100+extra+i*.7;
            if(cost<bestCost){best=box;bestCost=cost;}
          }
          if(bestCost<100)break;
        }
        if(!best)return;
        if(bestCost>=12)leader(p,best,active);
        write(p,best,text,active);count++;visited.add(id);labels.add(text);
      }
      const interactive=ordered.filter(p=>focusId(String(p.node.id)));
      interactive.forEach(place);
      if(!tree){
        const degrees=[...new Set(ordered.map(p=>p.node.degree).filter(d=>d>1))].sort((a,b)=>b-a);
        for(const degree of degrees){
          const groups=new Map();
          for(const p of ordered.filter(p=>p.node.degree===degree)){
            const key=p.node.clusterId||p.node.id;
            if(!groups.has(key))groups.set(key,[]);
            groups.get(key).push(p);
          }
          let round=[...groups.values()];
          for(let i=0;round.length && count<max;i++){
            for(const members of round)place(members[i]);
            round=round.filter(members=>i+1<members.length);
          }
        }
        ordered.filter(p=>p.node.isRepresentative).forEach(place);
      }
      ordered.forEach(place);
    }

    function zoomAround(factor,x=width/2,y=height/2) {
      stopFollowing();
      const old=camera.zoom;
      camera.zoom=clamp(old*factor,.42,5.5);
      const q=camera.zoom/old;
      camera.panX=(x-width/2)-(x-width/2-camera.panX)*q;
      camera.panY=(y-height/2)-(y-height/2-camera.panY)*q;
      limitPan();invalidate();
    }
    function reset() {
      stopFollowing();
      Object.assign(camera,cameraFor(scene)); hovered=hoveredLink=keyboardId=null;invalidate();
    }
    function tool(label,title,fn,key){
      const b=document.createElement('button');b.type='button';b.className='zx3-btn';
      b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.dataset.key='3d-'+key;
      listen(b,'click',fn);toolbar.append(b);
    }
    tool('−','缩小视图',()=>zoomAround(1/1.24),'minus');tool('+','放大视图',()=>zoomAround(1.24),'plus');tool('复位','复位视角',reset,'reset');

    function at(event){const r=canvas.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
    function hit(p,touch=false) {
      if(dirty)render();
      let node=null, score=Infinity, direct=false;
      for(const item of points) {
        const dist=distance(item,p);
        const core=item.node.kind==='branch'||item.node.kind==='root'?4:item.r;
        const radius=Math.max(touch?15:8,core+3);
        if(dist>radius)continue;
        // Visible body first, then proximity; nearby back-facing nodes stay accessible.
        const weight=dist/Math.max(4,core)-item.depth*.035+(dist>core?.16:0);
        if(weight<score){score=weight;node=item.node;direct=dist<=core+1;}
      }
      const picked=node?{id:String(node.id),kind:node.kind}:null;
      if(direct)return picked;
      const label=labelTargets.find(b=>p.x>=b.x && p.x<=b.x+b.w && p.y>=b.y && p.y<=b.y+b.h);
      const labelPick=label?{id:String(label.node.id),kind:label.node.kind}:null;
      if(!links.length)return labelPick || picked;
      let nearest=null,min=Infinity;
      for(const l of links) {
        const pad=touch?11:7;
        if(p.x<l.xMin-pad||p.x>l.xMax+pad||p.y<l.yMin-pad||p.y>l.yMax+pad)continue;
        const anchor=distance(linkCenter(l.path),p),priority=linkPriority(l.stroke);
        const anchorRange=touch?7:4;
        if(anchor<=anchorRange && anchor-10<min) { min=anchor-10;nearest=l.stroke; }
        if(picked || label) continue;
        for(let i=1;i<l.path.length;i++){
          const a=l.path[i-1],b=l.path[i], dx=b.x-a.x,dy=b.y-a.y;
          const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
          const d=Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
          const cost=d-(priority>=3?.5:0);
          if(d<=pad && cost<min){min=cost;nearest=l.stroke;}
        }
      }
      return nearest?{id:String(nearest.id),kind:'link'}:labelPick || picked;
    }
    function activate(h){
      if(!h)return;
      if(h.kind==='link')options.onLink?.(h.id);
      else options.onPick?.(h.id,h.kind);
    }
    function pair(){
      const [a,b]=[...pointer.values()];
      return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,distance(a,b))}:null;
    }
    listen(canvas,'pointerdown',e=>{
      if(e.button!==0 && e.button!==1)return;
      stopFollowing();
      e.preventDefault();canvas.focus({preventScroll:true});
      const pos=at(e);
      pointer.set(e.pointerId,{...pos,startX:pos.x,startY:pos.y,drag:false});
      canvas.setPointerCapture(e.pointerId);
      if(pointer.size>1) {
        for(const v of pointer.values())v.drag=true;
        pointerTarget=null;lastGesture=pair();canvas.classList.add('is-dragging');
      } else pointerTarget=hit(pos,e.pointerType==='touch');
    });
    listen(canvas,'pointermove',e=>{
      const p=at(e),old=pointer.get(e.pointerId);
      if(!old){
        if(e.pointerType==='touch')return;
        const h=hit(p);
        const nid=h && h.kind!=='link'?h.id:null, lid=h?.kind==='link'?h.id:null;
        if(nid!==hovered||lid!==hoveredLink){hovered=nid;hoveredLink=lid;canvas.style.cursor=h?'pointer':'';invalidate();}
        return;
      }
      const dx=p.x-old.x,dy=p.y-old.y;
      if(!old.drag && Math.hypot(p.x-old.startX,p.y-old.startY)>4)old.drag=true;
      old.x=p.x;old.y=p.y;
      if(!old.drag)return;
      hovered=hoveredLink=keyboardId=null;canvas.classList.add('is-dragging');canvas.style.cursor='grabbing';
      if(pointer.size>1){
        const next=pair();
        if(lastGesture && next){
          zoomAround(clamp(next.d/lastGesture.d,.6,1.6),lastGesture.x,lastGesture.y);
          camera.panX+=next.x-lastGesture.x;camera.panY+=next.y-lastGesture.y;limitPan();
        }
        lastGesture=next;
      } else if(e.shiftKey || (e.buttons&4)){
        camera.panX+=dx;camera.panY+=dy;limitPan();
      } else {
        camera.yaw=(camera.yaw+dx*.0065)%TAU;
        camera.pitch=clamp(camera.pitch+dy*.0063,-1.46,1.46);
      }
      invalidate();
    });
    function end(e,click) {
      const held=pointer.get(e.pointerId);
      if(!held)return;
      pointer.delete(e.pointerId);
      if(e.type!=='lostpointercapture' && canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
      if(click&&!held.drag&&pointer.size===0) {
        const h=hit(at(e),e.pointerType==='touch');
        if(h && h.id===pointerTarget?.id && h.kind===pointerTarget.kind)activate(h);
      }
      pointerTarget=null;
      if(pointer.size<2)lastGesture=null;
      if(!pointer.size){canvas.classList.remove('is-dragging');canvas.style.cursor='';invalidate();}
    }
    listen(canvas,'pointerup',e=>end(e,true));
    listen(canvas,'pointercancel',e=>end(e,false));
    listen(canvas,'lostpointercapture',e=>end(e,false));
    listen(canvas,'pointerleave',()=>{if(!pointer.size){hovered=hoveredLink=null;canvas.style.cursor='';invalidate();}});
    listen(canvas,'wheel',e=>{
      e.preventDefault();const p=at(e);
      const unit=e.deltaMode===1?16:e.deltaMode===2?height:1;
      zoomAround(Math.exp(-clamp(e.deltaY*unit,-240,240)*.0018),p.x,p.y);
    },{passive:false});
    listen(canvas,'keydown',e=>{
      let handled=true;
      if (e.key.startsWith('Arrow') || e.key==='[' || e.key===']') stopFollowing();
      switch(e.key){
        case 'ArrowLeft':camera.yaw-=.12;break;
        case 'ArrowRight':camera.yaw+=.12;break;
        case 'ArrowUp':camera.pitch=clamp(camera.pitch-.11,-1.46,1.46);break;
        case 'ArrowDown':camera.pitch=clamp(camera.pitch+.11,-1.46,1.46);break;
        case '+':case '=':zoomAround(1.20);break;
        case '-':case '_':zoomAround(1/1.20);break;
        case 'Home':case '0':reset();break;
        case '[':case ']':{
          const nodes=(scene.nodes||[]).filter(n=>n.kind==='star'||n.kind==='leaf');
          if(nodes.length){
            const cur=nodes.findIndex(n=>String(n.id)===(keyboardId||selected));
            const idx=e.key===']'?(cur+1)%nodes.length:(cur<=0?nodes.length-1:cur-1);
            keyboardId=String(nodes[idx].id);readout.textContent=nodes[idx].label||'回答';
          }break;
        }
        case 'Enter':case ' ':{
          const n=pointById.get(keyboardId||hovered||selected)?.node;
          if(n)activate({id:String(n.id),kind:n.kind});
          else if(hoveredLink||activeLink)activate({id:hoveredLink||activeLink,kind:'link'});
          break;
        }
        default:handled=false;
      }
      if(handled){e.preventDefault();e.stopPropagation();invalidate();}
    });
    const observer=new ResizeObserver(invalidate);observer.observe(canvas);
    function update(next,config={}) {
      if(dead||!next)return;
      scene=next;options=config;
      const key=String(config.sceneKey??scene.kind);
      const switched=key!==sceneKey;
      if(switched){
        sceneKey=key;
        camera=cameras.get(key)||cameraFor(scene);
        cameras.set(key,camera);
        hovered=hoveredLink=keyboardId=null;canvas.style.cursor='';
      }
      const selection=config.selectedId==null?null:String(config.selectedId);
      const changed=lastScene!==scene;
      // An external selection may arrive before the question's leaves load.
      if(switched || selection!==selected || (changed && selection!==null &&
        !lastScene?.nodes?.some(n=>String(n.id)===selection))) {
        stopFollowing();
        followPending=scene.kind==='tree' && selection!==null;
      }
      if(changed){center=bounds(scene);fit=fitting(scene,center);strokes=connectedWood(scene.strokes||[]);lastScene=scene;}
      selected=selection;
      activeLink=config.activeLinkId==null?null:String(config.activeLinkId);
      element.dataset.kind=scene.kind;
      updateHint();
      setCameraData();invalidate();
    }
    function project(id) {
      if(dirty)render();
      const p=pointById.get(String(id));
      if(p)return {x:p.x,y:p.y,depth:p.depth,r:p.r};
      const link=links.find(l=>String(l.stroke.id)===String(id));
      if(!link)return null;
      const path=link.path, i=Math.floor((path.length-1)/2),t=path.length%2===1?0:.5;
      const a=path[i],b=path[i+1]||a;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,depth:link.depth,r:4};
    }
    function destroy(){
      dead=true;controller.abort();observer.disconnect();if(frame)cancelAnimationFrame(frame);
      for(const id of pointer.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
      pointer.clear();images.clear();cameras.clear();element.remove();
    }
    return {element, update, destroy, project};
  }

  globalThis.ZXSpaceView=Object.freeze({create});
})();

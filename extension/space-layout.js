(() => {
  'use strict';

  const turn = Math.PI * 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const leafTints = ['#9cddbf', '#e2c38d', '#abe5d4', '#b4bfdc', '#d6b9cf', '#b7d599'];
  const starTints = ['#a3e0e4', '#ddc4ff', '#f4d399', '#b4cbff', '#ebbfce', '#a6dfc8'];
  const point = (x, y, z) => ({x, y, z});
  const between = (a, b, t) => point(a.x + (b.x-a.x)*t, a.y + (b.y-a.y)*t, a.z + (b.z-a.z)*t);
  const polar = (r, a, y) => point(r * Math.cos(a), y, .86 * r * Math.sin(a));
  const scene = kind => ({kind, nodes: [], strokes: [], dust: []});

  function hash(value) {
    let h = 2166136261;
    for (const ch of String(value)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    return h >>> 0;
  }

  function random(seed) {
    let state = hash(seed);
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let n = Math.imul(state ^ state >>> 15, state | 1);
      n ^= n + Math.imul(n ^ n >>> 7, n | 61);
      return ((n ^ n >>> 14) >>> 0) / 4294967296;
    };
  }

  function mix(a, b, t) {
    let hex = '#';
    for (const pos of [1, 3, 5]) {
      const x = parseInt(a.slice(pos, pos + 2), 16), y = parseInt(b.slice(pos, pos + 2), 16);
      hex += Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
    }
    return hex;
  }

  function label(value, limit = 17) {
    const chars = [...String(value || '').replace(/\s+/g, ' ').trim()];
    return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : chars.join('');
  }

  function rowsById(rows) {
    const unique = new Map(), seen = new Set();
    for (const row of rows || []) {
      if (row?.id == null) continue;
      const key=String(row.id).trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      unique.set(row.id, row);
    }
    return unique;
  }

  function curve(a, c, d, b, steps) {
    const result = [point(a.x,a.y,a.z)];
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      result.push(between(between(between(a,c,t), between(c,d,t), t),
        between(between(c,d,t), between(d,b,t), t), t));
    }
    result.push(point(b.x,b.y,b.z));
    return result;
  }

  // Every botanical fork shares an endpoint with its parent. Separate pieces
  // give a limb an actual taper even on renderers with constant-width strokes.
  function wood(out, points, start, end, tint, type, group, pieces) {
    for (let i = 0; i < pieces; i++) {
      const begin = Math.round(i * (points.length - 1) / pieces);
      const finish = Math.round((i + 1) * (points.length - 1) / pieces);
      const t = (i + .45) / pieces;
      out.strokes.push({points: points.slice(begin, finish + 1), width: start + (end-start)*t,
        color: mix(tint, '#c6cab5', .20*t), type, group});
    }
  }

  function limb(out, a, b, width, tip, tint, group, rng, type = 'wood') {
    const dx = b.x-a.x, dy = b.y-a.y, dz = b.z-a.z, side = (rng() - .5) * .34;
    const c = point(a.x+dx*.22-dz*side, a.y+dy*.43, a.z+dz*.22+dx*side);
    const d = point(a.x+dx*.82+dz*side*.35, a.y+dy*.60, a.z+dz*.82-dx*side*.35);
    const pieces = width > .02 ? 4 : width > .006 ? 2 : 1;
    wood(out, curve(a,c,d,b,pieces*3), width, tip, tint, type, group, pieces);
  }

  function bud(out, pos, tint, rng) {
    out.dust.push({...pos, size: .0025 + rng()*.004, color: tint});
  }

  function treeWeights(rows, maxVotes) {
    const tagCounts = new Map();
    const byRow = rows.map(row => {
      const tags = new Set((Array.isArray(row.tags) ? row.tags : []).filter(t=>typeof t==='string' && t.trim()).map(t=>t.trim().toLowerCase()));
      for (const tag of tags) tagCounts.set(tag,(tagCounts.get(tag) || 0)+1);
      return {row,tags};
    });
    let leader, top = 0;
    const result = new Map();
    for (const {row,tags} of byRow) {
      const votes = Number.isFinite(row.votes) && row.votes>0 ? row.votes : 0;
      const reception = Math.log1p(votes) / Math.log1p(Math.max(20,maxVotes));
      let support = 0;
      for (const tag of tags) support = Math.max(support,(tagCounts.get(tag)-1)/Math.max(1,rows.length-1));
      const score = support + reception*.45;
      if (score>top) { top=score; leader=row.id; }
      result.set(row.id,{weight:reception*.82 + support*.18,isRepresentative:false});
    }
    if (leader!==undefined) result.get(leader).isRepresentative=true;
    return result;
  }

  function tree(question = {}, answers = []) {
    const out = scene('tree'), records = rowsById(answers);
    if (!records.size) return out;
    const rng = random('tree:' + (question.id || question.title));
    const groups = new Map();
    for (const row of records.values()) {
      const group = row.group || '其他角度';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(row);
    }
    const twist = (rng() - .5) * .9;
    const spine = t => point(-.09 + .22*t + .042*Math.sin(7.2*t+.2),
      -.80 + 1.37*t, .055*Math.sin(6*t+twist) + .07*t);
    const root = spine(0);
    out.nodes.push({...root, id: 'root:' + (question.id || ''), kind: 'root',
      label: label(question.title || '当前问题'), size: .044, color: '#d7b78a'});
    const trunk = Array.from({length: 33}, (_, i) => spine(i/32));
    wood(out, trunk,.027,.0019,'#827b6b','wood',undefined,10);

    // Slender exposed roots ground the silhouette without adding data nodes.
    for (let i = 0; i < 3; i++) {
      const a = i*goldenAngle + twist, foot = polar(.12 + rng()*.09, a, -.84 - rng()*.048);
      const c = point(root.x + .024*Math.cos(a), root.y-.07, root.z+.024*Math.sin(a));
      const d = point(foot.x*.56,foot.y+.012,foot.z*.56);
      wood(out, curve(root,c,d,foot,9),.0068,.0006,'#726f66','wood',undefined,3);
    }

    const sorted = [...groups].sort(([a], [b]) => a.localeCompare(b, 'zh-CN'));
    // Reserve angular width by actual leaf count. A large viewpoint must
    // occupy more than a single narrow wedge among many one-answer groups.
    const weight = items => Math.pow(items.length, .95) + .45;
    const totalWeight = sorted.reduce((sum,[,items]) => sum+weight(items),0);
    // Two long lateral sprays emerge well below the crown, and taller sprays
    // sit forward and behind them. Each level carries actual answer leaves.
    const elevation = a => -.08 + .85*(1 - Math.abs(Math.cos(a+.15))**3.5) +
      .11*Math.sin(a) + .075*Math.cos(a);
    let sector = -.5*Math.PI + twist;
    const maxVotes = [...records.values()].reduce((v,row)=>Math.max(v,Number.isFinite(row.votes)?row.votes:0),0);
    sorted.forEach(([group, source]) => {
      const rows = [...source].sort((a,b) => String(a.id).localeCompare(String(b.id),'en'));
      const weights = treeWeights(rows,maxVotes), sum = point(0,0,0);
      const span = turn * weight(rows) / totalWeight, middle = sector + span*.5;
      const rt = random('bough:'+group+':'+(question.id || ''));
      const tint = leafTints[hash(group) % leafTints.length], bark = mix('#88877a',tint,.17);
      const floor = Math.min(...Array.from({length:7},(_,i) => elevation(sector+span*i/6)));
      const startT = Math.round(Math.max(4, Math.min(24, (floor+.37)*32/1.37))) / 32;
      const base = spine(startT), singleGroup = sorted.length === 1;
      const split = polar(singleGroup ? .055 : .18 + .09*rt(), middle,base.y+.105+rt()*.095);
      limb(out,base,split,.009+Math.min(.006,Math.sqrt(rows.length)*.00085),.0056,bark,group,rt);

      // Each bough holds a patch of crown. A single viewpoint can fill the
      // entire crown, but its leaves still trace back to the same named fork.
      const boughs = Math.min(rows.length, Math.max(Math.ceil(rows.length/10), Math.ceil(span*1.05)));
      for (let b = 0; b < boughs; b++) {
        const first = Math.floor(b*rows.length/boughs), end = Math.floor((b+1)*rows.length/boughs);
        const a = sector + span*(b+.5)/boughs;
        const tier = elevation(a)+(rt()-.5)*.10, lateral = Math.abs(Math.cos(a+.15));
        const reach = .31+.16*lateral+.09*rt();
        const shoulder = polar(reach,a,split.y + Math.max(.04,(tier-split.y)*.49));
        limb(out,split,shoulder,.0076,.0034,bark,group,rt);
        const clumps = Math.ceil((end-first)/3);
        for (let c = 0; c < clumps; c++) {
          const start = first+Math.floor(c*(end-first)/clumps), stop = first+Math.floor((c+1)*(end-first)/clumps);
          const patch = (c+.5)/clumps, patchAngle = a + (patch-.5)*span/boughs*.94;
          const clusterReach = .39+.43*patch+.16*lateral+.09*rt();
          const clusterHeight = tier + .32*(patch-.5) + (rt()-.5)*.12;
          const targets = [];
          for (let i = start; i < stop; i++) {
            const answer = rows[i], local = random('leaf:'+answer.id);
            const angle = patchAngle + ((i-start+.5)/(stop-start)-.5)*span/(boughs*clumps)*.95 + (local()-.5)*.19;
            const radius = clusterReach + (local()-.5)*.17;
            const height = Math.max(shoulder.y+.018,clusterHeight+(local()-.5)*.15);
            targets.push({answer, local, angle, p:polar(radius,angle,height)});
          }
          const center = targets.reduce((acc,{p})=>point(acc.x+p.x,acc.y+p.y,acc.z+p.z),point(0,0,0));
          const avg = point(center.x/targets.length,center.y/targets.length,center.z/targets.length);
          const twig = between(shoulder,avg,.61);
          twig.y -= .028;
          limb(out,shoulder,twig,.0042,.0018,bark,group,rt);
          for (const {answer, local, angle, p} of targets) {
            limb(out,twig,p,.0024,.0008,mix(bark,tint,.30),group,local,'twig');
            sum.x+=p.x; sum.y+=p.y; sum.z+=p.z;
            const prominence = weights.get(answer.id);
            out.nodes.push({...p, id:answer.id, kind:'leaf', group, color:mix(tint,'#e1d5a5',local()*.27),
              ...prominence, size:.020+.025*prominence.weight+Number(prominence.isRepresentative)*.003,
              angle:1.05*Math.cos(angle)+(local()-.5)*.64,
              label:globalThis.ZXModel.caption(answer)});
            if (local() > .55) bud(out,between(twig,p,.64),mix(bark,tint,.50),local);
          }
        }
      }
      const count = rows.length, centroid = point(sum.x/count,sum.y/count,sum.z/count);
      const radial = Math.hypot(centroid.x,centroid.z);
      const dx = radial>.10 ? centroid.x/radial : Math.cos(middle);
      const dz = radial>.10 ? centroid.z/radial : Math.sin(middle);
      const branch = point(centroid.x+dx*.095,centroid.y+.10,centroid.z+dz*.095);
      out.nodes.push({...branch, id:'branch:'+group, kind:'branch', group, count, groupSize:count,
        centroid, weight:count/records.size, label:group+' · '+count, size:.023, color:mix(tint,'#d0c6ac',.18)});
      sector += span;
    });

    // Fine bare twigs keep even a young tree recognizable; only attached
    // labelled leaves belong to answers. These strokes have no selectable ID.
    const shoots = records.size < 8 ? 5 : records.size < 36 ? 3 : 2;
    for (let i = 0; i < shoots; i++) {
      const t = (7 + (i*3)%22) / 32, from = spine(t), angle = i*goldenAngle + .23;
      const sway = .44 + rng()*.34, elbow = polar(sway*.65,angle,from.y+.15);
      const top = polar(sway,angle+.16,Math.max(elbow.y+.09,elevation(angle)-.17));
      limb(out,from,elbow,.0048,.0023,'#777568',undefined,rng);
      limb(out,elbow,top,.0038,.0011,'#929482',undefined,rng,'twig');
      for (const dir of [-1,1]) {
        const tip = polar(sway + dir*.1,angle+dir*.26,top.y+.08+rng()*.14);
        limb(out,top,tip,.0026,.0009,'#a5a387',undefined,rng,'twig');
        bud(out,tip,'#babd93',rng);
      }
    }
    return out;
  }

  function galaxyPlane(u, v, lift = 0) {
    // Tilt the disk in two axes so it keeps visible depth while orbiting.
    return point(u + .13*v, .70*v + .19*u + .58*lift, .54*v - .16*u + .82*lift);
  }

  function components(records, links) {
    const adjacency = new Map([...records.keys()].map(id => [id, []]));
    const keys = new Map([...records.keys()].map(id=>[String(id),id]));
    const questions = new Map(), titles = new Map();
    for (const row of records.values()) {
      const id = String(row.questionId || /\/question\/(\d+)/.exec(row.url || '')?.[1] || '');
      if (id) {
        questions.set(row.id,id);
        const title = row.questionTitle?.trim();
        if (title) titles.set(title,titles.has(title) && titles.get(title)!==id ? null : id);
      }
    }
    for (const row of records.values()) {
      const title = row.questionTitle?.trim();
      if (!questions.has(row.id) && title && titles.get(title)!==null) questions.set(row.id,titles.get(title) || 'title:'+title);
    }
    const edges = [], used = new Set();
    for (const link of links || []) {
      const a = keys.get(String(link?.a)), b = keys.get(String(link?.b));
      if (a==null || b==null || a===b || (questions.has(a) && questions.get(a)===questions.get(b))) continue;
      const pair = JSON.stringify([String(a),String(b)].sort());
      if (used.has(pair)) continue;
      const terms = new Set([...(link.label || '').matchAll(/「([^」]+)」/g)].map(hit=>hit[1]));
      const weight = Number.isFinite(link.weight) ? Math.max(0,Math.min(1,link.weight)) : .40+Math.min(3,terms.size)*.18;
      used.add(pair); edges.push({...link,a,b,pair,weight});
      adjacency.get(a).push(b); adjacency.get(b).push(a);
    }
    const rank = (a,b) => adjacency.get(b).length-adjacency.get(a).length ||
      (Number(records.get(b).votes) || 0)-(Number(records.get(a).votes) || 0) || String(a).localeCompare(String(b),'en');
    const order = [...records.keys()].sort(rank);
    const visited = new Set(), clusters = [], kin = new Map();
    for (const id of order) {
      if (visited.has(id)) continue;
      if (!adjacency.get(id).length) {
        const group = questions.has(id) ? 'question:'+questions.get(id) : 'answer:'+id;
        if (!kin.has(group)) kin.set(group,{id:group,ids:[],linked:false});
        kin.get(group).ids.push(id);
        continue;
      }
      const ids = [id]; visited.add(id);
      for (let i = 0; i < ids.length; i++) {
        for (const next of adjacency.get(ids[i])) if (!visited.has(next)) { visited.add(next); ids.push(next); }
      }
      ids.sort(rank);
      clusters.push({id:'linked:'+ids.map(String).sort()[0],ids,linked:true});
    }
    clusters.push(...kin.values());

    // Give the strongest spanning tree a little more contrast in dense clusters.
    const roots = new Map(order.map(id=>[id,id]));
    function root(id) {
      while (roots.get(id)!==id) { roots.set(id,roots.get(roots.get(id))); id=roots.get(id); }
      return id;
    }
    const strength = e=>adjacency.get(e.a).length+adjacency.get(e.b).length;
    edges.sort((x,y)=>y.weight-x.weight || strength(y)-strength(x) || x.pair.localeCompare(y.pair,'en'));
    for (const edge of edges) {
      const a=root(edge.a), b=root(edge.b);
      edge.primary = a!==b;
      if (edge.primary) roots.set(b,a);
    }
    return {clusters, edges, adjacency};
  }

  function universe(saved = [], links = []) {
    const out = scene('universe'), records = rowsById(saved);
    out.clusters=[];
    if (!records.size) return out;
    const {clusters,edges,adjacency} = components(records,links), stars = new Map();
    const dustRng = random('知屿 / 旋臂星尘');
    const componentCount = clusters.length;
    clusters.forEach(({id:clusterId,ids,linked},g) => {
      const a = .32+g*goldenAngle, many = componentCount > 1;
      const r = componentCount === 2 ? .56 : .87*Math.pow((g+.22)/componentCount,.64);
      const axis = componentCount === 2 ? .19+g*Math.PI : a;
      const cx = many ? r*Math.cos(axis) : 0, cy = many ? r*Math.sin(axis) : 0;
      const available = many ? Math.min(.38, .72/Math.sqrt(componentCount)) : .89;
      const radius = linked ? Math.min(available,.38+.14*Math.sqrt(ids.length-1))
        : Math.min(available,(.13+.052*Math.sqrt(ids.length-1))*(many?.86:1));
      const tint = starTints[hash(clusterId)%starTints.length];
      const sum = point(0,0,0);
      ids.forEach((id,i) => {
        const row = records.get(id), rnd = random('star:'+id);
        const pair = ids.length === 2;
        const orbit = ids.length < 2 ? 0 : pair ? radius*.72 : radius*Math.sqrt(i/(ids.length-.35));
        const theta = pair ? .3+i*Math.PI : i*goldenAngle + .65*orbit + g*.4;
        const depth = ids.length === 1 ? (many ? (rnd()-.5)*.34 : .025)
          : pair ? (i ? -1 : 1)*radius*.18 : (rnd()-.5)*radius*.48;
        const p = galaxyPlane(cx+orbit*Math.cos(theta),cy+orbit*Math.sin(theta),depth);
        const degree = adjacency.get(id).length;
        const node = {...p, id, kind:'star', group:row.group, label:globalThis.ZXModel.caption(row),
          clusterId, degree, isRepresentative:linked && i===0, color:mix(tint,'#fff4d8',.23+rnd()*.32),
          size:3+2*Math.min(3,degree)/3};
        stars.set(id,node); out.nodes.push(node);
        sum.x+=p.x; sum.y+=p.y; sum.z+=p.z;
      });
      const count = ids.length, middle = point(sum.x/count,sum.y/count,sum.z/count);
      let extent = 0;
      for (const id of ids) {
        const n=stars.get(id);
        extent=Math.max(extent,Math.hypot(n.x-middle.x,n.y-middle.y,n.z-middle.z));
      }
      out.clusters.push({...middle,id:clusterId,linked,count,color:tint,radius:extent,
        label:linked ? stars.get(ids[0]).label : records.get(ids[0]).questionTitle || '',
        representativeId:linked ? ids[0] : null});
    });
    for (const link of edges) {
      const a = stars.get(link.a), b = stars.get(link.b), rnd = random('edge:'+link.a+'/'+link.b);
      const c = between(a,b,.31), d = between(a,b,.69);
      const dist = Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z), lift = (.06+.08*rnd())*dist;
      c.y += lift; d.y += lift; c.z += lift*.54; d.z += lift*.72;
      out.strokes.push({id:'edge-'+link.a+'-'+link.b, a:link.a, b:link.b, type:'link',
        color:mix(a.color,b.color,.48), width:.0028+.0022*link.weight, weight:link.weight,
        primary:link.primary, label:link.label, points:curve(a,c,d,b,15)});
    }

    // The broad spiral and soft central bulge are inert points. No decorative
    // line can be mistaken for a relationship between saved answers.
    const grains = 114 + Math.min(34,records.size);
    for (let i = 0; i < grains; i++) {
      const arm = i%3, radius = Math.pow(dustRng(),.68)*1.13;
      const theta = arm*turn/3 + radius*4.12 + (dustRng()-.5)*(.31+.68*radius);
      const mist = (.12 + .18*(1-radius))*(dustRng()+dustRng()-1);
      const pos = galaxyPlane(radius*Math.cos(theta),radius*Math.sin(theta),mist);
      out.dust.push({...pos, kind:'background', size:.50+Math.pow(dustRng(),2)*.60, alpha:.06+dustRng()*.12,
        color:mix(['#78979c','#89889e','#a4988c'][arm],'#bdc8cc',dustRng()*.42)});
    }
    for (let i = 0; i < 28; i++) {
      const radius = .42*Math.pow(dustRng(),1.65), angle = dustRng()*turn;
      const pos = galaxyPlane(radius*Math.cos(angle),radius*Math.sin(angle),(dustRng()+dustRng()-1)*(.035+radius*.3));
      out.dust.push({...pos, kind:'background', size:.52+dustRng()*.48, alpha:.055+dustRng()*.12,
        color:mix('#929ba9','#dfcfa6',(1-radius/.42)*dustRng()*.55)});
    }
    return out;
  }

  globalThis.ZXSpaceLayout = Object.freeze({tree,universe});
})();

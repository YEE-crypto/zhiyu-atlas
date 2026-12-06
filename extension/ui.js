(() => {
  'use strict';

  const colors = ['#a4c8b8', '#d7bf9e', '#b9b3ce', '#a6bbce', '#cfb2b5', '#b8c3a4', '#deaa87'];
  const icons = {
    bubbles: ['M13 6a4 4 0 1 1 8 0 4 4 0 0 1-8 0', 'M3 14a6 6 0 1 1 12 0 6 6 0 0 1-12 0', 'M16 18a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0'],
    tree: ['M5 4v12a3 3 0 0 0 3 3h9', 'M5 8h12', 'M17 5h4v5h-4z', 'M17 16h4v5h-4z'],
    universe: ['m4 17 6-10 9 7', 'M2 19l2-2m13-2 3-1', 'M8 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0', 'M2 18a2 2 0 1 1 4 0 2 2 0 0 1-4 0', 'M17 14a2 2 0 1 1 4 0 2 2 0 0 1-4 0'],
    close: ['m6 6 12 12M18 6 6 18'],
    arrow: ['M5 12h13m-5-5 5 5-5 5'],
    external: ['M13 5h6v6m0-6-9 9', 'M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4'],
    star: ['m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z'],
    reload: ['M20 10a8 8 0 1 0-1.5 8M20 4v6h-6'],
    plus: ['M12 5v14M5 12h14'],
    check: ['m4 12 5 5L20 6'],
    quote: ['M9 5C5 7 3 10 3 14h5v5H3v-5', 'M20 5c-4 2-6 5-6 9h5v5h-5v-5'],
    link: ['m10 14 4-4', 'm8 16-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0', 'm16 8 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0'],
    list: ['M8 6h12M8 12h12M8 18h12', 'M4 6h.01M4 12h.01M4 18h.01'],
    back: ['m14 6-6 6 6 6'],
  };
  const names = { bubbles: '回答气泡', tree: '知识树', universe: '我的宇宙' };
  const ns = 'http://www.w3.org/2000/svg';

  function el(tag, cls, value) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined && value !== null) node.textContent = value;
    return node;
  }
  function svg(tag, attrs) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function icon(name) {
    const node = svg('svg', { viewBox: '0 0 24 24', width: 17, height: 17, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.65, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    for (const d of icons[name]) node.append(svg('path', { d }));
    return node;
  }
  function button(label, action, cls = '', glyph = '', key = '') {
    const node = el('button', cls);
    node.type = 'button';
    node.setAttribute('aria-label', label);
    if (glyph) node.append(icon(glyph));
    if (cls.includes('icon-only')) node.title = label;
    else node.append(el('span', '', label));
    if (key) node.dataset.key = key;
    node.addEventListener('click', action);
    return node;
  }
  function byGroup(answers, byQuestion = false) {
    const groups = new Map();
    for (const answer of answers) {
      const group = byQuestion ? answer.questionTitle || '来源问题' : answer.group || '其他观点';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(answer);
    }
    return groups;
  }
  function excerpt(answer) {
    return answer.summary || answer.text || '查看原回答';
  }
  function author(answer) {
    const name=String(answer.author || '').trim();
    return !name || /^(?:知乎用户|匿名(?:用户)?|佚名|未知|未知作者|作者未(?:显示|提供)|未提供作者)$/.test(name) ? '知乎回答摘录' : name;
  }
  function tint(node, color) {
    node.style.setProperty('--accent', color);
    return node;
  }
  function compact(num) {
    if (num >= 10000) return (num / 10000).toFixed(num >= 100000 ? 0 : 1).replace(/\.0$/, '') + '万';
    return String(num);
  }
  function empty(title, message, glyph) {
    const box = el('div', 'zx-empty');
    box.append(icon(glyph), el('h3', '', title), el('p', '', message));
    return box;
  }
  function groupHead(label, count, color) {
    const head = el('div', 'zx-group-head');
    head.append(tint(el('i', 'zx-dot'), color), el('strong', '', label), el('span', 'zx-count', count));
    return head;
  }

  function hash(value) {
    let result = 2166136261;
    for (const char of String(value)) result = Math.imul(result ^ char.codePointAt(0), 16777619);
    return result >>> 0;
  }

  function randomSource(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function bubbleMetric(answer) {
    if (Number.isFinite(answer.views) && answer.views > 0) return {value: answer.views, unit:'阅'};
    if (Number.isFinite(answer.votes) && answer.votes > 0) return {value: answer.votes, unit:'赞'};
    return null;
  }

  const faceText = (value,max) => [...String(value || '').trim().replace(/\s+/g,' ')].slice(0,max).join('');
  const faceKey = value => String(value).toLowerCase().replace(/[\s·…]/g,'');
  function claimPrefix(claim,limit) {
    const chars = [...claim];
    const prefix = chars.slice(0,limit).join('');
    // A cropped product or method name can identify an entirely different term.
    if (/[A-Za-z0-9.+#-]/.test(chars[limit] || '') && /[A-Za-z0-9.+#-]$/.test(prefix)) {
      return prefix.replace(/[A-Za-z0-9.+#-]+$/,'').replace(/[ ·、/]+$/,'');
    }
    if (/\p{Script=Han}/u.test(chars[limit] || '') && /^[A-Za-z][A-Za-z0-9.+#-]+\p{Script=Han}$/u.test(prefix)) {
      return chars.slice(0,limit-1).join('');
    }
    return prefix.replace(/[ ·、/]+$/,'');
  }
  const faceSegmenter = typeof Intl.Segmenter==='function' ? new Intl.Segmenter('zh',{granularity:'word'}) : null;
  function shortClaim(base,limit) {
    if (limit<1) return '';
    if ([...base].length<=limit) return base;
    let head = claimPrefix(base,limit);
    if (faceSegmenter) {
      for (const {index,segment} of faceSegmenter.segment(base)) {
        if (index<head.length && index+segment.length>head.length) head = head.slice(0,index);
      }
    }
    head = head.replace(/[·、/ 把将从向在用到对与和成的]+$/,'');
    return [...head].length>=4 ? head : '';
  }
  function bubbleKeywords(answer, claim) {
    const ignored = /^(?:不知道|一大堆|不出来|下不去|不下去|在于|兄弟们|广大|基于|有些人|过剩|开始|也没有|不限于|地方|面对|体会到|惜春|北半球|学习|项目|其他角度|教程|建议|作者|未分类|有人|很多|一点|一个|一些|其实|觉得|喜欢|有点|什么|怎么|可能|当然|前言|参见|比如|两个|一下|可以|需要|没有|com|www|https?|cn|net|org)$/i;
    const discourse = /^(?:[我你他她它您咱](?:们|在|有|没|要|会|来|去|是|也|说|想|用|觉得)|(?:过后|过了|以前|以后|之前|之后|然后|后来|当时|当初|现在|首先|其次|接着|已经|还是|就是|只是|这些|那些|这样|那样|这里|那里|这种|那种|而且|另外|东西|时候|过程|大家|但是|因为|所以|一个人|感觉|来说|先用|先学|课程|练习))$/;
    const source = Array.isArray(answer.tags) ? answer.tags : [];
    const evidence = faceKey([answer.text,answer.summary].filter(Boolean).join(' '));
    return [...new Set(source.filter(t=>typeof t==='string').map(t=>t.trim()))].filter(t =>
      /^[\p{L}][\p{L}\p{N} .+#/-]{1,7}$/u.test(t) && !ignored.test(t) && !discourse.test(t) &&
      !faceKey(claim).includes(faceKey(t))).sort((a,b)=>
      Number(evidence.includes(faceKey(b)))-Number(evidence.includes(faceKey(a))));
  }

  function bubbleFaces(answers) {
    const faces = answers.map(answer => {
      const claim = globalThis.ZXModel.caption(answer);
      const tags = bubbleKeywords(answer,claim);
      const writer = String(answer.author || '').trim();
      const byline = /^(?:匿名|未知|作者未|未提供|知乎用户|佚名)/.test(writer) ? '' : claimPrefix(writer,8);
      const base = claimPrefix(claim,8);
      return {claim, base:[...base].length>=2 ? base : tags[0] || byline || '这条回答', tags, writer:byline};
    });
    const reserved = new Set(faces.map(f=>faceKey(f.base)));
    const used = new Set(), occurrences = new Map();
    for (const face of faces) {
      const key = faceKey(face.base), n = (occurrences.get(key) || 0) + 1;
      occurrences.set(key,n);
      let title = face.base;
      if (used.has(key)) {
        const alternatives = [];
        const writerShort = /^[\p{Script=Han}]{4,}$/u.test(face.writer) ? faceText(face.writer,2) : '';
        for (const hint of [...face.tags,face.writer,writerShort].filter(Boolean)) {
          if (faceKey(face.base).includes(faceKey(hint))) continue;
          const head = shortClaim(face.base,7-[...hint].length);
          if (head) alternatives.push(head+'·'+hint);
          else if ([...face.base,...hint].length<=8 && /\p{Script=Han}$/u.test(face.base) && /^\p{Script=Han}/u.test(hint)) {
            alternatives.push(face.base+hint);
          }
        }
        const available = s=>!used.has(faceKey(s)) && !reserved.has(faceKey(s));
        title = alternatives.find(available);
        // Entirely anonymous repetitions can still be selected individually.
        // Reserve every original visible name before giving a duplicate a suffix.
        let serial = n;
        while (!title) {
          const number = serial++;
          const suffix = '·'+number;
          const head = shortClaim(face.base,8-suffix.length);
          let choice = '回答'+suffix;
          if (head) choice = head+suffix;
          else if ([...face.base].length<8 && number<=50) {
            // One circled ordinal leaves even a seven-letter tool name intact.
            const first = number<=20 ? 0x2460-1 : number<=35 ? 0x3251-21 : 0x32b1-36;
            choice = face.base+String.fromCodePoint(first+number);
          }
          if (available(choice)) title = choice;
        }
      }
      used.add(faceKey(title));
      face.title = title;
      face.subtitle = face.tags.find(t=>[...t].length<=6 && !faceKey(title).includes(faceKey(t))) || '';
    }
    return faces;
  }

  // Bring the free-form field into the viewport without shrinking any bubble.
  // If it is too crowded, keep the original collision-free, scrollable field.
  function fitField(records, width, height, originalHeight) {
    const points = records.map(({point}) => ({...point, y:point.y * height / originalHeight}));
    for (let pass = 0; pass < 75; pass++) {
      let largestOverlap = 0;
      for (const point of points) {
        const inset = point.r + 7;
        point.x = Math.max(inset, Math.min(width - inset, point.x));
        point.y = Math.max(inset, Math.min(height - inset, point.y));
      }
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        for (let j = i + 1; j < points.length; j++) {
          const b = points[j], dx = b.x - a.x, dy = b.y - a.y;
          const gap = a.r + b.r + 7, squared = dx*dx + dy*dy;
          if (squared >= gap*gap) continue;
          const distance = Math.sqrt(squared), overlap = gap - distance;
          largestOverlap = Math.max(largestOverlap, overlap);
          const shiftX = distance ? dx * overlap / (2*distance) : overlap / 2;
          const shiftY = distance ? dy * overlap / (2*distance) : 0;
          a.x -= shiftX; a.y -= shiftY;
          b.x += shiftX; b.y += shiftY;
        }
      }
      if (largestOverlap < .4) {
        records.forEach((record,i) => { record.point = points[i]; });
        return height;
      }
    }
    return originalHeight;
  }

  // Collisions are checked in nearby cells so a larger question can grow vertically.
  function placeBubbles(records, width, reuse, preferredHeight) {
    const bins = new Map();
    const grid = 96;
    const margin = Math.min(26, Math.floor(width * .035));
    const area = records.reduce((total, item) => total + Math.PI * (item.size / 2 + 4.5) ** 2, 0);
    const height = Math.max(preferredHeight, area / (Math.max(100, width - 2 * margin) * .50) + 30);
    let bottom = 0;
    function key(x, y) { return Math.floor(x / grid) + ':' + Math.floor(y / grid); }
    function store(point) {
      const id = key(point.x, point.y);
      if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push(point);
      bottom = Math.max(bottom, point.y + point.r + margin);
    }
    function fits(point) {
      const col = Math.floor(point.x / grid), row = Math.floor(point.y / grid);
      for (let cx = col - 2; cx <= col + 2; cx++) for (let cy = row - 2; cy <= row + 2; cy++) {
        for (const other of bins.get(cx + ':' + cy) || []) {
          const gap = point.r + other.r + 9;
          if ((point.x - other.x) ** 2 + (point.y - other.y) ** 2 < gap ** 2) return false;
        }
      }
      return true;
    }
    for (const item of records) {
      if (!reuse) item.point = null;
      if (item.point) store(item.point);
    }
    for (const item of [...records].sort((a, b) => b.size - a.size)) {
      if (item.point) continue;
      const rng = randomSource(hash(item.id));
      const r = item.size / 2;
      const low = r + margin;
      let point;
      let ceiling = height;
      for (let i = 0; i < 400; i++) {
        if (i > 0 && i % 120 === 0) ceiling += Math.min(115, Math.max(42, height * .07));
        point = {x: low + rng() * Math.max(0, width - 2 * low), y: low + rng() * Math.max(0, ceiling - 2 * low), r};
        if (fits(point)) break;
        point = null;
      }
      if (!point) point = {x: low + rng() * Math.max(0, width - 2 * low), y: bottom + r + 10, r};
      item.point = point;
      store(point);
    }
    return Math.ceil(Math.max(preferredHeight, bottom));
  }

  function createBubbleField(actions) {
    const field = el('div', 'zx-tide');
    field.setAttribute('role', 'group');
    field.setAttribute('aria-label', '回答气泡，点击气泡进入相应知识树');
    const water = el('div', 'zx-water');
    water.setAttribute('aria-hidden', 'true');
    field.append(water);
    let records = new Map();
    let order = [];
    let appeared = new Set();
    let lastWidth = 0, lastHeight = 0, viewport = null;
    let layoutDirty = true;
    let rebuild = true;
    let paused = false;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function draw() {
      const width = Math.floor(field.clientWidth);
      if (width < 30 || !field.isConnected) return;
      const desktop = width >= 620;
      const inline = !!field.closest('.is-inline');
      const outerHeight = field.parentElement.clientHeight;
      const maxInline = parseFloat(getComputedStyle(field.parentElement).maxHeight);
      const available = inline && Number.isFinite(maxInline) ? maxInline : outerHeight;
      const preferredHeight = desktop ? Math.max(225, Math.min(490, Math.floor(available || 420))) : 325;
      if (!layoutDirty && width === lastWidth && preferredHeight === lastHeight) return;
      for (const item of order) {
        const size = item.naturalSize;
        if (item.size !== size) rebuild = true;
        item.size = size;
        item.node.style.setProperty('--size', size + 'px');
      }
      let height = placeBubbles(order, width, !rebuild && width === lastWidth && preferredHeight === lastHeight, preferredHeight);
      if (desktop && height > preferredHeight && order.length >= 12) height = fitField(order, width, preferredHeight, height);
      lastWidth = width; lastHeight = preferredHeight; layoutDirty = rebuild = false;
      field.style.minHeight = desktop ? '0' : '310px';
      field.style.height = height + 'px';
      for (let i = 0; i < order.length; i++) {
        const record = order[i], {node, point, size} = record;
        node.style.left = (point.x - size / 2) + 'px';
        node.style.top = (point.y - size / 2) + 'px';
        if (appeared.has(record.id)) continue;
        appeared.add(record.id);
        if (motion.matches || paused || typeof node.animate !== 'function') continue;
        const rng = randomSource(hash(record.id + '-tide'));
        const rise = Math.min(height - point.y + size, 380 + rng() * 130);
        const sway = (rng() - .5) * 64;
        const delay = i < 2 ? 0 : Math.min(2200, i * 35) * rng();
        const frames = [
          { transform: 'translate(' + sway + 'px,' + rise + 'px) scale(.74)', opacity: 0 },
          { offset:.18, opacity: .92 },
          { offset:.57, transform:'translate(' + (-sway * .38) + 'px,' + (rise * .24) + 'px) scale(.96)', opacity:1 },
          { offset:.86, transform:'translate(' + (sway * .09) + 'px,-4px) scale(1.012)' },
          { transform:'none', opacity:1 }
        ];
        record.animation = node.animate(frames, { duration:1650 + rng() * 1150, delay, easing:'cubic-bezier(.19,.5,.38,1)', fill:'backwards' });
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(field);
    function attach() {
      if (viewport !== field.parentElement) {
        if (viewport) observer.unobserve(viewport);
        viewport = field.parentElement;
        if (viewport) observer.observe(viewport);
      }
      draw();
    }
    function paintRecord(record, answer, face, colorForGroup) {
      const metric = bubbleMetric(answer);
      const size = metric ? Math.round(60 + 34 * Math.min(1, Math.log(Math.max(1,metric.value))/Math.log(10000))) : 59;
      const evidence = faceText(answer.text || answer.summary,140);
      const name = [face.claim, author(answer), answer.group,
        Number.isFinite(answer.views) ? answer.views+' 浏览' : '浏览量未知',
        Number.isFinite(answer.votes) ? answer.votes+' 赞同' : '赞同数未知',
        evidence && (answer.text ? '原文摘录 ' : '摘要 ')+evidence].filter(Boolean).join(' · ');
      if (record.naturalSize !== size) layoutDirty = true;
      record.naturalSize = size;
      const b = record.node;
      b.title = name;
      b.setAttribute('aria-label', (face.title===face.claim ? '' : face.title+' · ')+name+' · 查看知识树');
      b.classList.toggle('is-unmeasured', !metric);
      tint(b, colorForGroup(answer.group));
      const signature = [face.title,face.subtitle,metric?.value,metric?.unit].join('|');
      if (signature !== record.signature) {
        record.signature = signature;
        const sphere = el('span', 'zx-orb');
        sphere.setAttribute('aria-hidden','true');
        sphere.append(el('span','zx-orb-label',face.title));
        if (metric) {
          const value = el('span','zx-orb-value',compact(metric.value));
          value.append(el('small', 'zx-orb-unit', metric.unit));
          sphere.append(value);
        } else if (face.subtitle) sphere.append(el('span','zx-orb-value zx-orb-keyword',face.subtitle));
        b.replaceChildren(sphere);
      }
    }
    function update(answers, colorForGroup = group=>colors[hash(group || '其他观点') % colors.length]) {
      const next = new Map();
      const faces = bubbleFaces(answers);
      for (const [i,a] of answers.entries()) {
        let r = records.get(a.id);
        if (!r) {
          const node = button('查看知识树', () => actions.tree(a.id), 'zx-bubble icon-only', '', 'bubble-' + a.id);
          r = {id:a.id, node};
          const hold = () => { if (r.animation?.playState === 'running') r.animation.pause(); };
          node.addEventListener('pointerenter', hold);
          node.addEventListener('pointerdown', event => {
            r.pointerDown = true;
            hold();
            node.setPointerCapture(event.pointerId);
          });
          node.addEventListener('lostpointercapture', () => { r.pointerDown = false; });
          node.addEventListener('pointerleave', () => {
            if (!r.pointerDown && !paused && r.animation?.playState === 'paused') r.animation.play();
          });
          node.addEventListener('focus', () => {
            if (!r.pointerDown && node.matches(':focus-visible')) r.animation?.finish();
          });
          field.append(node); layoutDirty = true;
        }
        paintRecord(r, a, faces[i], colorForGroup);
        next.set(a.id, r);
      }
      for (const [id, r] of records) if (!next.has(id)) {
        r.animation?.cancel(); r.node.remove(); rebuild = true; layoutDirty = true;
      }
      records = next;
      order = [...next.values()];
    }
    function setPaused(value) {
      paused = value;
      for (const r of records.values()) {
        if (!r.animation) continue;
        if (value && r.animation.playState === 'running') r.animation.pause();
        if (!value && r.animation.playState === 'paused') r.animation.play();
      }
    }
    function replay() {
      if (motion.matches) return;
      setPaused(false);
      for (const record of order) {
        record.animation?.cancel();
        appeared.delete(record.id);
      }
      layoutDirty = true;
      draw();
    }
    function reset() {
      update([]); appeared = new Set(); rebuild = true; layoutDirty = true;
    }
    return {field, update, attach, setPaused, replay, reset, destroy() {
      observer.disconnect();
      reset();
    }};
  }

  function answerDirectory(answers, selected, select, state, collapsed, repaint) {
    const canvas = el('div', 'zx-tree zx-sky');
    const root = el('div', 'zx-root');
    const universe = state.tab === 'universe';
    root.append(icon(state.tab), el('strong', '', universe ? '已收藏的问题' : state.question.title || '当前问题'));
    canvas.append(root);
    const branches = el('div', 'zx-branches');
    let i = 0;
    for (const [group, items] of byGroup(answers, universe)) {
      const color = colors[i++ % colors.length];
      const branch = tint(el('section', 'zx-branch'), color);
      const expanded = !collapsed.has(group);
      const toggle = button(group, () => {
        if (collapsed.has(group)) collapsed.delete(group);
        else collapsed.add(group);
        repaint();
      }, 'zx-branch-toggle icon-only', '', 'branch-' + group);
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.append(groupHead(group, items.length + ' 条', color), el('span', 'zx-caret', expanded ? '⌄' : '›'));
      branch.append(toggle);
      if (expanded) {
        const leaves = el('div', 'zx-leaves');
        for (const answer of items) {
          const leaf = button(author(answer) + ' · ' + excerpt(answer), () => select(answer.id), 'zx-leaf icon-only', '', 'leaf-' + answer.id);
          if (selected?.id === answer.id) leaf.classList.add('is-selected');
          leaf.append(el('span', 'zx-leaf-text', excerpt(answer)), el('small', '', author(answer)));
          leaves.append(leaf);
        }
        branch.append(leaves);
      }
      branches.append(branch);
    }
    canvas.append(branches);
    return canvas;
  }

  function cardClose(dismiss) {
    return button('收起详情', dismiss, 'zx-card-close icon-only', 'close', 'dismiss-detail');
  }
  function answerCard(answer, state, actions, links, chooseEdge, dismiss, groupColor) {
    const card = el('aside', 'zx-detail zx-answer-card');
    const owned = state.saved.some(a => a.id === answer.id && a.demo !== true);
    const universe = state.tab === 'universe';
    card.setAttribute('aria-label', '回答详情');
    const credit = el('div', 'zx-credit');
    credit.append(el('span', 'zx-author', author(answer)));
    if (Number.isFinite(answer.votes)) credit.append(el('span', 'zx-votes', compact(answer.votes) + ' 赞同'));
    credit.append(cardClose(dismiss));
    const reading = el('div', 'zx-detail-body');
    card.append(credit, reading);
    if (universe && answer.questionTitle) reading.append(el('div', 'zx-question-caption', answer.questionTitle));
    const group=answer.group || '其他观点';
    const metadata=el('div', 'zx-tags zx-answer-meta');
    const pill=tint(el('span','zx-answer-group'),groupColor || colors[hash(group)%colors.length]);
    const dot=el('i','zx-dot');dot.setAttribute('aria-hidden','true');
    pill.append(dot,el('span','',group));metadata.append(pill);
    const tags=Array.isArray(answer.tags) ? answer.tags.filter(t=>typeof t==='string').map(t=>t.trim()).filter(t=>t && t!==group) : [];
    for(const tag of [...new Set(tags)].slice(0,3))metadata.append(el('span','zx-answer-tag',tag));
    reading.append(metadata);
    const summary = (answer.summary || '').trim();
    const text = (answer.text || '').trim();
    const opening = summary.replace(/[\s…。.]+$/u, '');
    if (summary && text && opening && !text.startsWith(opening)) reading.append(el('h3', 'zx-summary', summary));
    const bodyText=text || summary;
    const body=el('p','zx-reading',bodyText || '查看原回答');
    if(bodyText && (answer.lengthIsLowerBound===true || /(?:[…⋯]+|\.{3,})$/.test(bodyText)))
      body.append(el('span','zx-excerpt-note','（以上为官方摘要预览）'));
    reading.append(body);
    const actionsBox = el('div', 'zx-card-actions');
    if (state.tab === 'bubbles') actionsBox.append(button('在知识树中查看', () => actions.tree(answer.id), 'zx-action zx-primary', 'tree', 'view-tree'));
    if (answer.url) actionsBox.append(button('读原回答', () => actions.open(answer.url), 'zx-action zx-secondary zx-original', 'external', 'open'));
    if (!owned && !universe) actionsBox.append(button('加入我的宇宙', () => actions.save(answer.id), 'zx-action ' + (state.tab === 'tree' ? 'zx-primary' : 'zx-secondary'), 'plus', 'save'));
    else if (!universe) actionsBox.append(button('已加入 · 查看我的宇宙', () => actions.tab('universe', answer.id), 'zx-action zx-secondary', 'check', 'saved'));
    if (universe) {
      const related = links.filter(l => l.a === answer.id || l.b === answer.id);
      if (related.length) {
        const list = el('details', 'zx-link-list');
        list.append(el('summary', '', '关联回答（' + related.length + '）'));
        for (const link of related) {
          list.append(button('查看关联 · ' + link.label, () => chooseEdge(link), 'zx-text-action', 'link', 'rel-' + link.a + '-' + link.b));
        }
        reading.append(list);
      }
      actionsBox.append(button('移出我的宇宙', () => actions.remove(answer.id), 'zx-text-action zx-muted', '', 'remove'));
    }
    card.append(actionsBox);
    return card;
  }

  function relationCard(edge, saved, chooseStar, dismiss) {
    const card = el('aside', 'zx-detail zx-relation-card');
    card.setAttribute('aria-label', '跨问题关联');
    const meta = el('div', 'zx-card-label');
    meta.append(icon('link'), el('span', '', '跨问题关联'), cardClose(dismiss));
    card.append(meta, el('h3', 'zx-summary', edge.label));
    for (const id of [edge.a, edge.b]) {
      const answer = saved.find(a => a.id === id);
      if (!answer) continue;
      const row = button('查看回答', () => chooseStar(id), 'zx-related icon-only', '', 'rel-star-' + id);
      row.append(el('small', '', answer.questionTitle), el('strong', '', excerpt(answer)), el('span', '', author(answer) + '  ↗'));
      card.append(row);
    }
    return card;
  }

  function mount(root, actions) {
    const layer = el('div', 'zx-layer');
    if (document.body?.classList.contains('zx-reader')) layer.classList.add('is-reader');
    root.append(layer);
    const tide = createBubbleField(actions);
    const filters = {minChars:100, requireViews:false};
    const batchSize = 50;
    let activeGroup = null;
    const groupColors = new Map();
    let batch = 0, paused = false, resetScroll = false;
    let current = null;
    let edge = null;
    let collapsed = new Set();
    let lastQuestion = null;
    let directory = false;
    const spaceViews = new Map();
    let linkedSaved, savedLinks = [];
    function demoButton(label, action, cls, key, busy) {
      const control=button(label,()=>{
        if(busy)return;
        directory=false;
        action();
      },cls,'',key);
      control.setAttribute('aria-disabled',String(!!busy));
      return control;
    }
    function repaint() { if (current) render(current); }
    function chooseStar(id) {
      edge = null;
      actions.select(id);
    }
    function chooseEdge(value) { edge = value; repaint(); }
    function dismissDetail() {
      edge = null;
      const lastLeaf = current?.selectedId;
      actions.select(null);
      const focusTarget = directory
        ? [...layer.querySelectorAll('[data-key^="leaf-"]')].find(n => n.dataset.key === 'leaf-' + lastLeaf)
        : layer.querySelector('canvas');
      (focusTarget || layer.querySelector('.zx-scene-mode'))?.focus({preventScroll:true});
    }
    function setDirectory(value) {
      directory = value;
      resetScroll = true;
      repaint();
    }
    function sceneModes() {
      const group = el('div', 'zx-scene-modes');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', '图谱显示方式');
      const label = directory ? '三维视图' : '回答目录';
      group.append(button(label, () => setDirectory(!directory), 'zx-scene-mode', directory ? 'universe' : 'list',
        directory ? 'scene-model' : 'scene-directory'));
      return group;
    }
    function placeScene(container, state, items, selected, links) {
      const kind = state.tab;
      const isTree = kind === 'tree';
      const key = isTree ? 'tree:' + state.question.id : 'universe';
      if (!spaceViews.has(kind)) spaceViews.set(kind, {view: ZXSpaceView.create()});
      const session = spaceViews.get(kind);
      if (session.data !== items || session.key !== key || (isTree && session.title !== state.question.title)) {
        session.data = items;
        session.key = key;
        session.title = state.question.title;
        session.scene = isTree ? ZXSpaceLayout.tree(state.question, items) : ZXSpaceLayout.universe(items, links);
      }
      container.append(session.view.element);
      return () => session.view.update(session.scene, {
        sceneKey: key, selectedId: selected?.id ?? null,
        activeLinkId: edge ? 'edge-' + edge.a + '-' + edge.b : null,
        onPick(id, type) {
          if (type === 'leaf' || type === 'star') { chooseStar(id); return; }
          const groupName = session.scene.nodes.find(n => n.id === id)?.group;
          if (type === 'branch' && groupName) {
            collapsed = new Set([...byGroup(items).keys()].filter(group => group !== groupName));
          } else collapsed = new Set();
          setDirectory(true);
        },
        onLink(id) {
          const link = links.find(l => 'edge-' + l.a + '-' + l.b === id);
          if (link) chooseEdge(link);
        }
      });
    }
    function editFilters(key, value) {
      filters[key] = value;
      batch = 0; resetScroll = true;
      repaint();
    }
    function changeBatch(value) {
      batch = value; resetScroll = true;
      repaint();
    }
    function groupFilters(counts, total) {
      const bar = el('div', 'zx-group-filters');
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', '按观点流派筛选回答');
      function addChip(group, count) {
        const name = group ?? '全部';
        const chip = button(name + '，' + count + ' 条回答', () => {
          activeGroup = group;
          changeBatch(0);
        }, 'zx-group-chip icon-only', '', group === null ? 'group-all' : 'group-name-' + group);
        chip.setAttribute('aria-pressed', String(activeGroup === group));
        if (group !== null) {
          tint(chip, groupColors.get(group));
          const dot = el('i', 'zx-dot');
          dot.setAttribute('aria-hidden','true');
          chip.append(dot);
          chip.disabled = count === 0;
        }
        chip.append(el('span', '', name), el('small', '', count));
        bar.append(chip);
      }
      addChip(null, total);
      for (const [name,count] of [...counts].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))) addChip(name, count);
      return bar;
    }
    function controls(canPlay, hasViewData) {
      const bar = el('div', 'zx-tide-controls');
      const length = el('label', 'zx-length');
      length.append(el('span', '', '可读长度'));
      const input = el('select');
      input.dataset.key = 'min-chars';
      for (const value of [0, 100, 200, 500]) {
        const option = el('option', '', value ? value + ' 字及以上' : '不限');
        option.value = value;
        input.append(option);
      }
      input.value = filters.minChars;
      input.addEventListener('change', () => editFilters('minChars', Number(input.value)));
      length.append(input);
      bar.append(length);
      if (hasViewData) {
        const hasViews = el('label', 'zx-strict');
        const check = el('input');
        check.type = 'checkbox'; check.checked = filters.requireViews; check.dataset.key = 'require-views';
        check.addEventListener('change', () => editFilters('requireViews', check.checked));
        hasViews.append(check, el('span', '', '仅看有浏览量'));
        bar.append(hasViews);
      }
      const motion = button(paused ? '继续上浮' : '暂停上浮', () => {
        paused = !paused;
        tide.setPaused(paused);
        repaint();
      }, 'zx-motion-toggle', '', 'motion');
      motion.setAttribute('aria-pressed', String(paused));
      const replay = button('重播上浮', () => {
        paused = false;
        tide.replay();
        repaint();
      }, 'zx-motion-toggle', 'reload', 'replay');
      motion.disabled = replay.disabled = !canPlay;
      const playback = el('div', 'zx-playback');
      playback.append(replay, motion);
      bar.append(playback);
      return bar;
    }
    function render(state) {
      const enteredTree = state.tab === 'tree' && current?.tab !== 'tree';
      const firstPaint = !current;
      const oldViewport = layer.querySelector('.zx-graph-scroll');
      const oldScroll = oldViewport?.scrollTop || 0;
      const previousTab = current?.tab;
      if (previousTab !== state.tab) directory = false;
      const focusedKey = root.activeElement?.matches('.zx3-canvas') ? 'scene-canvas' : root.activeElement?.getAttribute('data-key');
      const chipScroll = lastQuestion === state.question?.id ? layer.querySelector('.zx-group-filters')?.scrollLeft || 0 : 0;
      const previousSelection = current?.selectedId;
      const detailScroll = layer.querySelector('.zx-detail-body')?.scrollTop || 0;
      if (lastQuestion !== state.question?.id) {
        lastQuestion = state.question?.id;
        activeGroup = null; groupColors.clear(); filters.requireViews = false;
        collapsed = new Set(); batch = 0; resetScroll = true;
        tide.reset();
      }
      current = state;
      const saved = state.saved || [];
      const answers = state.answers || [];
      const universe = state.tab === 'universe';
      const bubbles = state.tab === 'bubbles';
      const inline = bubbles && !!state.inline;
      const hasViewData = bubbles && answers.some(a => a.views > 0);
      if (bubbles && !hasViewData) filters.requireViews = false;
      const candidates = bubbles ? globalThis.ZXModel.bubbleCandidates(answers, filters) : [];
      const groupCounts = new Map();
      for (const a of answers) groupCounts.set(a.group || '其他观点', 0);
      for (const name of groupColors.keys()) if (!groupCounts.has(name)) groupColors.delete(name);
      const used = new Set(groupColors.values());
      for (const name of groupCounts.keys()) {
        if (groupColors.has(name)) continue;
        const color = colors.find(c => !used.has(c)) || colors[hash(name) % colors.length];
        groupColors.set(name, color);
        used.add(color);
      }
      if (bubbles) {
        for (const a of candidates) {
          const name = a.group || '其他观点';
          groupCounts.set(name, groupCounts.get(name) + 1);
        }
        if (activeGroup !== null && !groupCounts.get(activeGroup)) {
          activeGroup = null; batch = 0; resetScroll = true;
        }
      }
      const eligible = activeGroup === null ? candidates : candidates.filter(a => (a.group || '其他观点') === activeGroup);
      if (bubbles) batch = Math.min(batch, Math.max(0, Math.ceil(eligible.length / batchSize) - 1));
      const start = batch * batchSize;
      const shown = eligible.slice(start, start + batchSize);
      const items = universe ? saved : answers;
      const selected = items.find(a => a.id === state.selectedId);
      if (universe && linkedSaved !== saved) {
        linkedSaved = saved;
        savedLinks = globalThis.ZXModel.connections(saved);
      }
      const links = universe ? savedLinks : [];
      if (!universe || !links.some(l => l.a === edge?.a && l.b === edge?.b)) edge = null;
      if (enteredTree && selected) {
        collapsed = new Set([...byGroup(answers).keys()].filter(group => group !== (selected.group || '其他观点')));
      }

      const dialog = el('section', 'zx-dialog');
      dialog.dataset.view = state.tab;
      layer.classList.toggle('is-inline', inline);
      dialog.classList.toggle('zx-explore', !bubbles);
      dialog.setAttribute('role', inline ? 'region' : 'dialog');
      if (!inline) dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-label', '知屿 · 知乎回答探索');
      const bar = el('header', 'zx-bar');
      const brand = el('div', 'zx-brand');
      const logo = el('span', 'zx-logo');
      logo.append(icon('star'));
      brand.append(logo, el('b', '', '知屿'));
      if (actions.changeQuestion && state.question?.id)
        brand.append(button('← 换一道题', actions.changeQuestion, 'zx-toolbar-action zx-change-question', '', 'change-question'));
      const nav = el('nav', 'zx-nav');
      nav.setAttribute('aria-label', '探索视图');
      for (const [name, label] of Object.entries(names)) {
        const item = button(label, () => actions.tab(name), 'zx-tab', name, 'tab-' + name);
        item.setAttribute('aria-current', state.tab === name ? 'page' : 'false');
        nav.append(item);
      }
      bar.append(brand, nav);
      if (universe && actions.clearDemo && (state.hasDemo || saved.some(a=>a.demo===true))) {
        bar.append(demoButton('清空演示数据',actions.clearDemo,'zx-toolbar-action zx-clear-demo','clear-demo',state.demoBusy));
      }
      bar.append(button('关闭面板', actions.close, 'zx-icon-btn icon-only', 'close', 'close'));
      const heading = el('div', 'zx-heading');
      const titleBox = el('div', 'zx-title-box');
      if (!inline) {
        const title = el('h2', '', universe ? '我的知识宇宙' : state.question?.title || '当前知乎问题');
        title.title = title.textContent;
        titleBox.append(title);
      }
      const total = state.question?.total;
      const sampled = Number.isFinite(total) ? '问题共 ' + total + ' 条　·　' : '';
      const line = universe ? saved.length + ' 条收藏 · ' + links.length + ' 条跨题关联'
        : bubbles ? sampled + '已读取 ' + answers.length + ' 条　·　符合条件 ' + eligible.length + ' 条' + (state.busy ? '　·　读取中…' : '')
        : (state.busy ? '正在读取回答…' : answers.length + ' 条回答 · ' + byGroup(answers).size + ' 个分组');
      const stats = el('p', 'zx-stats', line);
      stats.title = universe ? '收藏保存在当前浏览器' : state.source || '';
      titleBox.append(stats);
      heading.append(titleBox);
      if (!bubbles && items.length) heading.append(sceneModes());
      if (!universe) {
        const refresh = button('刷新回答', actions.refresh, bubbles ? 'zx-refresh' : 'zx-refresh icon-only', 'reload', 'refresh');
        refresh.disabled = !!state.busy;
        heading.append(refresh);
      }
      const body = el('div', 'zx-body');
      let showScene;
      const graph = el('section', 'zx-graph');
      if (bubbles) {
        graph.append(controls(!!shown.length, hasViewData));
        if (answers.length) graph.append(groupFilters(groupCounts, candidates.length));
      }
      const scroll = el('div', 'zx-graph-scroll');
      graph.append(scroll);
      if (bubbles) {
        tide.update(shown, group => groupColors.get(group || '其他观点'));
        if (shown.length) scroll.append(tide.field);
        else if (state.busy) scroll.append(empty('正在读取回答', '气泡会随回答加载出现。', 'bubbles'));
        else if (answers.length) scroll.append(empty('当前条件下没有气泡', filters.requireViews
          ? '可以降低可读长度，或取消「仅看有浏览量」。' : '可以降低可读长度，或刷新已加载的回答。', 'bubbles'));
        else scroll.append(empty('还没有可读取的回答', '在知乎页面向下滚动以加载回答，然后点击「刷新回答」。', 'bubbles'));
        const range = el('div', 'zx-batch');
        const guide = el('small', 'zx-size-note', '每颗气泡代表一条回答 · 点击进入知识树对照同流派观点');
        guide.title = '大小优先按浏览量，其次按赞同数。缺少正向热度数据时使用基础尺寸。';
        range.append(guide);
        if (shown.length) {
          const nav = el('div', 'zx-paging');
          if (eligible.length > batchSize) {
            const prev = button('上一批', () => changeBatch(batch - 1), 'zx-page-btn', '', 'batch-prev');
            prev.disabled = batch === 0;
            nav.append(prev);
          }
          nav.append(el('span', '', '第 ' + (start + 1) + '–' + (start + shown.length) + ' 条'));
          if (eligible.length > batchSize) {
            const next = button('下一批', () => changeBatch(batch + 1), 'zx-page-btn', '', 'batch-next');
            next.disabled = start + shown.length >= eligible.length;
            nav.append(next);
          }
          range.append(nav);
        }
        graph.append(range);
      } else if (!items.length) {
        const message = universe ? ['这里还没有星星', '在知识树里选中一条回答，点击「加入我的宇宙」。', 'star']
          : state.busy ? ['正在读取回答', '读取完成后会在这里显示。', 'bubbles']
          : ['暂时没有可显示的回答', '在知乎页面展开或向下滚动加载回答后，点击「刷新回答」。', 'bubbles'];
        const blank=empty(...message);
        if(universe && actions.loadDemo) {
          blank.append(demoButton('✦ 载入 Python 跨题演示星图',actions.loadDemo,'zx-demo-load','load-demo',state.demoBusy));
        }
        scroll.append(blank);
      } else if (directory) {
        scroll.append(answerDirectory(items, selected, chooseStar, state, collapsed, repaint));
      } else {
        body.classList.add('is-spatial');
        showScene = placeScene(scroll, state, items, selected, links);
      }
      body.append(graph);
      if (!bubbles && items.length && (edge || selected)) {
        body.classList.add('has-detail');
        body.append(edge ? relationCard(edge, saved, chooseStar, dismissDetail) :
          answerCard(selected, state, actions, links, chooseEdge, dismissDetail, groupColors.get(selected.group || '其他观点')));
      }
      else body.classList.add('is-empty');
      if (bubbles) body.classList.add('is-tide');
      dialog.append(bar, heading, body);
      const footer = el('footer', 'zx-footer');
      const note = el('span', 'zx-footer-note', state.notice || (universe ? '保存在当前浏览器' : state.source || '当前问题'));
      note.setAttribute('role', 'status');
      footer.append(note);
      if (bubbles || state.notice) dialog.append(footer);
      layer.replaceChildren(dialog);
      const chipBar = layer.querySelector('.zx-group-filters');
      if (chipBar) chipBar.scrollLeft = chipScroll;
      if (bubbles && shown.length) tide.attach();
      showScene?.();

      if (previousTab === state.tab) {
        scroll.scrollTop = resetScroll ? 0 : oldScroll;
        const detail = layer.querySelector('.zx-detail-body');
        if (detail && previousSelection === state.selectedId) detail.scrollTop = detailScroll;
      }
      const nextFocus = [...layer.querySelectorAll('[data-key]')].find(n => n.getAttribute('data-key') === focusedKey);
      resetScroll = false;
      if (nextFocus && !nextFocus.disabled) nextFocus.focus({ preventScroll: true });
      else if (focusedKey==='load-demo' || focusedKey==='clear-demo' || focusedKey==='scene-canvas')
        (layer.querySelector('[data-key="load-demo"]') || scroll.querySelector('canvas') || layer.querySelector('.zx-scene-mode'))?.focus({preventScroll:true});
      else if (focusedKey?.startsWith('group-')) chipBar?.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      else if (focusedKey === 'require-views') layer.querySelector('[data-key="min-chars"]')?.focus({preventScroll:true});
      else if (focusedKey?.startsWith('scene-')) layer.querySelector('.zx-scene-mode')?.focus({preventScroll:true});
      else if (focusedKey?.startsWith('batch-')) layer.querySelector('.zx-page-btn:not(:disabled)')?.focus({preventScroll:true});
      else if (firstPaint && !inline) nav.querySelector('[aria-current="page"]').focus({ preventScroll: true });
      if (enteredTree && !directory) scroll.querySelector('canvas')?.focus({preventScroll:true});
    }
    layer.addEventListener('click', event => { if (event.target === layer) actions.close(); });
    layer.addEventListener('keydown', event => {
      if (layer.classList.contains('is-inline')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (layer.querySelector('[data-key="dismiss-detail"]')) dismissDetail();
        else actions.close();
      } else if (event.key === 'Tab') {
        const focusable = [...layer.querySelectorAll('button:not(:disabled), select, input, summary, [tabindex="0"]')]
          .filter(n => n.getClientRects().length);
        const target = event.shiftKey ? focusable.at(-1) : focusable[0];
        if (event.target === (event.shiftKey ? focusable[0] : focusable.at(-1))) {
          event.preventDefault();
          target?.focus();
        }
      }
    });
    return {render, destroy() {
      for (const session of spaceViews.values()) session.view.destroy();
      tide.destroy();
    }};
  }
  globalThis.ZXView = { mount };
})();

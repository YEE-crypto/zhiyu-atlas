(() => {
  'use strict';

  // Both the extension worker and the static reader resolve these same local files.
  const selection = new Map([
    ['29138020', ['860167819', '4586531380', '3329707510', '2925762322', '2427886894', '419985740']],
    ['52123221', ['3387029109', '2025295050']],
    ['662621311', ['1957817986061698193', '104204012542', '1942632832661951248', '3575236948',
      '3623223742', '1958610053864067773', '2013970329857446339']]
  ]);
  const has = id => selection.has(String(id));
  async function question(id, resolveAsset) {
    if (!has(id)) return null;
    const response = await fetch(resolveAsset('samples/'+id+'.json'));
    if (!response.ok) return null;
    const result = await response.json();
    if (String(result.question?.id)!==String(id) || !Array.isArray(result.answers)) return null;
    const date = String(result.fetchedAt || '').slice(0,10);
    result.source = '知乎开放平台 · 回答摘要快照'+(date ? ' · '+date : '');
    return result;
  }
  async function demo(resolveAsset) {
    const parts = await Promise.all([...selection].map(async ([id,ids]) => {
      const sample = await question(id,resolveAsset);
      const indexed = new Map((sample?.answers || []).map(row=>[String(row.id),row]));
      return ids.map(answerId => {
        const row = indexed.get(answerId);
        if (!row || String(row.questionId)!==id) throw new Error('演示回答快照不完整。');
        return row;
      });
    }));
    return {answers:parts.flat()};
  }
  globalThis.ZXSamples = Object.freeze({has,question,demo});
  if (typeof document==='undefined') return;

  if (location.protocol==='chrome-extension:' && globalThis.chrome?.runtime?.id) {
    globalThis.ZXReaderPlatform = Object.freeze({isStatic:false, runtime:chrome.runtime, storage:chrome.storage});
    return;
  }

  const assetRoot = new URL('.',document.currentScript?.src || document.baseURI);
  const getURL = file => new URL(file,assetRoot).href;
  async function sendMessage(message) {
    try {
      if (message?.type==='zx-demo') return {ok:true, data:await demo(getURL)};
      if (message?.type==='question') {
        const data = await question(message.id,getURL);
        if (data) return {ok:true,data};
        return {ok:false,error:has(message.id) ? '未能读取本地回答快照。' : '网页版提供三个示例问题。'};
      }
      return {ok:false,error:'无法识别阅读请求。'};
    } catch {
      return {ok:false,error:'未能读取演示数据，请重新打开页面。'};
    }
  }

  // One item per answer lets two tabs save different answers concurrently.
  const prefix = 'zhiyu.reader.v1:'+assetRoot.pathname+':';
  const known = new Map(), listeners = new Set();
  function parsed(raw) {
    if (raw!==null) { try { return JSON.parse(raw); } catch { /* Ignore a damaged item. */ } }
  }
  function changed(key, oldRaw, newRaw) {
    if (newRaw===null) known.delete(key);
    else known.set(key,newRaw);
    return {oldValue:parsed(oldRaw),newValue:parsed(newRaw)};
  }
  function notify(changes) {
    if (Object.keys(changes).length) for (const listener of listeners) listener(changes,'local');
  }
  async function get(keys=null) {
    const all = keys==null, items = {};
    if (all) {
      keys=[];
      for (let i=0;i<localStorage.length;i++) {
        const name=localStorage.key(i);
        if (name?.startsWith(prefix)) keys.push(name.slice(prefix.length));
      }
      known.clear();
    } else if (!Array.isArray(keys)) keys=[keys];
    for (const key of keys) {
      const raw=localStorage.getItem(prefix+key), value=parsed(raw);
      if (value!==undefined) { items[key]=value; known.set(key,raw); }
    }
    return items;
  }
  async function write(entries) {
    const done=[];
    try {
      for (const [key,next] of entries) {
        const name=prefix+key, prior=localStorage.getItem(name);
        if (prior===next) continue;
        if (next===null) localStorage.removeItem(name);
        else localStorage.setItem(name,next);
        done.push({key,name,prior,next});
      }
    } catch (error) {
      // Roll back a partially saved demo if the origin runs out of space.
      for (const {name,prior,next} of done.reverse()) {
        if (localStorage.getItem(name)!==next) continue;
        if (prior===null) localStorage.removeItem(name);
        else localStorage.setItem(name,prior);
      }
      throw error;
    }
    notify(Object.fromEntries(done.map(({key,prior,next})=>[key,changed(key,prior,next)])));
  }
  window.addEventListener('storage',event=>{
    if (event.storageArea!==localStorage) return;
    if (event.key===null) {
      notify(Object.fromEntries([...known].map(([key,prior])=>[key,changed(key,prior,null)])));
    } else if (event.key.startsWith(prefix)) {
      const key=event.key.slice(prefix.length);
      notify({[key]:changed(key,event.oldValue,event.newValue)});
    }
  });
  globalThis.ZXReaderPlatform = Object.freeze({
    isStatic:true, runtime:{getURL,sendMessage},
    storage:{
      local:{get, set:values=>write(Object.entries(values).map(([key,value])=>[key,JSON.stringify(value)])),
        remove:keys=>write([].concat(keys).map(key=>[key,null]))},
      onChanged:{addListener:listener=>listeners.add(listener), removeListener:listener=>listeners.delete(listener)}
    }
  });
})();

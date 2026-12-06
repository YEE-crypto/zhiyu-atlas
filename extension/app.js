(() => {
  const starPrefix = "star:";
  const demoPrefix = starPrefix + "demo:";
  const safeAnswer = /^https:\/\/(?:www\.)?zhihu\.com\/(?:question\/[0-9]+\/)?answer\/[0-9]+(?:[/?#]|$)/;

  function mergeAnswers(question, visible, remote, excludedIds) {
    const items = new Map();
    for (const item of [...remote, ...visible]) {
      const id = String(item.id);
      if (excludedIds.has(id) || !/^\d+$/.test(id) || !item.text || !safeAnswer.test(item.url || "")) continue;
      const prev = items.get(id) || {};
      const textRow = prev.text && prev.text.length >= item.text.length ? prev : item;
      const author = item.author && !/^(?:佚名|未知|知乎用户|匿名|作者未提供|未提供作者)$/.test(item.author)
        ? item.author : (prev.author || item.author);
      items.set(id, {...prev, ...item, id, author: author || "",
        questionId: question.id, questionTitle: question.title,
        text: textRow.text, charCount: textRow.charCount,
        answerSource: textRow.answerSource, ...ZXModel.mergeLength(prev,item),
        views: item.views ?? prev.views ?? null,
        votes: item.votes ?? prev.votes ?? null,
        group: item.group || prev.group, caption: item.caption || prev.caption, summary: item.summary || prev.summary,
        tags: item.tags?.length ? item.tags : prev.tags
      });
    }
    return ZXModel.analyze([...items.values()]);
  }

  function create({read, onClose, onStars, parent, inlineSlot, preferSample = false, changeQuestion = false,
    platform = chrome}) {
    let request = 0;
    let viewer, host, returnFocus;
    let starsRead = 0, noticeTimer = 0, inlineOpened = false;
    let remote = [];
    let excludedIds = new Set();
    const observed = new Map();
    let state = {tab: "bubbles", question: {}, answers: [], saved: [], selectedId: null,
      busy: false, hasDemo: false, demoBusy: false, notice: "", source: ""};
    function place() {
      if (!host) return;
      const slot = inlineSlot?.();
      state.inline = state.tab === "bubbles" && !!slot?.isConnected;
      inlineOpened ||= state.inline;
      const dest = state.inline ? slot : (parent || document.documentElement);
      if (host.parentNode !== dest) dest.append(host);
      const mode = state.inline ? "inline" : "overlay";
      if (host.dataset.mode !== mode) {
        host.dataset.mode = mode;
        host.style.cssText = state.inline
          ? "all:initial!important;display:block!important;position:relative!important;min-width:0!important;width:100%!important;"
          : "all:initial!important;display:block!important;position:fixed!important;inset:0!important;z-index:2147483647!important;";
      }
    }
    const paint = () => { if (viewer) { place(); viewer.render({...state}); } };
    function clearNotice() {
      clearTimeout(noticeTimer);
      noticeTimer = 0;
      state.notice = "";
    }
    function tell(notice) {
      clearNotice();
      if (!viewer) return;
      state.notice = notice;
      noticeTimer = setTimeout(() => { clearNotice(); paint(); }, 2800);
      paint();
    }
    const setTab = (name, id = null) => {
      if (name !== state.tab || id !== null) state.selectedId = id;
      state.tab = name;
      const rows = name === "universe" ? state.saved : state.answers;
      if (!rows.some(item => item.id === state.selectedId)) state.selectedId = null;
      clearNotice(); paint();
    };
    const select = id => { state.selectedId = id; clearNotice(); paint(); };

    function close() {
      if (!viewer) return;
      clearNotice();
      viewer.destroy();
      host?.remove(); host = viewer = null;
      inlineOpened = false;
      returnFocus?.focus?.({preventScroll:true});
      returnFocus = null;
      onClose?.();
    }

    function display() {
      if (host?.isConnected) return;
      returnFocus = document.activeElement;
      while (returnFocus?.shadowRoot?.activeElement) returnFocus = returnFocus.shadowRoot.activeElement;
      host = document.createElement("div");
      host.id = "zhiyu-atlas";
      const root = host.attachShadow({mode:"open"});
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet"; sheet.href = platform.runtime.getURL("ui.css");
      root.append(sheet);
      place();
      viewer = ZXView.mount(root, {
        tab: setTab, select,
        tree: id => setTab("tree", id),
        save, remove, loadDemo, clearDemo,
        changeQuestion: changeQuestion ? close : undefined,
        close: () => {
          if (state.tab !== "bubbles" && inlineOpened && inlineSlot?.()?.isConnected) setTab("bubbles");
          else close();
        },
        refresh: () => state.tab === "universe" ? reloadStars() : refresh(true),
        open: url => { if (safeAnswer.test(url || "")) window.open(url, "_blank", "noopener,noreferrer"); }
      });
      paint();
    }

    async function reloadStars() {
      const token = ++starsRead;
      const values = await platform.storage.local.get(null);
      if (token !== starsRead) return;
      const stars = new Map();
      let hasDemo = false;
      for (const [key, row] of Object.entries(values)) {
        if (!key.startsWith(starPrefix) || !row?.id) continue;
        hasDemo ||= row.demo === true;
        if (!stars.has(row.id) || row.demo !== true) stars.set(row.id, row);
      }
      state.saved = [...stars.values()].sort((a,b) => b.savedAt - a.savedAt);
      state.hasDemo = hasDemo;
      if (state.tab === "universe" && !state.saved.some(x => x.id === state.selectedId)) state.selectedId = null;
      onStars?.(state.saved);
      paint();
    }

    async function save(id) {
      try {
        if (state.saved.some(x => x.id === id && x.demo !== true)) {
          setTab("universe", id); return;
        }
        const item = state.answers.find(x => x.id === id);
        if (!item) return;
        const record = {...item, text:item.text.slice(0, 1800), savedAt:Date.now()};
        await platform.storage.local.set({[starPrefix + id]:record});
        await reloadStars();
        tell("已加入我的宇宙");
      } catch { tell("这次未能保存，请检查浏览器存储后重试。"); }
    }

    async function remove(id) {
      try {
        await platform.storage.local.remove([starPrefix + id, demoPrefix + id]);
        await reloadStars(); tell("已从我的宇宙移除");
      } catch { tell("移除失败，请重试。"); }
    }

    async function loadDemo() {
      if (state.demoBusy || state.saved.length) return;
      state.demoBusy = true; paint();
      try {
        const message = await platform.runtime.sendMessage({type:"zx-demo"});
        const rows = message?.data?.answers;
        if (!message?.ok || !rows?.length) throw new Error("Missing demo answers");
        const storage = await platform.storage.local.get(null);
        if (Object.keys(storage).some(key => key.startsWith(starPrefix))) {
          await reloadStars();
          return;
        }
        const now = Date.now();
        // Separate keys keep demo cleanup away from personal saves of the same answer.
        const entries = rows.map((row,i) => [demoPrefix + row.id, {...row,
          id:String(row.id), text:row.text.slice(0,1800), savedAt:now-i, demo:true}]);
        await platform.storage.local.set(Object.fromEntries(entries));
        await reloadStars();
        tell("已载入 Python 跨题演示星图");
      } catch { tell("载入演示星图失败，请重试。"); }
      finally { state.demoBusy = false; paint(); }
    }

    async function clearDemo() {
      if (state.demoBusy) return;
      state.demoBusy = true; paint();
      try {
        const storage = await platform.storage.local.get(null);
        const keys = Object.keys(storage).filter(key => key.startsWith(starPrefix) && storage[key]?.demo === true);
        if (keys.length) await platform.storage.local.remove(keys);
        await reloadStars();
        tell("已清空演示数据");
      } catch { tell("清空演示数据失败，请重试。"); }
      finally { state.demoBusy = false; paint(); }
    }

    function reset(question) {
      request++;
      remote = []; excludedIds.clear(); observed.clear();
      clearNotice();
      state = {...state, question, tab:"bubbles", answers:[], source:"", busy:false, selectedId:null};
    }
    function absorb(page) {
      if (state.question.id !== page.question.id) reset(page.question);
      const title = !page.question.placeholder && page.question.title || state.question.title || page.question.title;
      const total = page.question.total ?? state.question.total ?? null;
      let changed = title !== state.question.title || total !== state.question.total;
      state.question = {...page.question, title, total};
      for (const item of page.answers || []) {
        const previous = observed.get(item.id);
        const next = previous ? {...previous, ...item,
          text: item.text.length >= previous.text.length ? item.text : previous.text,
          views:item.views ?? previous.views, wordCount:item.wordCount ?? previous.wordCount,
          votes:item.votes ?? previous.votes} : item;
        if (previous && ["text","views","votes","wordCount","author"].every(k => previous[k] === next[k])) continue;
        observed.set(item.id, next); changed = true;
      }
      return changed;
    }
    const rebuild = () => { state.answers = mergeAnswers(state.question, [...observed.values()], remote, excludedIds); };
    function snapshot() {
      const page = read();
      if (absorb(page)) rebuild();
      return page;
    }
    function updatePage() {
      if (!host) return;
      if (absorb(read())) { rebuild(); paint(); }
      else place();
    }
    async function refresh(fresh = false) {
      const page = snapshot();
      const id = page.question.id;
      if (!id) { state.busy = false; paint(); return; }
      const token = ++request;
      state.busy = true; clearNotice();
      state.source = observed.size ? "当前知乎页面 · 正在补充回答摘要" : "正在读取知乎回答";
      paint();
      try {
        const message = await platform.runtime.sendMessage({type:"question", id, fresh, preferSample});
        if (token !== request) return;
        if (!message?.ok) throw new Error(message?.error || "读取摘要失败。");
        const result = message.data;
        const live = read();
        if (live.question.id !== id) return;
        absorb(live);
        remote = result.answers;
        excludedIds = new Set(result.curation?.excludedIds || []);
        const realTitle = live.question.title && !live.question.placeholder ? live.question.title : result.question.title;
        state.question = {...state.question, title: realTitle || state.question.title,
          total: live.question.total ?? result.question.total ?? state.question.total ?? null};
        rebuild();
        const scanNote = result.scan?.partial
          ? (result.scan.stopReason === "limit" ? "接口本次读取前 " + result.scan.limit + " 个位置" : "接口本次返回部分回答")
          : "";
        state.source = [[observed.size ? "当前页面" : "", result.source || "知乎开放平台"].filter(Boolean).join(" + "),
          scanNote].filter(Boolean).join(" · ");
      } catch (err) {
        if (token !== request) return;
        state.source = observed.size ? "当前页面可读回答 · 本地归类" : "暂无可读回答";
        state.busy = false;
        tell(observed.size ? "已按页面可见回答绘图。" :
          (err.message + " 可滚动知乎页面加载回答后刷新，或启动本机数据服务。"));
      } finally {
        if (token === request) { state.busy = false; paint(); }
      }
    }

    function show(tab = "bubbles") {
      const page = snapshot();
      setTab(tab);
      display();
      if (tab !== "universe" && page.question.id) refresh();
    }
    async function fromCard(id) {
      snapshot();
      if (!state.answers.some(x => x.id === id)) return;
      if (state.saved.some(x => x.id === id && x.demo !== true)) { show("universe"); select(id); return; }
      await save(id);
    }
    platform.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && Object.keys(changes).some(k => k.startsWith(starPrefix))) {
        reloadStars().catch(() => tell("无法读取本机收藏。"));
      }
    });
    reloadStars().catch(() => tell("无法读取本机收藏。"));
    return {show, close, reset, fromCard, updatePage, isOpen:() => !!host};
  }
  globalThis.ZXApp = {create};
})();

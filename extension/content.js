(() => {
  const idFromUrl = () => /^\/question\/(\d+)(?:\/|$)/.exec(location.pathname)?.[1] || "";
  const questionUrl = id => "https://www.zhihu.com/question/" + id;
  let currentId = idFromUrl(), savedIds = new Set(), entry, slot, returnButton, timer;
  let hashOpened = false;
  const inCards = new Map();
  const pageData = () => {
    const id = idFromUrl();
    const current = ZXModel.readPage() || {};
    const title = current.question?.title || "";
    const reliable = !current.question?.placeholder && title && !/^(知乎问题 \d+$|安全验证|请先登录|验证中心|Just a moment|访问受限|403|Error|Attention Required)/i.test(title);
    return {question: {id, url:questionUrl(id), title:reliable ? title : "知乎问题 " + id, total:current.question?.total ?? null,
      placeholder:!reliable}, answers: current.answers || []};
  };
  const app = ZXApp.create({read:pageData, inlineSlot:() => slot?.isConnected ? slot : null,
    onClose:() => {
      if (entry) entry.hidden = false;
      if (returnButton?.isConnected) returnButton.focus({preventScroll:true});
      returnButton = null;
    }, onStars: stars => {
    savedIds = new Set(stars.filter(x => x.demo !== true).map(x => x.id));
    for (const [el, id] of inCards) if (el.isConnected) setCardLabel(el, id);
  }});

  function makeButton(label, style) {
    const container = document.createElement("span");
    const root = container.attachShadow({mode:"open"});
    const button = document.createElement("button");
    button.type = "button"; button.textContent = label;
    button.style.cssText = "font:600 13px/1.2 'Microsoft YaHei',sans-serif;letter-spacing:.02em;cursor:pointer;border-radius:20px;padding:8px 13px;" + style;
    root.append(button);
    return {container, button};
  }
  function setCardLabel(button, id) {
    button.textContent = savedIds.has(id) ? "★ 已加入 · 查看我的宇宙" : "☆ 加入我的宇宙";
  }
  function openView(tab, origin = null) {
    if (currentId !== idFromUrl() && !syncQuestionPage()) return;
    if (!currentId) return;
    if (location.hash === "#zhiyu") hashOpened = true;
    returnButton = origin;
    if (origin && !origin.isConnected) returnButton = entry?.shadowRoot?.querySelector('[data-tab="'+tab+'"]');
    app.show(tab);
    if (entry) entry.hidden = true;
  }
  function makeGuide() {
    const container = document.createElement("div");
    container.id = "zhiyu-entry";
    const root = container.attachShadow({mode:"open"});
    const styles = document.createElement("style");
    styles.textContent = `
      :host { all:initial; display:block; container-type:inline-size; max-width:1000px; min-width:0; margin:8px auto; }
      :host([hidden]) { display:none !important; }
      *, *::before, *::after { box-sizing:border-box; }
      .bar { min-height:46px; display:flex; align-items:center; justify-content:space-between; gap:10px;
        padding:4px 10px 4px 14px; border:1px solid #39413e; border-radius:10px; background:#202624; color:#d6ded9;
        font:13px/1.4 system-ui,-apple-system,"Microsoft YaHei",sans-serif; }
      .copy { margin:0; min-width:0; }
      strong { color:#f0f4ec; font-weight:650; white-space:nowrap; }
      .mark { color:#b7d5bc; }
      .actions { display:flex; flex:0 0 auto; align-items:center; gap:3px; }
      button { appearance:none; border:1px solid transparent; background:transparent; color:#d6ded9;
        padding:0 10px; min-height:32px; font:inherit; border-radius:7px; cursor:pointer; white-space:nowrap; }
      button:first-child { background:#d1e2d6; color:#1d3426; font-weight:600; }
      button:hover { background:#38423d; color:#fff; }
      button:first-child:hover { background:#e2eee4; color:#182d20; }
      button:focus-visible { outline:2px solid #a2dbc1; outline-offset:1px; }
      @container (max-width:530px) {
        .bar { align-items:flex-start; flex-direction:column; gap:0; padding:2px 9px; }
        .copy { padding-inline:2px; line-height:14px; font-size:12px; }
        .actions { flex-wrap:wrap; max-width:100%; }
        button { min-height:26px; padding:0 9px; }
      }
    `;
    const bar = document.createElement("section");
    bar.className = "bar"; bar.setAttribute("aria-label", "知屿 · 本题探索");
    const copy = document.createElement("p");
    copy.className = "copy";
    const brand = document.createElement("strong");
    const mark = document.createElement("span");
    mark.className = "mark"; mark.textContent = "✦"; mark.setAttribute("aria-hidden","true");
    brand.append(mark, " 知屿"); copy.append(brand, " · 用气泡与知识树探索本题观点流派");
    const actions = document.createElement("div");
    actions.className = "actions";
    for (const [tab,label] of [["bubbles","看回答气泡"],["tree","看知识树"],["universe","我的宇宙"]]) {
      const button = document.createElement("button");
      button.type = "button"; button.textContent = label; button.dataset.tab = tab;
      button.addEventListener("click", () => openView(tab, button));
      actions.append(button);
    }
    bar.append(copy, actions); root.append(styles, bar);
    return container;
  }
  function syncQuestionPage() {
    const id = idFromUrl();
    if (currentId !== id) {
      returnButton = null;
      app.close(); app.reset({id, title:"", url:questionUrl(id)});
      entry?.remove(); slot?.remove(); entry = slot = null; hashOpened = false;
      for (const btn of inCards.keys()) btn.getRootNode().host?.remove();
      inCards.clear(); currentId = id;
    }
    if (!id) return false;
    const anchor = document.querySelector(".QuestionHeader") || document.querySelector(".QuestionHeader-title") ||
      (document.querySelector(".AnswerItem, [itemtype$='/Answer']") && document.querySelector("main h1, h1"));
    if (anchor) {
      if (!entry) entry = makeGuide();
      if (anchor.nextElementSibling !== entry) anchor.after(entry);
      if (!slot) {
        slot = document.createElement("div"); slot.id = "zhiyu-inline";
        slot.style.cssText = "display:block;max-width:1000px;min-width:0;margin:0 auto;";
      }
      if (entry.nextElementSibling !== slot) entry.after(slot);
      entry.hidden = app.isOpen();
    }
    return true;
  }
  function update() {
    if (!syncQuestionPage()) return;
    if (location.hash !== "#zhiyu") hashOpened = false;
    else if (!hashOpened) {
      hashOpened = true;
      openView("bubbles");
    }
    for (const btn of inCards.keys()) if (!btn.isConnected) inCards.delete(btn);
    for (const {element, id:answerId} of ZXModel.cards()) {
      if (!element.isConnected) continue;
      const prior = element.querySelector("[data-zhiyu-card]");
      if (prior?.dataset.zhiyuCard === answerId) continue;
      prior?.remove();
      const {container,button} = makeButton("", "color:#28685d;border:1px solid #a7c6b8;background:#f0f8f3;");
      container.dataset.zhiyuCard = answerId;
      container.style.cssText = "display:inline-block;margin:8px 0 8px 4px;";
      setCardLabel(button, answerId); inCards.set(button, answerId);
      button.addEventListener("click", e => {
        e.stopPropagation();
        if (currentId !== idFromUrl() && !syncQuestionPage()) return;
        app.fromCard(answerId);
      });
      const footer = element.querySelector(".ContentItem-actions, .RichContent-actions");
      if (footer?.parentNode) footer.after(container); else element.append(container);
    }
    app.updatePage();
  }
  // Zhihu loads answer cards incrementally and also navigates without a document reload.
  function schedule() {
    if (timer) return;
    timer = setTimeout(() => { timer = 0; update(); }, 260);
  }
  new MutationObserver(schedule).observe(document.documentElement, {childList:true, subtree:true});
  addEventListener("popstate", update);
  addEventListener("hashchange", update);
  window.navigation?.addEventListener("currententrychange", schedule);
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg?.type === "show-atlas" && sender.id === chrome.runtime.id && idFromUrl()) {
      openView("bubbles"); reply(true);
    }
  });
  update();
})();

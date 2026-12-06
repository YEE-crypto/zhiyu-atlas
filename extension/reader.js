(() => {
  const sampleQuestions = new Map([
    ["29138020","如何系统地自学 Python？"],
    ["52123221","有哪些适合 Python 入门级别的练手项目？"],
    ["662621311","自学 Python，想找点简单的小项目练手，该从哪找？"]
  ]);
  const numeric = /^\d{1,22}$/;
  const platform = ZXReaderPlatform;
  const params = new URLSearchParams(location.search);
  let id = "";
  const url = q => "https://www.zhihu.com/question/" + q;
  const input = document.getElementById("question-url");
  const error = document.getElementById("error");
  const app = ZXApp.create({
    preferSample: true, changeQuestion: true, platform,
    read: () => ({question:{id, url:id ? url(id) : "", title:sampleQuestions.get(id) || (id ? "知乎问题 " + id : ""),
      placeholder:!sampleQuestions.has(id)}, answers:[]}),
    onClose: () => {
      if (!id) return;
      id = "";
      history.replaceState(null, "", location.pathname);
      input.focus();
    }
  });
  function enter(q, tab = "bubbles") {
    if (platform.isStatic && !sampleQuestions.has(q)) {
      error.textContent = "网页演示可直接打开下方三道样本题，浏览其他问题请使用浏览器扩展。";
      return;
    }
    error.textContent = "";
    id = q; history.replaceState(null, "", "?q=" + q + (tab === "tree" ? "&view=tree" : "")); app.show(tab);
  }
  document.getElementById("universe").addEventListener("click", () => app.show("universe"));
  document.getElementById("open-question").addEventListener("submit", e => {
    e.preventDefault(); error.textContent = "";
    const value = input.value.trim();
    const match = /^(?:https?:\/\/)?(?:www\.)?zhihu\.com\/question\/(\d{1,22})(?:[/?#]|$)/i.exec(value);
    const q = match?.[1] || (numeric.test(value) ? value : "");
    if (q) enter(q); else error.textContent = "请输入知乎问题链接，或问题的数字编号。";
  });
  for (const [q,title] of sampleQuestions) {
    const row = document.createElement("div");
    const button = document.createElement("button"); button.textContent = title;
    button.addEventListener("click", () => enter(q));
    const link = document.createElement("a");
    link.textContent = "在知乎打开 ↗"; link.href = url(q); link.target = "_blank"; link.rel = "noopener";
    row.append(button,link); document.getElementById("examples").append(row);
  }
  const initial = params.get("q");
  if (initial && numeric.test(initial)) {
    enter(initial, params.get("view") === "tree" ? "tree" : "bubbles");
    if (!id) history.replaceState(null, "", location.pathname);
  }
})();

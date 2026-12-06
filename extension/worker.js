importScripts("reader-platform.js");

const resolveAsset = path => chrome.runtime.getURL(path);
const pending = new Map();
const cache = new Map();

async function getQuestion(id, fresh, preferSample) {
  if (!/^[0-9]{1,22}$/.test(id)) throw new Error("问题地址无效。");
  const cached = cache.get(id);
  if (!fresh && cached && Date.now() - cached.time < 300000) return cached.result;
  if (!fresh && preferSample && ZXSamples.has(id)) {
    const sample = await ZXSamples.question(id, resolveAsset);
    if (sample) return sample;
  }
  const timeout = !fresh && ZXSamples.has(id) ? 1200 : 30000;
  const key = id + ":" + timeout;
  if (pending.has(key)) return pending.get(key);
  const job = loadQuestion(id, timeout).then(({result, live}) => {
    // A concurrent snapshot fallback must not replace a recent live response.
    const prior = cache.get(id);
    const recentLive = prior?.live && Date.now() - prior.time < 300000;
    if (!live && !fresh && recentLive) return prior.result;
    if (live || !recentLive) {
      if (!prior && cache.size >= 20) cache.delete(cache.keys().next().value);
      cache.set(id, {result, live, time: Date.now()});
    }
    return result;
  }).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

async function loadQuestion(id, timeout) {
  let error = "本机知乎数据服务尚未连接。";
  try {
    const response = await fetch("http://127.0.0.1:18747/question/" + id, {
      signal: AbortSignal.timeout(timeout), cache: "no-store", credentials: "omit",
      redirect: "error", headers: {"X-Zhiyu-Client": "extension"}
    });
    if (response.ok) {
      const result = await response.json();
      if (String(result.question?.id) === id && Array.isArray(result.answers) && result.answers.length) return {result, live: true};
      error = "知乎暂未提供这个问题的回答摘要。";
    } else {
      error = "本机服务暂时未能取得这个问题的回答。";
    }
  } catch { /* A question can still have readable page data or a bundled snapshot. */ }
  const sample = await ZXSamples.question(id, resolveAsset);
  if (sample) return {result: sample, live: false};
  throw new Error(error);
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  let operation;
  if (message?.type === "zx-demo") operation = ZXSamples.demo(resolveAsset);
  else if (message?.type === "question") {
    operation = getQuestion(String(message.id), message.fresh === true, message.preferSample === true);
  } else return;
  operation.then(data => reply({ok: true, data}), e => reply({ok: false, error: e.message}));
  return true;
});

chrome.action.onClicked.addListener(async tab => {
  const match = /^https:\/\/(?:www\.)?zhihu\.com\/question\/(\d+)(?:[/?#]|$)/.exec(tab.url || "");
  if (match) {
    try {
      if (await chrome.tabs.sendMessage(tab.id, {type: "show-atlas"})) return;
    } catch { /* Guard pages and tabs opened before installation may have no content script. */ }
  }
  await chrome.tabs.create({url: chrome.runtime.getURL("reader.html" + (match ? "?q=" + match[1] : ""))});
});

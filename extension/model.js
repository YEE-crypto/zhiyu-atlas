(() => {
  'use strict';

  const base = 'https://www.zhihu.com';
  const idPattern = /^\d+$/;
  const cardSelector = '.AnswerItem, [itemtype$="/Answer"], [data-answer-id], .ContentItem[data-zop]';
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', {granularity: 'word'}) : null;
  const stop = new Set((
    '一个 一些 一种 一点 一般 一直 一定 一下 一样 一次 一起 一边 一篇 一切 一方面 ' +
    '这个 这类 这种 这些 这样 这么 这里 那个 那些 那么 那种 哪个 哪些 什么 为什么 怎么 如何 多少 ' +
    '本人 我们 他们 她们 你们 大家 有人 别人 自己 个人 自身 每个 各自 双方 ' +
    '因为 所以 如果 假如 但是 不过 然而 而且 虽然 其实 同时 由于 或者 以及 然后 只是 反而 ' +
    '只有 只要 才能 已经 目前 现在 以前 之后 之前 以前 最后 首先 其次 今天 时间 时候 经常 一旦 ' +
    '可以 可能 应该 需要 能够 不能 不用 不要 不会 没有 不是 就是 还是 也是 都是 的是 对于 关于 ' +
    '比如 例如 举例 包括 其中 之一 通过 根据 对应 从而 因此 更加 特别 非常 很多 更多 更好 ' +
    '主要 重要 基本 比较 直接 相关 实际 具体 不同 相同 相对 确实 本身 本来 真的 当然 ' +
    '进行 出现 使用 选择 考虑 发现 觉得 认为 感觉 知道 看到 提到 谈到 说明 来说 而言 看看 ' +
    '东西 事情 方式 方法 问题 回答 观点 角度 建议 原因 理由 角度 情况 结果 经验 方面 条件 内容 ' +
    '用户 知乎 作者 题主 文章 发布 编辑 来源 点击 阅读 全文 图片 评论 赞同 收藏 展开 收起 链接 分享 ' +
    '几个 那么多个 两个 其中 写成 清晰 有助 能力 展示 真实 帮助 达到 当场 相当 确定 得到 ' +
    '很多人 大多数 非要 提前 先后 把握 更是 至少 有些 每天 这里面 明显 一点点 简单 而已 ' +
    '他的 她的 你的 我的 做的 是的 有的 真的 里的 那里的 我把 你把 他把 她把 所用 ' +
    '目的 目标 效果 价值 作用 关系 过程 事情 领域 类型 水平 程度 情况 部分 整体 对象 场景 ' +
    'the and that this with from have your you they for are was were has into one can will but as or an of to'
  ).split(/\s+/));
  // Frequent concepts whose natural written form often spans multiple ICU word tokens.
  const compounds = (
    '作品集 开源项目 项目经验 学习路径 学习成本 求职面试 机器学习 深度学习 人工智能 ' +
    '数据分析 数据结构 操作系统 神经网络 概率论 大语言模型 现金流 信用卡 指数基金 ' +
    '风险管理 睡眠质量 力量训练 有氧运动 时间管理 文献综述 认知负荷 社交媒体 ' +
    '供应链 碳排放 新能源 电动车 微生物 可持续发展'
  ).split(/\s+/);
  const strong = new Set(compounds.map(word => word.toLowerCase()));
  const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const plainId = value => {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) return '';
    return idPattern.test(String(value ?? '')) ? String(value) : '';
  };

  function parseJson(source) {
    try {
      // Modern Zhihu IDs can be longer than JavaScript's safe integer range.
      return JSON.parse(source, (_, value, context) =>
        typeof value === 'number' && !Number.isSafeInteger(value) && context?.source ? context.source : value);
    } catch { return null; }
  }

  function address(value) {
    if (!value) return null;
    try {
      const u = new URL(value, base);
      if (!['www.zhihu.com', 'zhihu.com'].includes(u.hostname)) return null;
      const full = /^\/question\/(\d+)(?:\/answer\/(\d+))?\/?$/.exec(u.pathname);
      if (full) return {questionId: full[1], id: full[2] || ''};
      const short = /^\/answer\/(\d+)\/?$/.exec(u.pathname);
      return short ? {questionId: '', id: short[1]} : null;
    } catch { return null; }
  }

  function votesOf(value) {
    if (value == null) return null;
    if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
    const words = clean(value).replace(/[,，]/g, '').replace(/\s+/g, '');
    const match = /^(?:(?:已?赞同|赞成|点赞|赞)[:：]?)?(\d+(?:\.\d+)?)([万亿千kKmM]?)(?:\+|人赞同(?:了该回答)?)?$/.exec(words);
    if (!match) return null;
    const scale = {万: 10000, 亿: 100000000, 千: 1000, k: 1000, m: 1000000};
    return Math.round(Number(match[1]) * (scale[match[2].toLowerCase()] || 1));
  }

  function countValue(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    const match = /^(\d+(?:\.\d+)?)([千萬万億亿kKmM]?)$/.exec(String(value).trim().replace(/[,，]/g, ''));
    if (!match || (!match[2] && match[1].includes('.'))) return null;
    const units = {千: 1000, 万: 10000, 萬: 10000, 亿: 1e8, 億: 1e8, k: 1000, m: 1e6};
    const result = Math.round(Number(match[1]) * (units[match[2].toLowerCase()] || 1));
    return Number.isSafeInteger(result) && result >= 0 ? result : null;
  }

  function firstCount(...values) {
    for (const value of values) {
      const parsed = countValue(value);
      if (parsed !== null) return parsed;
    }
    return null;
  }

  const viewLabel = /^(?:该回答|本回答|回答)?(?:浏览(?:量|次数|数)?|阅读(?:量|次数|数)?)[:：]?\s*([\d.,，]+[万萬亿億千kKmM]?)\s*(?:次)?$|^([\d.,，]+[万萬亿億千kKmM]?)\s*(?:次|人)?(?:浏览|阅读)(?:了该回答)?$/;
  const wordLabel = /^(?:全文|本回答)?字数[:：]?([\d.,，]+[万萬千]?)(?:个字|字)?$|^(?:全文|本回答)?([\d.,，]+[万萬千]?)(?:个字|字)$/;

  function answerMetric(element, selector, dataKeys, labelPattern) {
    const ownData = firstCount(...dataKeys.map(key => element.dataset[key]));
    if (ownData !== null) return ownData;
    for (const node of element.querySelectorAll(selector)) {
      if (node.closest('.RichContent-inner, .RichText, .Comments-container, [itemprop="author"], [itemprop="text"]')) continue;
      if (node.closest(cardSelector) !== element) continue;
      const numeric = firstCount(...dataKeys.map(key => node.dataset[key]), node.content);
      if (numeric !== null) return numeric;
      for (const raw of [node.getAttribute('aria-label'), node.title, node.textContent]) {
        const match = labelPattern.exec(clean(raw).replace(/\s+/g, ''));
        const labeled = match && firstCount(...match.slice(1));
        if (labeled != null) return labeled;
      }
      if (node.matches('.AnswerItem-viewCount, .AnswerItem-views, .ContentItem-viewCount, .AnswerItem-wordCount')) {
        const field = countValue(node.textContent);
        if (field !== null) return field;
      }
    }
    return null;
  }

  function answerViews(element, entity) {
    const fromEntity = firstCount(entity?.viewCount, entity?.view_count, entity?.readCount, entity?.read_count);
    if (fromEntity !== null) return fromEntity;
    return answerMetric(element,
      '[data-answer-view-count], meta[itemprop="viewCount"], meta[itemprop="readCount"], .AnswerItem-viewCount, .AnswerItem-views, .ContentItem-viewCount, .ContentItem-time span, [aria-label*="浏览"], [aria-label*="阅读量"]',
      ['answerViewCount', 'viewCount'], viewLabel);
  }

  function questionTotal(entity) {
    const declared = firstCount(entity?.answerCount, entity?.answer_count);
    if (declared !== null) return declared;
    for (const node of document.querySelectorAll('meta[itemprop="answerCount"], .QuestionAnswers-answers .List-headerText, .QuestionAnswers-answerCount, .QuestionHeader-answerCount, .Question-mainColumn .List-headerText')) {
      if (node.closest(cardSelector)) continue;
      if (node.matches('meta')) {
        if (!node.closest('head, .QuestionHeader, [itemtype$="/Question"]')) continue;
        const value = countValue(node.content);
        if (value !== null) return value;
      } else {
        const heading = /^(?:全部\s*)?([\d,，.]+[万萬亿億千]?)\s*(?:个|条)?\s*回答$/.exec(clean(node.textContent));
        if (heading) return countValue(heading[1]);
      }
    }
    return null;
  }

  // DOM answers already provide plain text. API excerpts and older records may
  // also contain HTML. Remove markup before counting Unicode letters/numbers.
  function readableCount(value) {
    let text = String(value ?? '');
    if (text.includes('<')) text = text.replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<\/?[a-zA-Z][\w:-]*(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/g, '');
    if (text.includes('&')) text = text.replace(/&(#x[\da-f]+|#\d+|[a-z][\da-z]+);/gi, (raw, entity) => {
      if (entity[0] === '#') {
        const cp = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      }
      if (typeof document === 'undefined') return '';
      const area = document.createElement('textarea');
      area.innerHTML = raw;
      return area.value === raw ? '' : area.value;
    });
    return (text.match(/[\p{L}\p{N}]/gu) || []).length;
  }

  function answerMetrics(row) {
    const wordCount = countValue(row.wordCount);
    const source = clean(row.answerSource || row.source);
    const partial = row.lengthIsLowerBound === true || /问题回答摘要|知乎站内搜索|开放平台.{0,10}(?:摘要|截断)|(?:摘要|截断).{0,10}开放平台/.test(source);
    const observed = readableCount(row.text);
    // Older saved answers may retain the verified source count but only a
    // shortened copy of the same excerpt. It is still a lower bound.
    const readableChars = partial ? Math.max(observed, countValue(row.charCount) ?? 0,
      countValue(row.readableChars) ?? 0, countValue(row.lengthLowerBoundChars) ?? 0) : observed;
    const bounded = wordCount === null && partial;
    return {views: countValue(row.views), readableChars, wordCount, lengthIsLowerBound: bounded,
      lengthLowerBoundChars: bounded ? countValue(row.lengthLowerBoundChars) ?? readableChars : null,
      lengthSource: wordCount !== null ? '来源字数' : bounded ? '摘要下限' : '已读文本'};
  }

  function mergeLength(previous, next) {
    const a = answerMetrics(previous), b = answerMetrics(next);
    const wordCount = b.wordCount ?? a.wordCount;
    const lower = Math.max(a.lengthLowerBoundChars ?? -1,b.lengthLowerBoundChars ?? -1);
    const bounded = wordCount === null && lower >= 0;
    return {wordCount, readableChars: Math.max(a.readableChars,b.readableChars), lengthIsLowerBound: bounded,
      lengthLowerBoundChars: bounded ? lower : null, lengthSource: wordCount !== null ? '来源字数' : bounded ? '摘要下限' : '已读文本'};
  }

  function balancedOrder(eligible) {
    if (eligible.length <= 50) return eligible;
    const groups = new Map(), otherGroup = Symbol();
    for (const row of eligible) {
      const label = clean(row.group);
      const key = !label || /^(?:其他(?:观点|角度|回答|讨论)?|未归类|未分类)$/.test(label) ? otherGroup : label;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    // For large sets only: within a group prefer more confirmed positive
    // signals (views, votes), then substantive length, with a 1,000-character
    // ceiling. Stable ties keep source order. Draw one from each group per round.
    const signals = row => Number(row.views > 0) + Number(countValue(row.votes) > 0);
    const length = row => Math.min(row.wordCount ?? row.readableChars, 1000);
    let active = [...groups].filter(([key]) => key !== otherGroup).map(([, rows]) => rows);
    if (groups.has(otherGroup)) active.push(groups.get(otherGroup));
    for (const rows of active) rows.sort((a, b) => signals(b) - signals(a) || length(b) - length(a));
    const output = [];
    for (let offset = 0; active.length; offset++) {
      for (const rows of active) output.push(rows[offset]);
      active = active.filter(rows => rows.length > offset + 1);
    }
    return output;
  }

  function bubbleCandidates(answers, {minChars = 100, requireViews = false} = {}) {
    const input = Number(minChars);
    const threshold = Number.isFinite(input) ? Math.max(0, Math.min(10000, Math.trunc(input))) : 100;
    const unique = new Map();
    for (const row of answers) {
      const id = plainId(row?.id) || address(row?.url)?.id;
      if (!id || /^0+$/.test(id)) continue;
      const item = {...row, id, ...answerMetrics(row)};
      const prior = unique.get(id);
      if (!prior) { unique.set(id, item); continue; }
      const richer = item.readableChars >= prior.readableChars ? item : prior;
      unique.set(id, {...richer, ...mergeLength(prior,item), views: item.views ?? prior.views});
    }
    const eligible = [...unique.values()].filter(row => (
        (row.wordCount ?? row.readableChars) >= threshold || (row.lengthIsLowerBound && row.lengthLowerBoundChars >= 150)
      ) && row.views !== 0 && (!requireViews || row.views !== null) && !excludedRow(row));
    return balancedOrder(eligible);
  }

  let previousScript = null;
  let previousEntities = {};
  function pageEntities() {
    const script = document.querySelector('script#js-initialData, script[data-za-extra-name="initialData"]');
    if (script !== previousScript) {
      previousScript = script;
      const data = script && parseJson(script.textContent);
      previousEntities = data?.initialState?.entities || data?.entities || {};
    }
    return previousEntities;
  }

  function locateCards() {
    const path = address(location.href);
    if (!path?.questionId) return [];
    const entities = pageEntities();
    const result = [];
    const candidates = [...document.querySelectorAll(cardSelector)].filter(el => {
      // AnswerItem itself is sometimes wrapped by another schema.org Answer, or
      // contains a nested ContentItem. Keep the actual card with its action bar.
      if (el.matches('.AnswerItem')) return !el.parentElement?.closest('.AnswerItem');
      return !el.closest('.AnswerItem') && !el.querySelector('.AnswerItem') && !el.parentElement?.closest(cardSelector);
    });
    for (const element of candidates) {
      const zopSource = element.getAttribute('data-zop') || '';
      const zop = parseJson(zopSource);
      if (zop?.type && String(zop.type).toLowerCase() !== 'answer') continue;
      // Scope permalink selectors to card metadata or action controls. A citation
      // inside an answer's rich text may link to a different answer entirely.
      const permalinks = element.querySelectorAll('meta[itemprop="url"], link[itemprop="url"], .ContentItem-time a[href], a[data-za-detail-view-element_name="AnswerItemTime"], a.AnswerItem-time, a[itemprop="url"]');
      let permalink = null;
      for (const item of permalinks) {
        if (item.closest('.RichContent-inner, .RichText, [itemprop="author"]')) continue;
        const candidate = address(item.content || item.href || item.getAttribute('href'));
        if (candidate?.id) { permalink = candidate; break; }
      }
      if (permalink?.questionId && permalink.questionId !== path.questionId) continue;
      const id = permalink?.id || plainId(element.dataset.answerId) || plainId(zop?.itemId) ||
        /"itemId"\s*:\s*"?(\d+)"?/.exec(zopSource)?.[1] || '';
      if (!id) continue;
      const entity = entities.answers?.[id];
      const entityQuestion = plainId(entity?.question?.id ?? entity?.question) || address(entity?.question?.url)?.questionId;
      if (entityQuestion && entityQuestion !== path.questionId) continue;
      result.push({element, id, entity, zop});
    }
    return result;
  }

  function cards() {
    return locateCards().map(({element, id}) => ({element, id}));
  }

  function readPage() {
    const path = address(location.href);
    const questionId = path?.questionId || '';
    const qEntity = questionId && pageEntities().questions?.[questionId];
    const fallback = /^(.*?)\s*[-–—]\s*知乎\s*$/.exec(clean(document.title))?.[1] || '';
    const candidate = clean(document.querySelector('.QuestionHeader-title')?.textContent) || clean(qEntity?.title) || fallback;
    const title = /^(?:知乎|登录|注册|安全验证|访问受限|Forbidden|Just a moment|访问异常)(?:\s|$)/i.test(candidate) ? '' : candidate;
    const question = {id: questionId, title, url: questionId ? base + '/question/' + questionId : '',
      placeholder: !title, total: questionId ? questionTotal(qEntity) : null};
    const rows = new Map();
    for (const {element, id, entity, zop} of locateCards()) {
      const body = element.querySelector('.RichContent-inner .RichText, .RichContent-inner, [itemprop="text"], .RichText.ztext, .RichContent .RichText, .ContentItem-excerpt');
      const text = clean(body?.innerText || body?.textContent || element.querySelector('meta[itemprop="description"]')?.content);
      if (!text) continue;
      const authorElement = element.querySelector('.AuthorInfo-name, [itemprop="author"] [itemprop="name"]');
      const author = clean(authorElement?.content || authorElement?.textContent || zop?.authorName || entity?.author?.name);
      const voteButton = element.querySelector('.VoteButton--up, button[aria-label^="赞同"], button[aria-label^="已赞同"]');
      const votes = [
        element.querySelector('meta[itemprop="upvoteCount"]')?.content,
        voteButton?.getAttribute('aria-label'), voteButton?.getAttribute('title'), voteButton?.textContent,
        entity?.voteupCount ?? entity?.voteup_count
      ].map(votesOf).find(n => n !== null) ?? null;
      const views = answerViews(element, entity);
      const wordCount = firstCount(entity?.wordCount, entity?.word_count) ?? answerMetric(element,
        '[data-answer-word-count], meta[itemprop="wordCount"], .AnswerItem-wordCount, [aria-label*="字数"]',
        ['answerWordCount', 'wordCount'], wordLabel);
      const row = {id, questionId, questionTitle: title, url: question.url + '/answer/' + id, author, text, votes,
        views, readableChars: readableCount(text), wordCount};
      const previous = rows.get(id);
      if (!previous) rows.set(id, row);
      else {
        const richer = previous.readableChars > row.readableChars ? previous : row;
        rows.set(id, {...richer, views: views ?? previous.views, wordCount: wordCount ?? previous.wordCount,
          votes: votes ?? previous.votes});
      }
    }
    return {question, answers: [...rows.values()]};
  }

  function meaningful(term) {
    return term.length >= 2 && term.length <= 28 && !stop.has(term) && !topicNoise(term) && !/[的了着]$/u.test(term) && !/^\d+$/.test(term) &&
      /^[\p{Script=Han}a-z][\p{Script=Han}a-z\d.+# -]*$/iu.test(term);
  }

  const boilerplate = new Set(('com www http https 一大堆 不出来 看不出 写不出 搞不懂 拿去吧 挺不错 可不是 也不是 到底是 一百个 好几个 ' +
    '在于 不下去 兄弟们 广大 基于 有些人 过剩 开始 也没有 不限于 地方 面对 体会到 惜春 北半球').split(' '));
  const urlInProse = /(?:https?:\/\/|www\.)[^\s\u3000-\u303f\uff00-\uffef\p{Script=Han}<>\[\]]+|\b(?:[a-z\d-]+\.)+(?:com|org|cn|edu|gov|io)(?:\/[a-z\d_%+./?&#=~-]*)?\b/giu;
  const bareHost = /^(?:https?:\/\/|www\.)|^(?:[a-z\d-]+\.)+(?:com|org|cn|edu|gov|io)(?:\/.*)?$/i;
  const topicNoise = value => clean(value).split(/\s*[·|｜]\s*/).some(part =>
    boilerplate.has(part.toLowerCase()) || bareHost.test(part));
  const generic = /^(?:其他(?:角度|观点|回答|讨论)?|未(?:归类|分类|知)|学习|个人经验|经验分享|观点分享|具体建议|个人观点|一些建议|个人感受|这条回答|回答|文章|作者|图片|视频|建议|相关内容|适合|如何学习|项目推荐|入门建议|简单介绍|主题)$/;
  const markedOut = /^(?:明确)?(?:无关(?:内容|回答)?|题外广告|广告(?:内容|推广|引流)?|纯广告|营销广告|off[- ]?topic|spam|advertisement)$/i;
  const sourceTags = row => Array.isArray(row.tags) ? row.tags.filter(t=>typeof t==='string' && t.trim()).map(clean) : [];

  function excludedLabel(value) {
    const parts = clean(value).split(/\s*[／/|｜、,，;；]\s*/).filter(Boolean);
    return parts.length > 0 && parts.every(part=>markedOut.test(part));
  }

  function excludedRow(row) {
    if (!row || row.isAd === true || row.isAdvertisement === true || row.isIrrelevant === true) return true;
    const labels = [row.group, row.classification, ...sourceTags(row)];
    if (labels.some(excludedLabel)) return true;
    const text = clean(row.text);
    const mark = /^(?:【([^】]{1,30})】|\[([^\]]{1,30})\])/.exec(text);
    if (mark && excludedLabel(mark[1] || mark[2])) return true;
    // A film-release promotion in a programming question is unambiguous only
    // when it contains both release language and no technical discussion.
    return /python|编程|程序设计/i.test(clean(row.questionTitle)) && /电影《[^》]+》/.test(text) &&
      /上映|票房|点映/.test(text) && !/python|编程|脚本|数据|爬虫|代码/i.test(text);
  }

  function captionText(value) {
    return clean(value).replace(/<[^>]{1,300}>|\[(?:图片|图|视频|公式|动图|链接)\]|【(?:图片|图|视频|动图)】/g, ' ')
      .replace(urlInProse,' ').replace(/[\u200b-\u200d]/g,'').replace(/\s+/g,' ').trim();
  }

  function validCaption(value) {
    const size = [...value].length;
    return size >= 4 && size <= 10 && !generic.test(value) && !excludedLabel(value) && !topicNoise(value) &&
      ![...boilerplate].some(word => /^[\p{Script=Han}]+$/u.test(word) && value.includes(word)) &&
      /[\p{L}]/u.test(value) && !/[。！？？，]|^.{0,2}(?:认为|觉得)|^(?:参考这个|在这里|就如我|比如|这里|这是一)/.test(value);
  }

  function methodCaption(term) {
    return strong.has(term.toLowerCase()) || /(?:书籍|教材|文档|实战|语法|数据|模型|结构|系统|管理|分析|优化|对比|规划|路线|学习|课程|实验|建模|开发|建站|笔记|方法|脚本|网站|项目|小程序|游戏|案例|训练|部署|实习|图像|仓库|图谱|字符画|算法|绘图|匹配|预测|检索|命令|编程|解释器|库|框架|爬虫|采集|迁移|访谈|预算|测试|检测|方案|实践|复现|协议|回测|接口|设计|术语|读书)/.test(term) ||
      /^(?:python\d*|github|flask|django|fastapi|pandas|pillow|numpy|kaggle|jupyter|linux|shell|socket|excel|sql|redis|gpt|kimi|ollama|node\.js|c\+\+|javascript|泰坦尼克)$/i.test(term);
  }

  function groundedTag(term, evidence) {
    const key = term.toLowerCase();
    if (!indexable(key) || !evidence.includes(key)) return false;
    // A topic may belong to any field. Demand literal evidence and reject
    // conversational fragments by their words, without cataloguing domains.
    const filler = /[我你她他这那啥吗呢吧呀哦哟嘛]|(?:随便|哈哈|呵呵|不错|挺好|不知|意思是|有意思|说真的|怎么说)/;
    if (filler.test(key)) return false;
    const words = segmenter ? [...segmenter.segment(key)].filter(v=>v.isWordLike).map(v=>v.segment) : [key];
    return words.length > 0 && words.every(word=>!stop.has(word) && !topicNoise(word) && !generic.test(word));
  }

  function caption(row = {}) {
    const supplied = captionText(row.caption);
    if (validCaption(supplied)) return supplied;
    const text = captionText(row.text), summary = captionText(row.summary);
    for (const source of [text,summary]) {
      const counted = /([四五六七八九十]|[4-9]|10)个字\s*[:：]\s*[“「『"]?([\p{Script=Han}]{4,10})(?=[”」』"。！？，；、\s]|$)/u.exec(source);
      if (counted && (Number(counted[1]) || '零一二三四五六七八九十'.indexOf(counted[1])) === [...counted[2]].length &&
        validCaption(counted[2])) return counted[2];
      // A full, bounded clause after an explicit position marker, including
      // punctuation-less "我的建议是…". Never take the prefix of a long sentence.
      const marked = /(?:(?:(?:我的|核心|主要)?(?:结论|建议)|我(?:主张|推荐的方法))\s*(?:是\s*[：:]?\s*|[：:]\s*)|我主张\s*)[“「『"]?([^”」』"。！？，；\n]{4,16}?)(?=[”」』"。！？，；\n]|$)/gu;
      for (const match of source.matchAll(marked)) {
        const clause = match[1].trim();
        if (validCaption(clause)) return clause;
      }
    }
    const vagueTag = /^(?:学习(?:兴趣|过程|路径|路线)|经验分享|案例分享|小?项目(?:分享|介绍|推荐|清单|教程)?|(?:实战|练手|初学者)项目|资料|新手|基础技能|入门教程|方向分化|循序渐进|python(?:新手|入门)?|其他角度)$/i;
    const evidence = (text+' '+summary).trim().toLowerCase();
    const usableEvidence = evidence.replace(/兄弟们|说实话|就是说|怎么说|我觉得|不出来|没有|这个|那个|这样|随便|不错|挺好|不下去|就是|有意思|当然可以|有些人|广大|其实|[我你他她们这那就都吧啊呢呀哦嗯哈呵呃的了是\s\p{P}\p{S}]/gu,'');
    const tags = usableEvidence.length >= 2 ? [...new Set(sourceTags(row).map(captionText))].filter(t =>
      t.length >= 2 && t.length <= 10 && (methodCaption(t) || groundedTag(t,evidence)) &&
      !topicNoise(t) && !vagueTag.test(t) && !generic.test(t) && !stop.has(t) && !/[。！？，]/.test(t)) : [];
    const score = t => Number(evidence.includes(t.toLowerCase()))*2 + Number(strong.has(t.toLowerCase())) +
      Number(/[a-z]/i.test(t))*.4 + Math.min(t.length,5)*.1;
    tags.sort((a,b) => score(b)-score(a));
    const named = /[《「【]([^》」】]{3,10})[》」】]/.exec(text);
    if (named && validCaption(named[1])) return named[1];
    for (const tag of tags) {
      const other = tags.find(t => t !== tag && !tag.includes(t) && !t.includes(tag) && validCaption(tag+'·'+t));
      if (other) return tag+'·'+other;
      if (validCaption(tag)) return tag;
    }
    for (const clause of (summary+'。'+text).split(/[。；，！？：|]/).map(captionText)) {
      if (validCaption(clause) && (methodCaption(clause) || /^(?:先|从|试|精读|边做|多做|少看|别急|动手|实践)/.test(clause))) return clause;
    }
    const author = captionText(row.author);
    const byline = author && [...author].slice(0,7).join('')+'的回答';
    return byline && validCaption(byline) ? byline : '这条回答';
  }

  function termScores(text) {
    const sample = clean(text).slice(0, 2400).toLowerCase().replace(urlInProse,' ');
    const scores = new Map();
    const add = (word, weight) => scores.set(word, (scores.get(word) || 0) + weight);
    const tokens = segmenter ? segmenter.segment(sample) :
      Array.from(sample.matchAll(/[\p{Script=Han}]{2,5}|[a-z][a-z0-9.+#-]*/gu), m => ({isWordLike: true, segment: m[0]}));
    let previous = '';
    for (const {segment, isWordLike} of tokens) {
      if (!isWordLike || !meaningful(segment)) {
        previous = '';
        continue;
      }
      add(segment, segment.length >= 3 ? 1.8 : 1);
      if (previous && /^[\p{Script=Han}]+$/u.test(previous + segment) && previous.length + segment.length <= 8) {
        add(previous + segment, 0.9);
      }
      previous = segment;
    }
    for (const term of compounds) if (sample.includes(term)) add(term, 4);
    // Standalone URL prefixes are noise, but a discussion of HTTP itself is
    // evidence for a real technical subject. Keep the phrase as it was used.
    for (const match of sample.matchAll(/\bhttps?\s*(?:协议|请求|响应|缓存|状态码)/g)) add(match[0].replace(/\s+/g,''), 4);
    return scores;
  }

  function excerpt(text, tags) {
    const sentences = clean(text).match(/[^。！？!?；;]+[。！？!?；;]?/g) || [];
    let best = '';
    let bestScore = -Infinity;
    for (let i = 0; i < Math.min(sentences.length, 12); i++) {
      const sentence = sentences[i].trim();
      const score = tags.slice(0, 4).filter(t => sentence.toLowerCase().includes(t)).length * 2 -
        i * 0.23 - (sentence.length < 8 ? 3 : 0) - (sentence.length > 180 ? 1.5 : 0);
      if (score > bestScore) { best = sentence; bestScore = score; }
    }
    return best.length > 92 ? best.slice(0, 91) + '…' : best;
  }

  // These families help combine differently phrased labels when the question
  // is about learning to program. Other subjects use their own recurring terms.
  const codingMethods = [
    ['书籍与系统课程', /教材|实体书|书籍|书单|读书|看书|经典著作|课程|网课|视频教程/g],
    ['项目练习与实践', /做项目|项目实战|项目驱动|实战项目|练手|边做边学|动手|写脚本|小项目|实际需求/g],
    ['开源资源与工具', /开源|github|资源清单|项目合集|工具链|开发环境|文档|项目列表/gi],
    ['基础与学习路线', /基础语法|数据类型|系统学习|系统方法|学习路线|学习路径|零基础|分阶段|知识清单|按顺序/g],
    ['应用方向与技术', /应用方向|学习方向|应用场景|数据分析|机器学习|爬虫|自动化|算法|模型|web开发/gi],
    ['学习经历与选择', /我的经历|自身经历|自律|报班|培训|坚持|复盘|走弯路|踩坑|学习习惯/g]
  ];

  function attachRelated(records, memberships, minimum) {
    const profiles = new Map();
    for (const [r,label] of memberships) {
      if (!profiles.has(label)) profiles.set(label,new Map());
      const profile = profiles.get(label);
      for (const term of new Set([...r.terms.keys(),...sourceTags(r.row)])) {
        if (indexable(term) && !r.title.includes(term)) profile.set(term,(profile.get(term)||0)+1);
      }
    }
    for (const r of records) {
      if (memberships.has(r)) continue;
      const terms = new Set([...r.terms.keys(),...sourceTags(r.row)]);
      let best = '', bestScore = 0, second = 0;
      for (const [label,profile] of profiles) {
        let score = 0;
        for (const term of terms) {
          if (profile.has(term)) score += (term.length >= 3 ? 1.1 : .6) * Math.min(2,profile.get(term));
        }
        if (score > bestScore) { second = bestScore; best = label; bestScore = score; }
        else second = Math.max(second,score);
      }
      if (bestScore > minimum && bestScore >= second + .55) memberships.set(r,best);
    }
  }

  function groupRows(records, groupCandidates) {
    const memberships = new Map(), groups = new Map(), labels = new Set();
    const set = (r, label) => { memberships.set(r,label); labels.add(label); };
    for (const r of records) {
      const label = clean(r.row.group);
      if (!label || topicNoise(label) || generic.test(label) || excludedLabel(label)) continue;
      if (!groups.has(label)) groups.set(label,[]);
      groups.get(label).push(r);
    }
    const isolated = [...groups.values()].filter(members=>members.length === 1).length;
    const fragmented = groups.size > 6 || (isolated >= 4 && isolated > groups.size/2);
    const deferred = new Map();
    for (const [label,members] of [...groups].sort((a,b) => b[1].length-a[1].length)) {
      if (labels.size >= 6 || (members.length === 1 && (fragmented || records.length >= 8 && groups.size < 3))) continue;
      if (fragmented && members.length < Math.max(2, Math.ceil(records.length*.075))) continue;
      if (records.length >= 12 && members.length > records.length*.75) { deferred.set(label,members); continue; }
      for (const r of members) set(r,label);
    }
    if (fragmented) attachRelated(records,memberships,3.7);
    const programming = /python|编程|程序开发|程序设计|javascript/i.test(records[0]?.title || '');
    if (programming && labels.size < 6) {
      const matches = new Map();
      for (const r of records) {
        if (memberships.has(r)) continue;
        const hints = [r.row.group,...sourceTags(r.row)].join(' ');
        const scored = codingMethods.map(([name,re]) => [name, 4*(hints.match(re)||[]).length+
          Math.min(6,(r.text.slice(0,1000).match(re)||[]).length)]);
        scored.sort((a,b)=>b[1]-a[1]);
        if (!scored[0][1]) continue;
        const label = scored[0][0];
        if (!matches.has(label)) matches.set(label,[]);
        matches.get(label).push(r);
      }
      for (const [label,members] of [...matches].sort((a,b)=>b[1].length-a[1].length)) {
        if (members.length < 2 || (!labels.has(label) && labels.size >= 6)) continue;
        for (const r of members) set(r,label);
      }
    }
    // A new local cluster needs at least two independent answers. One-off
    // source labels can attach to an established group when terms corroborate it.
    for (const {term,hits} of groupCandidates) {
      if (labels.size >= 6) break;
      if (!indexable(term) || generic.test(term) || weakLinks.has(term) || records[0].title.includes(term)) continue;
      const free = hits.filter(r=>!memberships.has(r));
      if (free.length >= 2) for (const r of free) set(r,term);
    }
    attachRelated(records,memberships,1.9);
    for (const r of records) {
      if (memberships.has(r)) continue;
      const original = clean(r.row.group);
      const deferredLabel = deferred.has(original) && labels.size < 2 ? original : '';
      memberships.set(r,deferredLabel || '其他角度');
    }
    return memberships;
  }

  function analyzeQuestion(answers) {
    const records = answers.map(row => {
      const text = clean(row.text || row.summary);
      const terms = termScores(text), lower = text.toLowerCase();
      for (const value of sourceTags(row)) {
        const tag = value.toLowerCase();
        if (indexable(tag) && !generic.test(tag))
          terms.set(tag, (terms.get(tag) || 0) + (lower.includes(tag) ? 4 : 1.5));
      }
      return {row, text, terms, title: clean(row.questionTitle).toLowerCase()};
    });
    const occurrences = new Map();
    for (const record of records) {
      for (const term of record.terms.keys()) {
        if (!occurrences.has(term)) occurrences.set(term, []);
        occurrences.get(term).push(record);
      }
    }
    const n = records.length;
    const priority = (term, record) => {
      const count = occurrences.get(term).length;
      const coverage = count / n;
      return Math.log1p(record.terms.get(term)) * (1.12 + Math.log((n + 1) / (1 + count))) *
        (record.title.includes(term) ? 0.65 : 1) * (coverage > 0.8 && n > 3 ? 0.65 : 1);
    };
    const groupCandidates = [...occurrences].filter(([, hits]) => hits.length >= 2 && (n < 4 || hits.length <= n * 0.85))
      .map(([term, hits]) => {
        const avgSignal = hits.reduce((sum, r) => sum + priority(term, r), 0) / hits.length;
        return {term, hits, score: avgSignal * Math.sqrt(hits.length) * (term.length >= 3 ? 1.25 : 1)};
      }).sort((a, b) => b.score - a.score);
    const groups = groupRows(records,groupCandidates);
    return records.map(record => {
      const {row, text, terms} = record;
      const ranked = [...terms.keys()].sort((a, b) => priority(b, record) - priority(a, record));
      const keywords = [];
      for (const term of ranked) {
        if (keywords.length >= 8) break;
        if (!keywords.some(word => word.includes(term))) keywords.push(term);
      }
      const supplied = sourceTags(row).filter(tag => !topicNoise(tag));
      const tags = supplied.length ? supplied : keywords;
      const result = {...row, ...answerMetrics(row), text: clean(row.text), group:groups.get(record),
        summary:clean(row.summary) || excerpt(text,keywords), tags};
      return {...result, caption:caption(result)};
    });
  }

  function analyze(answers) {
    const rows = answers.filter(row=>!excludedRow(row)), questions = new Map(), results = new Map();
    for (const row of rows) {
      const key = clean(row.questionId) || address(row.url)?.questionId || clean(row.questionTitle);
      if (!questions.has(key)) questions.set(key,[]);
      questions.get(key).push(row);
    }
    for (const sameQuestion of questions.values()) {
      const enriched = analyzeQuestion(sameQuestion);
      sameQuestion.forEach((row,i)=>results.set(row,enriched[i]));
    }
    return rows.map(row=>results.get(row));
  }

  const weakLinks = new Set(('学习 入门 教程 项目 练手 练手项目 实战 实战项目 基础 项目清单 项目列表 ' +
    '案例 设计 推荐 技能 实用 代码 编程 图片 软件 开发 运行 程序 实现 提升 网站 资源 分享 ' +
    '朋友 知识 技术 工具 语言 技巧 文章 简单 电影 结果 项目教程 其他回答 也可以 适合 ' +
    '初学者 新手 初学 基础知识 编程语言 学生 菜鸟 自学 还有很多 个人经验 循序渐进 ' +
    '实践 掌握 能力 教学 不知道 少不了 对得起 做不出 也没有 也不能 也不会 比如说 ' +
    '小项目 这篇文章 这篇回答 基础课程 快速入门 相关内容').split(/\s+/));
  const indexable = term => meaningful(term) && !weakLinks.has(term) &&
    !/^(?:也|还|又|都|很)(?:能|可|会|不|有|多|是|在|好)/.test(term);
  const normalized = value => clean(value).toLowerCase().replace(/\s+/g, ' ');
  const cachedEvidence = new WeakMap();

  function namedPhrases(sample) {
    const terms = new Set();
    for (const match of sample.matchAll(/[《「【“]([^》」】”。！？\n]{3,20})[》」】”]/g)) {
      const title = clean(match[1]);
      if (indexable(title)) terms.add(title);
    }
    if (!segmenter) return terms;
    const tokens = Array.from(segmenter.segment(sample), item => item.segment);
    // ICU often segments names of transformations into four tokens, e.g.
    // 图片 / 转 / 字符 / 画. Preserve the literal name without arbitrary n-grams.
    for (let i = 1; i + 1 < tokens.length && terms.size < 20; i++) {
      const left = tokens[i-1], right = tokens[i+1];
      if (tokens[i] !== '转' || !/^[\p{Script=Han}]{2,4}$/u.test(left) ||
          !/^[\p{Script=Han}]{2,4}$/u.test(right) || stop.has(right)) continue;
      const suffix = /^[图画机器表库法网链树卡仪]$/u.test(tokens[i+2] || '') ? tokens[i+2] : '';
      terms.add(left + '转' + right + suffix);
    }
    return terms;
  }

  function linkEvidence(record) {
    if (cachedEvidence.has(record)) return cachedEvidence.get(record);
    const sample = normalized(record.text).slice(0, 1800);
    const explicit = (Array.isArray(record.tags) ? record.tags : []).map(normalized).filter(indexable);
    const ranked = [...termScores(sample)].filter(([term]) => indexable(term))
      .sort((a, b) => b[1] - a[1]);
    const seeds = new Set([...explicit, ...namedPhrases(sample), ...ranked.slice(0, 16).map(([term]) => term)]);
    for (const term of compounds) if (sample.includes(term)) seeds.add(term);
    const evidence = {sample, explicit, seeds, title: normalized(record.questionTitle)};
    cachedEvidence.set(record, evidence);
    return evidence;
  }

  function evidenceBuckets(evidence) {
    // Seed vocabulary from saved tags and a bounded set of literal terms per
    // answer. Match that vocabulary against ALL excerpts, so one writer's tag
    // can match another writer's actual words even with different AI labels.
    const root = new Map(), buckets = new Map();
    for (const row of evidence) for (const term of row.seeds) {
      if (buckets.has(term)) continue;
      let node = root;
      for (const ch of term) {
        if (!node.has(ch)) node.set(ch, new Map());
        node = node.get(ch);
      }
      node.term = term;
      buckets.set(term, []);
    }
    for (let i = 0; i < evidence.length; i++) {
      const {sample, explicit} = evidence[i], used = new Set(explicit);
      for (let start = 0; start < sample.length; start++) {
        let node = root;
        for (let end = start; end < sample.length; end++) {
          node = node.get(sample[end]);
          if (!node) break;
          if (!node.term) continue;
          if (/[a-z0-9]/.test(sample[start]) && /[a-z0-9]/.test(sample[start-1] || '')) continue;
          if (/[a-z0-9]/.test(sample[end]) && /[a-z0-9]/.test(sample[end+1] || '')) continue;
          used.add(node.term);
        }
      }
      for (const term of used) buckets.get(term).push(i);
    }
    return buckets;
  }

  function connections(saved) {
    saved = saved.filter(row => !excludedRow(row));
    const evidence = saved.map(linkEvidence);
    const buckets = evidenceBuckets(evidence);
    const candidates = new Map();
    for (const [term, indices] of buckets) {
      for (let j = 1; j < indices.length; j++) {
        const b = indices[j];
        for (let k = Math.max(0, j - 16); k < j; k++) {
          const a = indices[k];
          if (!saved[a].questionId || !saved[b].questionId || String(saved[a].questionId) === String(saved[b].questionId) ||
              String(saved[a].id) === String(saved[b].id)) continue;
          const topic = term.replace(/(\D)[\d.]+$/, '$1');
          if (evidence[a].title.includes(topic) && evidence[b].title.includes(topic)) continue;
          const tagged = evidence[a].explicit.includes(term) || evidence[b].explicit.includes(term);
          if (term.length < 3 && !strong.has(term) && !tagged) continue;
          const key = a + ':' + b;
          if (!candidates.has(key)) candidates.set(key, {a, b, terms: []});
          candidates.get(key).terms.push(term);
        }
      }
    }
    const edges = [];
    for (const {a, b, terms} of candidates.values()) {
      const specificity = term => Number(strong.has(term)) * 3 +
        Number(evidence[a].explicit.includes(term)) + Number(evidence[b].explicit.includes(term)) +
        Math.min(term.length, 10) / 10;
      terms.sort((x, y) => specificity(y) - specificity(x));
      const independent = terms.filter((t, i) => !terms.slice(0, i).some(other => other.includes(t)));
      if (independent.length === 1 && independent[0].length < 3 && !strong.has(independent[0])) continue;
      const labels = independent.slice(0, 2).map(term => '「' + term + '」');
      edges.push({a: saved[a].id, b: saved[b].id, label: '两条回答都涉及' + labels.join('和'),
        score: specificity(independent[0]) + Math.min(independent.length - 1, 2) / 4});
    }
    const degrees = new Map();
    return edges.sort((a, b) => b.score - a.score).filter(edge => {
      const x = degrees.get(edge.a) || 0, y = degrees.get(edge.b) || 0;
      if (x >= 3 || y >= 3) return false;
      degrees.set(edge.a, x + 1);
      degrees.set(edge.b, y + 1);
      return true;
    }).map(({a, b, label}) => ({a, b, label}));
  }

  globalThis.ZXModel = Object.freeze({analyze, caption, connections, readPage, cards, bubbleCandidates, mergeLength});
})();

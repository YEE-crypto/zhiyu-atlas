# 知屿 (Zhiyu) · 知乎回答星图

**赛道方向　AI × 知识与探索**　[知乎黑客松比赛介绍](https://www.modelscope.cn/events/421/%E6%AF%94%E8%B5%9B%E4%BB%8B%E7%BB%8D)

一道知乎问题有上千条回答时，怎么找到值得细读的另一种观点？知屿把回答画成可以筛选的气泡，点开一颗就能在知识树里对照同类观点。把喜欢的回答收进自己的宇宙，还可以沿着星星之间的连线，找到另一道题里谈过同一件事的人。

**[🌐 在线免安装体验](https://YOUR-GITHUB-USERNAME.github.io/zhiyu/)**　GitHub Pages 地址占位，推送仓库并启用 Pages 后生效。

| 流派气泡沙盘 | 三维观点知识树 | 跨问题个人知识宇宙 |
| --- | --- | --- |
| [![同一道题的回答可以按流派筛选](docs/preview/01-bubbles.png)](docs/preview/01-bubbles.png) | [![选中叶子后展开对应的回答摘录](docs/preview/02-knowledge-tree.png)](docs/preview/02-knowledge-tree.png) | [![点开两颗星之间的真实关联](docs/preview/03-knowledge-universe.png)](docs/preview/03-knowledge-universe.png) |

![扩展实录：筛选一个流派，点开「边做边学」，进入宇宙并查看两条回答的共同主题](docs/preview/demo.gif)

## 从一颗气泡到自己的知识宇宙

**① 流派气泡沙盘 · 几千条回答线性刷不动**　打开问题后点「看回答气泡」。每颗气泡代表一条真实回答，里面写着这条回答的短主张。先选一个感兴趣的流派，再点气泡。每批最多显示 50 条，可以翻到下一批。大小优先依据单条回答的浏览量，其次用赞同数。缺少正向热度数据时使用基础尺寸和淡描边。

**② 三维观点知识树 · 高赞老答垄断视角**　点「边做边学」会直接定位到这片叶子，并展开作者、流派、关键词和摘录。同一主枝上的其他叶子提供了同类做法，点另一枝可以换个角度。想核对具体语境，点「读原回答」回知乎。

**③ 跨问题个人知识宇宙 · 跨题收藏吃灰无连接**　在树中点「加入我的宇宙」，这条回答就成为一颗星。来自不同问题的回答若有可核对的共同主题，就可能出现连线。点线可看共同主题及两端的回答。空宇宙支持一键「✦ 载入 Python 跨题演示星图」，用 15 条真实回答和 8 条跨题关联体验这一过程。清空演示数据会保留个人收藏。

知识树和宇宙都可以用鼠标拖动旋转、滚轮缩放，或在触屏上单指旋转、双指缩放。键盘聚焦画布后，方向键旋转，`+` / `-` 缩放，`Home` 复位。「回答目录」可以直接按文字选回答。

## 三种体验方式

### 方式一 · 3 秒免安装，推荐评委

打开本页顶部的在线体验入口，选第一道题，或直接点「我的知识宇宙」载入演示星图。网页版随页面读取三道真实问题的内置快照，总计 165 条回答。收藏保存在当前浏览器、当前站点的本地存储。

| 快照问题 | 整理后保留的回答 |
| --- | ---: |
| [如何系统地自学 Python？](https://www.zhihu.com/question/29138020) | 100 |
| [有哪些适合 Python 入门级别的练手项目？](https://www.zhihu.com/question/52123221) | 12 |
| [自学 Python，想找点简单的小项目练手，该从哪找？](https://www.zhihu.com/question/662621311) | 53 |

快照采集于 2026 年 12 月 5 日。第一题在默认筛选下有 91 条候选，分为 50 条和 41 条两批。表格计数表示实际收录量，这三道题的接口快照均未提供问题总回答数。

在自己的仓库发布时，把首页占位链接换成实际的 Pages 地址。推送到 GitHub 后，到 **Settings → Pages → Deploy from a branch**，选择含源码的分支和 **`/(root)`**，保存并等待部署完成。仓库首页会进入静态阅读器。[GitHub Pages 发布源配置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### 方式二 · 在 Chrome 或 Edge 里打开真实知乎问题

1. 下载并完整解压项目或扩展 ZIP，打开 `chrome://extensions/` 或 `edge://extensions/`。
2. 开启「开发者模式」，点「加载已解压的扩展程序」。源码请选择 `extension/`。使用单独的扩展包时，选择解压后直接包含 `manifest.json` 的目录。
3. 打开或刷新一道知乎问题，在题头下的「知屿」入口选「看回答气泡」。滚动或展开回答，新加载的内容会加入当前问题。扩展图标也可以打开阅读器。

在能正常阅读的知乎页面上，扩展可以直接分析页面已加载的回答。如果页面要求登录、出现验证或一直未加载回答，可从扩展阅读器选择内置样本继续体验。扩展收藏保存在本浏览器资料目录的 `chrome.storage.local`，与网页版收藏分别保存。

Windows 上也可双击仓库根目录的 **打开知屿.cmd**，它会运行 `launch.ps1`。若已安装 Playwright Chromium，启动器会用独立资料目录打开知乎问题与扩展阅读器。其他环境可按上面的步骤手动加载。

### 方式三 · 连接本机知乎 CLI，读取其他问题的官方摘要

先按方式二加载扩展，再准备 Python 3.9+ 及已配置凭据的知乎开放平台 CLI。Python 服务只用标准库。以下命令在仓库根目录运行，示例路径请换成本机可执行文件的真实路径。[知乎数据开放平台](https://developer.zhihu.com/)

**Windows · PowerShell**

```powershell
$env:ZHIHU_CLI = 'C:\path\to\zhihu-cli.exe'
& $env:ZHIHU_CLI auth status
python -B bridge/server.py
```

**macOS / Linux**

```sh
export ZHIHU_CLI="/path/to/zhihu-cli"
"$ZHIHU_CLI" auth status
python3 -B bridge/server.py
```

在 `auth status` 确认凭据可用后启动服务，保持终端运行。桥接服务只监听 `127.0.0.1:18747`。在扩展阅读器输入一个知乎问题链接，或在已打开的问题里点「刷新回答」。知屿每次最多扫描接口返回的前 100 个位置。摘要是已读内容的下限，卡片会标出摘要预览并提供原文入口。环境变量参见 [.env.example](.env.example)。

有可用凭据、网络和额度时，桥接服务通过 CLI 获取回答摘要，并可调用知乎直答模型 `zhida-fast-1p5` 为新回答提炼流派、短主张与主题词。直答超时或没有返回完整分类时，桥接使用本地规则补充。CLI 或桥接不可用时，扩展仍可读取已展开的页面回答和三道快照。启用远程归类时，回答摘录会提交给知乎直答。个人收藏列表保存在浏览器。[知乎直答文档](https://developer.zhihu.com/docs?key=zhida)

## 扩展与 Web 共用的架构

```mermaid
flowchart TD
    page["知乎问题页"] --> dom["页面增量解析<br/>滚动、展开后的可见回答"]
    dom --> ext["Chrome / Edge 扩展 · Manifest V3"]
    cli["知乎开放平台 CLI<br/>问题回答与站内搜索"] --> bridge["本机 Python Bridge<br/>127.0.0.1:18747"]
    bridge -->|"通过 CLI 提交回答摘录"| ai["知乎直答 zhida-fast-1p5<br/>流派、短主张、主题词"]
    ai -->|"归类结果"| bridge
    bridge -->|"官方摘要及分析"| ext
    snapshots["三道真实知乎问题快照"] --> ext
    snapshots --> web["Web 静态阅读器 · GitHub Pages"]
    ext --> core["共用回答模型与交互<br/>流派筛选、跨题关联"]
    web --> core
    core --> bubbles["DOM 回答气泡"]
    core --> canvas["零依赖手写 Canvas 3D 透视引擎<br/>知识树与个人知识宇宙"]
    ext --> extensionStore["chrome.storage.local"]
    web --> webStore["localStorage"]
```

## 许可与内容出处

知屿的项目代码与自编文档采用 [MIT 许可证](LICENSE)。内置快照来自知乎开放平台，保留了原回答链接和来源字段。知乎原回答及其摘录的相关权利归原权利人。仓库中未收录允许站外再分发这些摘录的授权记录。

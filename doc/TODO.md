# 待办

跨 session 累积的非阻塞改进。功能 / 工程缺口在 [scaffolding.md](scaffolding.md) 末尾；这里只放**已识别但还没决定怎么改**的事项。

## 设计 / UI

- [ ] **整体视觉美化（vibe coding）**
  - 当前页面布局是"够用即可"水平，4 大 tab + 暗色都能跑但缺设计感
  - 包含：色板/字号/间距/按钮形态/边距节奏/icon set/微动效
  - 下次启动前**先和用户对齐风格方向**（极简 / 拟物 / 像素 / 报纸 / Material 3 / shadcn 风…），不要默认开干
  - 涉及文件：apps/desktop/src/renderer/src/**/*.tsx, index.css, Tailwind config

- [ ] tab 上加 "对局中 / 答题中" 的小圆点指示，提示某 tab 有进行中的状态
- [ ] 失误榜 / PV 在棋盘上用 ghostStone 显示（已有 ghosts 入参，没有联动）
- [ ] 棋谱信息侧栏在窄屏（< lg）下折叠为抽屉/弹窗
- [ ] 棋盘空角时减少 padding，让棋盘吃满可视区
- [ ] 错误提示统一组件（现在散落在 `<p class="text-red-600">`）

## 体验 / 功能

- [ ] 键盘快捷键：左右方向键切手、Space 暂停/播放、Esc 退出
- [ ] 棋盘 hover 预览（半透明己色虚影）
- [ ] 陪练终局后一键"送复盘"——把当前 SGF 跳到复盘页直接分析
- [ ] 出题做对后自动进入下一题
- [ ] 多语言（日 / 英）UI

## 工程

- [ ] electron-builder 配置 + 出双平台安装包
- [ ] macOS 真机过一遍
- [ ] 配置面板：KataGo backend / maxVisits / cache 路径
- [ ] 引擎崩溃自动重试
- [ ] 完整 e2e 测试（spectron/playwright）

## 推迟到第二期

（仅备忘，不在第一期做）

- 在线棋谱抓取（OGS / 野狐）
- 变化图（branches）导航与编辑
- LLM provider 抽象（DeepSeek 等）
- 个性化训练计划 / 进度跟踪
- 知识库 RAG

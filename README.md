# ccstatusline-zh-deepseek

**🎨 Claude Code CLI 高度可定制状态栏格式化工具 — 中文汉化 + DeepSeek / opencode 适配**

_在终端中显示模型信息、Git 分支、Token 用量及其他实时指标_

> **本仓库 = 中文汉化版 [ccstatusline-zh](https://github.com/huangguang1999/ccstatusline-zh) 的精简 fork ＋ DeepSeek 模型 / opencode 网关适配。**
> 血缘：`sirmalloc/ccstatusline`（英文原版）→ `huangguang1999/ccstatusline-zh`（中文汉化，本仓库基于其 **v2.2.37**）→ **本仓库**（叠加 DeepSeek / opencode 适配，并按本机配置精简为当前使用的 **18 个组件 + 2 个布局类型**）。
> 被精简掉的 85 个上游组件不再打包，旧配置里的残留条目在加载时自动剔除并合并相邻分隔符；需要时可从 git 历史恢复。改动逐条列在 [本 Fork 的改动](#-本-fork-的改动)。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/sdadz-luo/ccstatusline-zh-deepseek/blob/main/LICENSE)
[![Node.js Version](https://img.shields.io/node/v/ccstatusline.svg)](https://nodejs.org)

![Demo](https://raw.githubusercontent.com/sdadz-luo/ccstatusline-zh-deepseek/main/screenshots/demo.gif)

## 📚 目录

- [关于本项目](#-关于本项目)
- [本 Fork 的改动](#-本-fork-的改动)
- [DeepSeek 适配](#-deepseek-适配)
- [性能优化](#-性能优化)
- [功能特性](#-功能特性)
- [快速开始](#-快速开始)
- [Windows 支持](#-windows-支持)
- [使用方法](#-使用方法)
- [可用组件](#-可用组件)
- [配置界面（TUI）](#-配置界面tui)
- [API 文档](#-api-文档)
- [开发指南](#️-开发指南)
- [致谢](#-致谢)
- [许可证](#-许可证)

---

## 🌏 关于本项目

本仓库是 [ccstatusline-zh](https://github.com/huangguang1999/ccstatusline-zh)（中文汉化版）的一个 fork，基线为其 **v2.2.37**。

[ccstatusline](https://github.com/sirmalloc/ccstatusline) 是一个优秀的 Claude Code CLI 状态栏格式化工具，支持 80+ 种可定制组件、Powerline 主题、交互式 TUI 配置界面等丰富功能。上游汉化版在其基础上，将所有用户可见的英文文本替换为中文，包括：

本仓库相对上游汉化版的精简与适配范围：

- **保留组件（18 个）**：`model`、`thinking-effort`、`tokens-input`、`tokens-output`、`tokens-cached`、`tokens-total`、`cache-hit-rate`、`context-bar`、`session-cost`、`compaction-counter`、`git-origin-owner-repo`、`git-status`、`output-speed`、`skills`、`session-usage`、`weekly-usage`、`monthly-usage`、`reset-timer`，以及布局类型 `separator` / `flex-separator`。
- **移除组件（85 个）**：其余上游组件及其编辑器、测试、配套数据路径已删除；组件 type 登记在 `REMOVED_WIDGET_TYPES`，旧配置加载时自动剔除。
- **界面中文**：保留组件的名称 / 分类 / 描述 / 菜单 / 提示来自汉化版，并继续支持 Claude 官方式中文界面。
- **TUI 与通用渲染能力保留**：极简模式、模糊搜索组件选择器、Powerline 主题、自定义颜色、导入 / 导出配置等仍可用于保留的组件；组件编辑器拆到 `src/tui/editors/`，仅交互模式加载，状态栏渲染路径不再加载 Ink / React。
- **用量数据源**：Claude 官方 OAuth 与 opencode go 两套都保留。
内部标识符（如 settings.json 中的 widget type ID `"model"`、`"git-branch"` 等）保持英文不变，确保与上游版本的配置文件完全兼容。

除中文化外，本仓库针对 **DeepSeek 模型 + opencode 网关**做了 10 处适配，逐条列在下一节；其中与费用 / 用量 / 速度相关的 6 处原理写在 [DeepSeek 适配](#-deepseek-适配)。

### 与上游的差异

| 项目       | ccstatusline（英文原版） | ccstatusline-zh（汉化版） | 本仓库          |
| ---------- | ------------------------ | ------------------------- | --------------- |
| 界面语言   | 英文                     | 中文                      | 中文            |
| 配置兼容性 | —                        | ✅ 共用相同 settings.json | ✅ 同左         |
| 功能差异   | —                        | 与英文版一致              | 汉化版功能 + 10 处 DeepSeek / opencode 适配 |
| 同步版本   | 最新                     | v2.2.32                   | 已同步至 v2.2.37           |

三条仓库的关系：

```text
sirmalloc/ccstatusline            英文原版
      └─ huangguang1999/ccstatusline-zh      中文汉化（本仓库的 fork 来源，remote 名 upstream）
             └─ sdadz-luo/ccstatusline-zh-deepseek   本仓库（+ DeepSeek / opencode 适配）
```

---

## 🔧 本 Fork 的改动

相对汉化版 **v2.2.37**，本仓库在其之上叠加 15 处适配改动（上游增量以 squash 合入，下表「提交」列为各改动的原始提交）：

| #  | 改动                                                          | 提交      | 生效条件 |
| -- | ------------------------------------------------------------- | --------- | -------- |
| 1  | 会话费用按 DeepSeek 官方峰谷价**分时计价**（价格表可用 `deepseek-pricing.json` 外部覆盖） | `9b36be1` | 模型标识含 `deepseek` + `flash` |
| 2  | 代理把一次调用拆多条记录时，按 `message.id` **去重 token**，修正输入/输出/缓存虚高 | `9b36be1` | 始终生效（无 `message.id` 时行为不变） |
| 3  | **子代理用量汇总**进会话费用（`subagents/` 目录的记录不在主 transcript 里） | `9b36be1` | 始终生效 |
| 4  | 速度统计改用**分块末条时间戳**作区间终点，修正代理环境下速度虚高 | `bce02b3` | 一次调用被拆成多条记录时（单条记录时首=末，无差异） |
| 5  | 用量组件接入 **opencode go 数据源**，并新增「月用量」组件 | `e55d0fb` | `ANTHROPIC_BASE_URL` 含 `opencode.ai` |
| 6  | 用量百分比为整数时**不再补 `.0`** 小数位（避免暗示不存在的 0.1 分辨率） | `e9c0760` | 数据源给出整数时 |
| 7  | 构建前由 `scripts/clean-dist.ts` 清理 `dist`，再执行 `bun build`，**Windows 下可直接 `bun run build`** | `7099b1b` / 本次 | — |
| 8  | 组件总数 88 → 89（新增「月用量」的注册、清单与测试） | `e55d0fb` | — |
| 9  | 速度类组件的分母改为**解码时长**：请求起点 → 分块末条时间戳，再扣除首字延迟；无 `thinkingDurationMs` 的请求按 TTFT 中位数估算（窗口内优先，样本不足 2 个退回全会话） | `33dc49f` | 始终生效 |
| 10 | 下线「**输入速度**」与「**首字延迟 (TTFT)**」组件（组件总数 90 → 88）：二者的分母都是 transcript 无法提供的首 token 时刻 | `da21f17` | 旧配置里的这两项在加载时自动剔除，因此贴到一起的分隔符合并为一个 |
| 11 | 会话费用**波峰变红只对 DeepSeek 模型生效**，其他模型恒绿，不再被时段误导 | `fd3ef82` | 模型标识含 `deepseek` + `flash` |
| 12 | opencode 用量接口改打官方现推的 **`/inference/go` 前缀**，防旧前缀静默退役 | `15cc8a6` | `ANTHROPIC_BASE_URL` 含 `opencode.ai` |
| 13 | 状态栏渲染**缓存优先**：transcript 分析落盘缓存、usage 过期时后台刷新、git 命令并行预取 | `6979b45` | 始终生效 |
| 14 | **精简 fork**：只保留当前配置使用的 18 个组件，移除 85 个未用组件及只服务它们的数据路径；组件编辑器移出渲染路径（状态栏渲染不再加载 Ink / React）；修复刷新时缓存竞态 | `641edac` 等 | 始终生效 |
| 15 | **Zod 迁移到 `zod/mini`**：运行时 schema 改用函数式 Mini API，完整 Zod 分包约 683 KB → 约 82 KB | 本次 | 始终生效 |

第 1–5、9、11、12 处的原理、口径与已知限制见 [DeepSeek 适配](#-deepseek-适配)，第 13 处见 [性能优化](#-性能优化)。另外两处补充说明：

- **第 6 处**：opencode 的用量接口在服务端就 `Math.floor` 到整数（接口只返回 `status` / `percent` / `resetsAt` 三个字段，金额不进 JSON），再 `toFixed(1)` 只会补一个恒为 0 的小数位。Claude 官方源的 `utilization` 是真实小数，仍保留一位。
- **第 7 处**：原脚本为 `rm -rf dist/* ; bun build ...`，其中的通配符在 Windows 的 cmd/PowerShell 下不展开，构建会失败；现改由跨平台的 `scripts/clean-dist.ts` 递归清理 `dist`，避免旧文件哈希分包残留。

---

## 🐋 DeepSeek 适配

面向使用 DeepSeek 模型（含经第三方代理接入）的用户。以下各节都与费用 / 用量 / 速度口径相关（完整改动表见 [本 Fork 的改动](#-本-fork-的改动)）。各节都只在对应场景生效，Claude 官方模型下的表现与汉化版一致。

### 峰谷分时计价（会话费用组件）

上游的「会话费用」直接读取 Claude Code 传入的 `cost.total_cost_usd`，该字段在第三方代理下常缺失或不准，因此本 Fork 对 DeepSeek 模型改为按官方价格自行计算。

- **生效条件**：状态栏传入的模型标识同时包含 `deepseek` 与 `flash` 两个关键词（如 `deepseek-flash[1m]`、`deepseek-v4-flash`）。用双关键词而非精确匹配，是为了模型改名后仍能生效。
- **分时计价**：按 transcript 中每条 usage 记录的时间戳，把 token 分别归入波峰 / 波谷桶，再各按对应价格计算，避免跨时段刷新时费用整体跳变。
- **波峰时段**：北京时间（UTC+8）周一至周五 9:00–12:00、14:00–18:00，其余为波谷。判定按固定偏移换算、不读本机时区，机器不在东八区也与官方口径一致。
- **时段提示**：波峰时段该组件的默认颜色为红色，波谷为绿色；变红只对 DeepSeek 模型生效，其他模型恒为绿色。

内置价格表（美元 / 百万 token；官方以人民币计价，此处按 6.67 汇率折算）：

| 时段 | 输入（未命中缓存） | 输出 | 输入（命中缓存） |
| ---- | ------------------ | ---- | ---------------- |
| 波谷 | 0.15               | 0.60 | 0.003            |
| 波峰 | 0.30               | 1.20 | 0.006            |

缓存写入（`cache_creation`）官方无独立价格，按输入价计费。

官方调价频繁，可在 `~/.config/ccstatusline/deepseek-pricing.json`（Windows 下为 `%USERPROFILE%\.config\ccstatusline\deepseek-pricing.json`，与 settings.json 同目录）写一份覆盖表，无需改源码重新构建。只需写要改的字段，其余沿用默认值：

```json
{
  "peak": { "input": 0.3, "output": 1.2, "cacheRead": 0.006 },
  "offPeak": { "input": 0.15, "output": 0.6, "cacheRead": 0.003 }
}
```

文件缺失或格式不合规时静默回退到内置默认值。

> 已知限制：法定节假日未做识别，仅按周末跳过，节假日落在工作日时会按波峰价计算。波峰变红只对 DeepSeek 模型生效，其他模型（含官方 cost 上报路径）默认恒为绿色。

### 代理 token 去重

部分第三方代理会把同一次 API 调用拆成 thinking / text / tool_use 等多条分块记录写入 transcript，且每条都携带完整的 usage。上游逐条累加，会让输入、输出、缓存 token 虚高数倍。本 Fork 改为按 `message.id` 去重后再累加；输出速度组件也按 `message.id` 把一次调用只计作一个请求。

### 速度口径（末块终点 + 扣除首字延迟）

速度组件的分母是「上一条 user / tool_result 记录 → 该次调用某条分块记录」的区间并按并集合并。上游取该消息**首块**的时间戳，但代理的分块记录是在各内容块（thinking / text / tool_use）完成时逐条落盘的，首块远早于响应结束，末块之后才是真正的生成终点——末尾常是大段 tool_use 的 JSON。沿用首块时间戳会把这段生成时间漏出分母，使速度虚高。

本 Fork 改为取该消息**末块**时间戳作区间终点。同一 transcript 实测：会话平均输出速度由 172.0 t/s 修正为 145.2 t/s（约 −16%），单回合最大偏差 2.5 倍（大段 tool_use 的回合）。

分母的起点仍是「上一条 user / tool_result 记录」，区间包含请求在途、代理排队与首 token 等待。DeepSeek 代理下这段等待很长：本机实测 **TTFT 中位数 4.3–4.9 s**，而单次解码中位数只有 1.6 s——直接端到端计算会把 160 t/s 的解码速度稀释到 40–50 t/s，60 秒窗口下甚至只剩 20 t/s。因此本 Fork 扣除 TTFT：

- **可反推的请求**（约六成）：首块是 thinking 块时，CLI 会在同一行附 `thinkingDurationMs`，于是 `TTFT = 首块落盘时间 − 请求起点 − thinkingDurationMs`。
- **其余请求**：用同窗口（样本 ≥2）或全会话的 TTFT 中位数估算扣减，估算值最多占区间的 80%，避免短请求被整个扣没；扣减后无剩余时间的请求不计入分子分母。

扣除后，单个请求的解码速度与 DeepSeek Harness（DSH）的 `completedTime − firstTokenTime` 口径一致：同一 transcript 实测 164–209 t/s（DSH 约 180）。窗口平均值仍会被 TTFT 十几秒的长排队请求拉低，这是真实状态，不是算法偏差。

> 已知限制：transcript 中 `output_tokens_details.thinking_tokens` 恒为 0，推理 token 可能未计入分子，思考占比高的请求读数偏低；`thinkingDurationMs` 缺失时只能估算。DSH 直连 API 且持有真实首 token 时间戳，不受这两点影响。

### 子代理用量汇总

Task 工具派生的子代理，其记录位于 `subagents/` 目录下，不在主 transcript 里，上游的会话费用因此会低估。本 Fork 额外汇总本次会话所有子代理的 token 用量并计入费用。

### opencode 用量数据源（套餐额度组件）

上游的「会话用量 / 周用量 / 重置计时」等组件只认 Claude 的 OAuth 订阅凭据（`~/.claude/.credentials.json` 的 `claudeAiOauth`），再打 `api.anthropic.com/api/oauth/usage`。用第三方中转 key 接入时该凭据不存在，这几个组件会一直显示 `[无凭证]`。

本 Fork 增加了一条数据源：当 `ANTHROPIC_BASE_URL` 指向 `opencode.ai` 时，改打 opencode 自己的用量接口。

- **接口**：`GET https://opencode.ai/inference/go/v1/usage`，`Authorization: Bearer <key>`，返回 `usage.{rolling,weekly,monthly}`，每项含 `status`、`percent`、`resetsAt`（2026-11-19 实测与旧前缀 `/zen/go/v1/usage` 数据同构；官方文档现只提新前缀，本仓库打新前缀防旧前缀静默退役）。
- **窗口映射**：`rolling` → 会话用量（5 小时）、`weekly` → 周用量、`monthly` → 月用量（本 Fork 新增的组件）。重置计时组件随之改用接口给出的重置时刻，不再依赖本地 transcript 推算。
- **`percent` 是「已用」百分比**：opencode 的额度按模型折算成美元、分三个滚动窗口（5 小时 = 月额度 20%、周 = 50%、月 = 100%，见 [opencode go 文档](https://opencode.ai/docs/go/)）。按 opencode 内的记账价目换算本地 transcript 消耗后，滚动与周两个窗口各自反解出的月额度互相吻合（$128.7 与 $125.2）；若按「剩余」解释则解得 $6.77 与 $3.87，自相矛盾。
- **凭据解析顺序**：`ANTHROPIC_API_KEY`（Claude Code 当前调网关用的 key）→ `OPENCODE_API_KEY` → settings.json 的 env 段 → `~/.local/share/opencode/auth.json` 的 `opencode` 条目。状态栏由 Claude Code 派生，`ANTHROPIC_API_KEY` 必然可用，故排在最前；`OPENCODE_API_KEY` 可能是别处留下的旧 key（实测有一把被服务端判为 `api_key_expired`），只在缺少前者时才用。auth.json 的 `opencode-go` 条目不直接读取——Claude Code 环境变量里的 key 通常就来自它。
- **按源隔离缓存**：缓存文件额外记录数据源，切换 Claude / opencode 时立即失效，不会串用另一侧的数值。

> 已知限制：`percent` 是整数粒度，月额度 1% 约合 $1.26，轻量使用时会长时间停在同一个数字。
>
> 与 opencode 控制台（工作区的 Go 页面）对比时，本组件可能低 1 个百分点——**这是 opencode 自身两个入口的取整口径不同，不是取数错误**：接口侧在 `packages/console/core/src/subscription.ts` 的 `analyzeRollingUsage` / `analyzeWeeklyUsage` / `analyzeMonthlyUsage` 里统一用 `Math.floor(usage / limit * 100)` 向下取整，且 `packages/console/app/src/routes/zen/go/v1/usage.ts` 的 `formatUsage()` 只输出 `status`、`percent`、`resetsAt` 三个字段，**金额不进 JSON**；控制台页面则走登录态的 `"use server"` 查询（`packages/console/app/src/routes/workspace/[id]/go/lite-section.tsx`）直读数据库里的微美分金额，在 `lib/lite-usage.ts` 里用 `Math.round(usage / limit * 1000) / 10`（0.1 精度四舍五入）算。真值落在 6.95%~7.00% 时，控制台显示 7% 而接口只能给 6%。小数位在服务端 `Math.floor` 那一刻就已丢失，本 Fork 无法恢复。
>
> 基于此，用量百分比组件对整数**不再补 `.0`**——显示 `7%` 而非 `7.0%`，以免暗示并不存在的 0.1 分辨率；换回 Claude 官方源时 `utilization` 是货真价实的小数，仍保留一位。

---

## ⚡ 性能优化

状态栏每次刷新都由 Claude Code 新起一个进程，耗时集中在进程启动、transcript 解析与网络等待。本 Fork 做了以下缓存、调度与体积优化，对保留组件的行为透明：

- **精简组件与编辑器拆包**：只保留 18 个组件，且把组件编辑器移到 `src/tui/editors/`（仅 TUI 交互模式按需加载）。状态栏主渲染路径静态 JS 从约 **2.42 MB** 降到约 **0.62 MB**（入口 50 KB → 26 KB，核心分包 1.69 MB → 0.51 MB；Ink / React 只在 TUI 分包加载）。
- **Zod 迁移到 `zod/mini`**：所有运行时 schema 改用函数式 Mini API，原来的 Zod 完整分包约 683 KB 降到约 82 KB，校验行为由现有配置/状态解析测试覆盖。
- **transcript 分析落盘缓存**：按 transcript 的路径、大小与修改时间（含其引用的子代理文件）缓存分析结果，文件未变化时直接复用，空闲刷新省约 95ms；agentId 收集并入主扫描，子代理统计不再二次全量扫主文件；扫描失败不落盘并回退上次成功分析，缓存按扫描前快照写入，避免刷新竞态显示默认值。
- **usage 缓存过期时后台刷新**：缓存超过 180 秒后先返回旧值，由 detached 进程刷新，避免过期那一刻的同步网络等待（本机实测约 820ms）；数据最多滞后一个刷新周期；缓存文件用临时文件 + rename 原子替换，避免读到半截 JSON 显示超时占位。
- **git 命令并行预取**：状态栏所需的 `rev-parse` / `status` / `remote get-url` 在渲染前并行预热，git 缓存冷启动由约 489ms 降至 401ms。
- **测试与开发开销**：全量测试由约 250 秒降至约 55 秒（用例数 4537 → 2389，仍保留保留路径的回归覆盖）。

本机（Windows 11 + Node v26.15.0，已配置 `NODE_COMPILE_CACHE`）实测状态栏单次渲染中位耗时：精简前约 **215ms** → 精简后约 **182ms**。

> 缓存位置：`~/.cache/ccstatusline/transcript-cache/`，可随时删除，下次渲染自动重建。硬件与环境差异较大；Node 端可另设环境变量 `NODE_COMPILE_CACHE` 指向可写目录，进一步省约 25–30ms 冷启动时间。

---

## ✨ 功能特性

- **18 种常用组件** — 模型、思考力度、Token 用量、缓存命中率、上下文进度条、会话费用、压缩计数、Git 状态 / Origin、输出速度、技能、时段 / 周 / 月用量、重置计时等（布局另有分隔符 / 弹性分隔符）
- **交互式 TUI 配置** — 运行构建产物的 `setup` 子命令启动可视化配置界面
- **Powerline 风格** — 内置多款 Powerline 主题，支持自定义分隔符，支持主题色跨行延续
- **极简模式** — 一键让所有组件切换到"无标签"模式，状态栏更精简
- **模糊搜索组件** — 添加组件时支持子串 / 首字母 / 模糊匹配，带实时高亮
- **多行布局** — 支持多行状态栏配置
- **实时预览** — 配置时即时预览效果
- **自定义颜色** — 每个组件支持独立的前景色和背景色设置
- **可点击链接** — Git Origin 组件支持 OSC8 仓库链接
- **DeepSeek / opencode 适配** — 会话费用按官方峰谷价分时计价（价格表可外部覆盖）、代理 token 去重、速度口径修正（末块终点 + 扣除首字延迟、缺失时中位数估算）、子代理用量汇总、Claude 官方 / opencode 双用量数据源（含月用量组件），详见 [本 Fork 的改动](#-本-fork-的改动)
- **跨平台** — 支持 macOS、Linux、Windows

---

## 🚀 快速开始

### 先分清两个包

| 来源                                           | 是什么                      | 含本仓库的适配 |
| ---------------------------------------------- | --------------------------- | -------------- |
| npm 上的 `ccstatusline-zh`                     | 上游汉化版（当前 2.2.32）   | ❌ 不含        |
| 本仓库源码构建出的 `dist/ccstatusline.js`      | 汉化版 + DeepSeek / opencode 适配 | ✅             |

本仓库**未改包名、也未发布到 npm**，`npm install -g ccstatusline-zh` 装到的是上游汉化版（不含任何 DeepSeek / opencode 适配）。要用本仓库的适配，只能从本仓库构建。

### 从本仓库构建安装

```bash
git clone https://github.com/sdadz-luo/ccstatusline-zh-deepseek.git
cd ccstatusline-zh-deepseek

bun install      # 需要 Bun：ink@6.2.0 的补丁走 Bun 的 patchedDependencies，npm / pnpm 不会打上
bun run build    # 产出 dist/（入口 + 分包，约 2.8 MB，Node 14+ 可运行）
```

把产物放到一个固定目录即可，不必装成全局命令：

```bash
# macOS / Linux
mkdir -p ~/.claude/tools/ccstatusline-zh-deepseek
cp -r dist package.json README.md LICENSE ~/.claude/tools/ccstatusline-zh-deepseek/
```

```powershell
# Windows（PowerShell）
$dst = "$env:USERPROFILE\.claude\tools\ccstatusline-zh-deepseek"
New-Item -ItemType Directory -Force $dst | Out-Null
Copy-Item dist, package.json, README.md, LICENSE -Recurse -Destination $dst
```

### 配置 Claude Code

编辑 `~/.claude/settings.json`（Windows：`%USERPROFILE%\.claude\settings.json`），把 `statusLine.command` 指向构建产物的绝对路径：

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"/home/you/.claude/tools/ccstatusline-zh-deepseek/dist/ccstatusline.js\"",
    "padding": 0,
    "refreshInterval": 10
  }
}
```

Windows 下路径写成 `node "C:\\Users\\you\\.claude\\tools\\ccstatusline-zh-deepseek\\dist\\ccstatusline.js"`（或用正斜杠 `C:/Users/you/...`）。

> ⚠️ **TUI 的「安装到 Claude Code」对本仓库不适用**：它写入的 `npx -y ccstatusline-zh@latest` / `bunx -y ccstatusline-zh@latest` / `ccstatusline-zh` 三者拉的都是 npm 上的上游汉化版。自管理部署请照上面手写 `command`，不要用 TUI 的安装 / 管理安装 / 检查更新菜单。

> `refreshInterval` 仅在 Claude Code ≥ 2.1.97 时生效，范围为 `1-60` 秒，留空则不写入该字段。

### 启动配置界面

```bash
node "/home/you/.claude/tools/ccstatusline-zh-deepseek/dist/ccstatusline.js" setup
```

在源码目录里也可以直接 `bun run start setup`。界面内可以：

- 添加、删除、重新排列组件
- 设置颜色和样式
- 选择 Powerline 主题
- 实时预览状态栏效果

### 换到另一台电脑：仓库之外还要准备什么

本仓库只有代码。**状态栏显示成什么样，取决于仓库之外的四份本机配置**，换机时要一并搬，否则「装好了但和原来不一样」：

| 位置                                                                     | 作用                          | 不搬会怎样 |
| ------------------------------------------------------------------------ | ----------------------------- | ---------- |
| `~/.config/ccstatusline/settings.json`（Windows `%USERPROFILE%\.config\ccstatusline\settings.json`） | 状态栏布局：组件清单、颜色、分隔符、flex 模式 | 首次运行会写入一份默认布局，内容与原来不同（TUI 里可以「导出 / 导入配置」搬运） |
| 同目录的 `deepseek-pricing.json`（可选）                                  | DeepSeek 价格覆盖表           | 用内置默认价，一般够用 |
| `~/.claude/settings.json` 的 `env` 段                                     | `ANTHROPIC_BASE_URL`、`ANTHROPIC_API_KEY`、`ANTHROPIC_DEFAULT_*_MODEL` 等 | 用量组件取不到数；模型标识不再含 `deepseek` / `flash` 时适配不生效 |
| 环境变量 `ANTHROPIC_API_KEY`（或 `OPENCODE_API_KEY`）、`~/.local/share/opencode/auth.json` | opencode 用量接口的凭据（走 opencode 网关时需要） | 用量类组件显示「无凭证」 |

三条容易误判成 bug 的边界：

- **峰谷计价**只在模型标识同时含 `deepseek` 与 `flash` 时生效（如 `deepseek-flash[1m]`）；换成别的模型名，会话费用会回落到上游口径（读 Claude Code 传入的 `cost.total_cost_usd`）。
- **opencode 用量源**只在 `ANTHROPIC_BASE_URL` 含 `opencode.ai` 时启用；没配这个变量时，用量组件会去打 Claude 的 OAuth 用量接口，通常显示「无凭证」。
- **Windows 下不按宽度排版**：终端宽度探测返回空（上游行为），不截断、弹性分隔符也不展开，详见 [Windows 支持](#-windows-支持)。

---

## 🪟 Windows 支持

完整支持 Windows。安装走[从本仓库构建](#从本仓库构建安装)，Claude Code 的配置路径为 `%USERPROFILE%\.claude\settings.json`。

Windows 上要注意两点（都用本机实测过）：

- **构建**：`bun run build` 可直接跑（由 `scripts/clean-dist.ts` 清理 `dist`，不依赖 shell 通配符）。
- **宽度**：终端宽度探测返回空（上游行为），状态栏不按宽度截断、弹性分隔符不展开。实测同一份配置：不设变量时输出 `模型: Opus 4.6 | 费用: $0.01`，加 `CCSTATUSLINE_WIDTH=120` 后中间被填充到 80 列。需要宽度排版就在 `command` 前加 `CCSTATUSLINE_WIDTH=<列数>`。

---

## 📖 使用方法

### 基本用法

配置好 `statusLine` 后，Claude Code 每次刷新状态都会运行该命令，并把状态数据通过 stdin 以 JSON 格式传入。

### 手动测试

```bash
cat scripts/payload.example.json | node "/home/you/.claude/tools/ccstatusline-zh-deepseek/dist/ccstatusline.js"
```

### 自定义配置文件路径

```bash
node "/home/you/.claude/tools/ccstatusline-zh-deepseek/dist/ccstatusline.js" --config /path/to/custom-settings.json
```

### 命令行参数

| 参数              | 说明                    |
| ----------------- | ----------------------- |
| `setup`           | 启动交互式 TUI 配置界面 |
| `--config <path>` | 指定自定义配置文件路径  |
| `--version`       | 显示版本号              |

---

## 🧩 可用组件

本 Fork 只保留当前配置使用的 18 个组件（其余上游组件已删除，见 [关于本项目](#-关于本项目)）：

| 分类 | 组件 | type | 说明 |
| --- | --- | --- | --- |
| 核心 | 模型 | `model` | 显示当前模型名称 |
| 核心 | 思考力度 | `thinking-effort` | 显示当前思考力度等级 |
| Token | 输入 Token | `tokens-input` | 输入 Token 数量 |
| Token | 输出 Token | `tokens-output` | 输出 Token 数量 |
| Token | 缓存 Token | `tokens-cached` | 缓存读取 + 写入 Token 数量 |
| Token | 总 Token | `tokens-total` | Token 合计 |
| 缓存 | 缓存命中率 | `cache-hit-rate` | 缓存读取 / 总输入（支持轮次 / 会话范围） |
| Token 速度 | 输出速度 | `output-speed` | 解码速度（扣除首字延迟，tok/s） |
| 上下文 | 上下文进度条 | `context-bar` | 以进度条显示上下文用量 |
| 会话 | 会话费用 | `session-cost` | 会话预估费用（DeepSeek 分时计价，含子代理） |
| 会话 | 压缩计数 | `compaction-counter` | 上下文压缩次数 / Token 回收 |
| Git | Git 状态 | `git-status` | + 暂存 / * 未暂存 / ? 未跟踪 / ! 冲突 |
| Git | Git Origin 所有者/仓库 | `git-origin-owner-repo` | origin 的 owner/repo，可点击链接 |
| 会话 | 技能 | `skills` | Hook 记录的技能调用 |
| 用量 | 时段用量 | `session-usage` | 5 小时窗口已用百分比 |
| 用量 | 周用量 | `weekly-usage` | 每周已用百分比 |
| 用量 | 月用量 | `monthly-usage` | 每月已用百分比（opencode go 数据源） |
| 用量 | 时段重置计时 | `reset-timer` | 5 小时窗口剩余时间 |
| 布局 | 分隔符 / 弹性分隔符 | `separator` / `flex-separator` | 固定分隔 / 填充剩余宽度 |

---

## 🖥️ 配置界面（TUI）

运行 `node "<产物路径>/dist/ccstatusline.js" setup` 打开交互式配置界面（源码目录里用 `bun run start setup`）。

### 主菜单功能

- **编辑状态栏** — 添加、删除、移动、配置组件
- **Powerline 设置** — 选择主题和自定义分隔符
- **全局样式覆盖** — 设置全局颜色、样式及默认内边距方向
- **终端选项** — 配置终端宽度和颜色级别
- **配置状态行** — 配置 Claude Code 状态行刷新间隔（Claude Code ≥ 2.1.97）
- **导出配置** — 将当前配置保存为 JSON 文件，用于备份或分享（换机搬布局用这个）
- **导入配置** — 从 JSON 文件加载配置并预览替换或合并后的差异
- **安装到 Claude Code** — 选择自动更新 / 固定全局安装两种方式（⚠️ 本仓库不适用，见[上文说明](#配置-claude-code)）
- **管理安装** — 已固定安装时可检查 npm 更新、运行全局更新命令、卸载（⚠️ 同上，指向的是 npm 上的汉化版）
- **检查更新** — 查询 npm 仓库最新版本并对比当前版本（⚠️ 同上）

### 快捷键

| 按键    | 功能      |
| ------- | --------- |
| `↑` `↓` | 导航      |
| `Enter` | 选择/确认 |
| `a`     | 添加组件  |
| `d`     | 删除组件  |
| `e`     | 编辑组件  |
| `w`     | 组件选项  |
| `/`     | 搜索      |
| `q`     | 退出      |

---

## 📡 API 文档

详细的 API 文档和 JSON Payload 格式说明请参考上游项目：

👉 [ccstatusline API Documentation](https://github.com/sirmalloc/ccstatusline#-api-documentation)

---

## 🛠️ 开发指南

### 环境要求

- [Bun](https://bun.sh/) >= 1.0 —— 安装依赖、构建、测试都走 Bun；`patchedDependencies` 里的 ink@6.2.0 补丁也只有 Bun 会应用
- Node.js >= 14.0.0 —— 运行构建产物

### 本地开发

```bash
# 克隆仓库
git clone https://github.com/sdadz-luo/ccstatusline-zh-deepseek.git
cd ccstatusline-zh-deepseek

# 安装依赖
bun install

# 运行示例
bun run example

# 启动 TUI
bun run start setup

# 构建（产出 dist/ccstatusline.js，并替换版本占位符）
bun run build

# 类型检查 + ESLint（--max-warnings=0）
bun run lint

# 测试
bun test
```

### 换机可复现性（实测）

在一台机器上全新 `git clone` 后逐条验证过（Windows 11 + Bun 1.3.14 + Node 26.3.0）：

| 步骤                     | 结果                                                                              |
| ------------------------ | --------------------------------------------------------------------------------- |
| `bun install`            | ✅ 572 个包，约 1 分钟（含 ink 补丁）                                             |
| `bun run build`          | ✅ 产出 `dist/`（约 2.8 MB；入口 `ccstatusline.js` 约 25 KB），版本占位符被替换为 package.json 的版本 |
| `node dist/ccstatusline.js`（管道喂 `scripts/payload.example.json`） | ✅ 正常渲染中文状态栏，无配置时写入一份默认 settings.json |
| `bun run lint`           | ✅ 通过                                                                           |
| `bun test`               | ⚠️ 2389 项中 2358 通过、22 跳过、9 项失败（均为 Windows 环境既有基线失败） |

9 项失败均在 Windows 环境上由符号链接权限（EPERM）、目录权限位（0o700 断言）、盘符路径差异或只读文件错误码（EACCES vs EPERM）导致，与组件精简无关；CI 只在 `ubuntu-latest` 上运行，不受影响。

> 构建产物与构建机器的路径无关：同一份源码在两台不同目录下构建，产物只在内嵌的 `__dirname` 字符串上不同；该字符串仅用于开发模式（版本占位符未被替换时）的兜底，发布产物用不到。

### 本 fork 新增 / 改动的文件

| 文件                              | 说明                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| `src/utils/deepseek-pricing.ts`   | 峰谷价格表、`deepseek-pricing.json` 覆盖读取、波峰时段判定   |
| `src/utils/opencode-usage.ts`     | opencode go 用量接口：凭据解析（优先 Claude Code 当前 key）、响应解析、窗口映射 |
| `src/utils/jsonl-metrics.ts`      | 按 `message.id` 去重、速度区间取分块末条时间戳、TTFT 反推与中位数估算、子代理汇总、峰谷分桶 |
| `src/utils/speed-metrics.ts`      | 速度口径：解码时长分母与格式化                               |
| `src/utils/usage-fetch.ts`        | 用量数据源分派（Claude / opencode）与按源隔离的缓存          |
| `src/widgets/MonthlyUsage.ts`     | 新增「月用量」组件                                           |
| `src/widgets/shared/usage-display.ts` | `formatUsagePercent()`：整数百分比不补 `.0`              |
| `src/widgets/SessionCost.ts`      | 会话费用：DeepSeek 模型按峰谷价分时计价                      |

### 项目结构

```text
src/
├── ccstatusline.ts          # 入口文件
├── widgets/                 # 组件目录（18 个组件）
│   ├── Model.ts
│   ├── GitStatus.ts
│   ├── TokensInput.ts
│   ├── shared/              # 渲染共享工具（无 React 依赖）
│   └── ...
├── tui/                     # TUI 配置界面（按需加载，含 Ink / React）
│   ├── App.tsx
│   ├── editors/             # 组件编辑器组件
│   ├── widget-editors.tsx   # 组件 type → 编辑器注册表
│   └── components/          # 界面组件
├── utils/                   # 工具函数
└── types/                   # 类型定义
```

---

## 🙏 致谢

- [ccstatusline](https://github.com/sirmalloc/ccstatusline) — 原始项目，由 [sirmalloc](https://github.com/sirmalloc) 开发维护
- [ccstatusline-zh](https://github.com/huangguang1999/ccstatusline-zh) — 中文汉化版，本仓库直接基于它，界面中文与绝大多数功能均出自该项目
- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) — Anthropic 的 CLI 编码助手
- [Ink](https://github.com/vadimdemedes/ink) — React 终端渲染框架

---

## 📄 许可证

本项目遵循 [MIT 许可证](LICENSE)，与上游项目保持一致。

---

<div align="center">

**如果这个汉化版对你有帮助，欢迎 ⭐ Star 原项目！**

[英文原版](https://github.com/sirmalloc/ccstatusline) · [汉化版](https://github.com/huangguang1999/ccstatusline-zh) · [本仓库问题反馈](https://github.com/sdadz-luo/ccstatusline-zh-deepseek/issues)

</div>

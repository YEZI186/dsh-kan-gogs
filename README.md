# dsh-kan-gogs · Gogs 项目进度

DeepSeek Harness 的持久插件：只读跟踪 Gogs 上的 ERP 三仓库（`erp-docs` / `erp-server` / `erp-web`），解析 `TODOLIST.md`，把项目情况汇总成一块面板。

零依赖、零构建：Host 半侧只 import `node:` 内置模块并调用本机 `git`；Client 半侧是手写的 `__ModuleLoader__` bundle。

## 当前状态

**P0（只读总览）、P1（任务看板 + 时间线）与 P3（任务编辑写回）已完成，版本 0.5.0**：

- 侧栏主导航「更多」上方的「项目进度」入口（里程碑图标；收起时只显示图标）→ 浮层面板
- 面板深浅色跟随 DSH 主题（使用 `--dsw-alias-*` 令牌，不自己判断明暗）
- 总览：任务完成率、三仓库提交/文件/行数、阶段进度、TODOLIST 分布、对账提示、最近活动
- 任务看板：六阶段泳道、状态与对账徽章、搜索 / 只看滞后；点卡片预览任务并可编辑
- 开发视图：点工具条「开发（三人三列）」，按三条工作线分三列；同一工作线的子任务合并成一张主卡片，卡头给子任务数量与完成进度，点开才列出子任务
- 任务编辑：状态 / 负责人 / 完成日期 / 说明，保存前看 diff，写回 TODOLIST.md（防并发、留备份、不自动 commit）
- 时间线：近 30 天三仓库提交按日聚合，可按仓库过滤、按标题/作者搜索
- 甘特图为占位，P2 接入

## 数据源原则

1. **不碰工作副本**：统计走 `plugin-data/dsh-kan-gogs/repos/*.git` 的 bare 镜像；工作副本只读「未提交改动」。
2. **显式跟踪分支**：`erp-server` / `erp-web` 的真实开发在 `develop/ERP-270111`，`main` 只是空骨架；只读默认分支会得出错误结论。
3. **零 token 可跑**：Gogs 匿名 `git clone` 可用；API 的 commits/issues 需要 token，P0 不依赖。
4. **默认只读，编辑需确认**：统计与对账不写仓库；任务编辑在 diff 预览确认后只改 `TODOLIST.md` 单文件，不自动 `git commit`。
5. **代码行数只算源码**：统计跳过 Markdown、测试样例、`poc/` 与 `docs/` 目录，文件数仍按仓库全部文件算。

## 安装

直接从 GitHub 安装：

```sh
dsh plugin --profile desktop add "github:YEZI186/dsh-kan-gogs#main"
```

装完重启 DSH Desktop，侧栏主导航的「更多」上方出现「项目进度」入口；侧栏收起时只显示里程碑图标。

首次使用需在面板里填写自己的仓库地址与 TODOLIST 路径——默认配置是占位示例，不含任何真实地址。

> 也可用 `dsh plugin --profile desktop remove dsh-kan-gogs` 卸载。

## 开发与热加载

改代码时改用 `link:` 指向本地仓库，改完再用 git 安装替换：

```sh
dsh plugin --profile desktop add "link:/path/to/dsh-kan-gogs"
```

`link:` 安装的插件，Host 代码默认不会热加载：base 组合包把 `hmr` 的 `root` 设为空数组，只热载 profile 配置，不监听源码。把插件目录加入监听即可：

```yaml
- id: hmr
  config:
    root:
      - /path/to/dsh-kan-gogs
```

这段写进 profile 的 `cordis.patch.yml`（本项目已写入本机 desktop profile，备份为 `cordis.patch.yml.bak-20261127-hmr`）。

生效范围与注意事项：

- `lib/*.js` 改动由 HMR 自动替换，约 2 秒后生效，**无需重启 DSH**。
- `lib/client.js` 改动由内置 `client-hmr` 轮询重建并推送到已打开页面；React 局部状态会重置，会话与工作区状态保留。
- 首次安装、或改 `package.json` 的依赖/入口结构时，仍需重启一次（bundle 列表变化不在 HMR 范围）。
- 验证：`curl http://127.0.0.1:<port>/plugins/dsh-kan-gogs/health` 看版本；`/state` 看数据结构。

## 界面

| 区域 | 内容 |
|---|---|
| 入口 | 侧栏主导航「更多」上方；套用宿主面板行样式，收起时只留里程碑图标；点击开出浮层，不顶替当前会话 |
| 指标卡 | 任务完成率、主分支提交、代码行数、文档数、最近活动、对账滞后 |
| 阶段 | 六个阶段的当前状态（读《开发周期与阶段划分》） |
| 仓库 | 每仓库的主分支、提交、文件、行数、最近提交、本地未提交改动、分支列表 |
| TODOLIST | 五态分布条与计数（未开始 / 进行中 / 阻塞 / 已完成 / 暂缓） |
| 对账提示 | 「未开始但有代码提交」的任务，附提交哈希、日期、标题；仅文档有进展的另列「待核对」 |
| 最近活动 | 三仓库合并后的提交流 |
| 任务看板 | 六个阶段泳道 + 任务卡片（状态、对账、负责人、证据数），点击展开抽屉：预览、编辑、看提交证据 |
| 开发视图 | 工具条「开发（三人三列）」chip：按 `###` 工作线分三列，子任务合并到主卡片，卡头显示 `已完成/总数` 与进度条 |
| 任务编辑 | 抽屉内改状态 / 负责人 / 完成日期 / 说明 → 保存显示行级 diff → 确认写入 TODOLIST.md |
| 时间线 | 按日聚合的提交流，支持仓库过滤与关键词搜索 |

## 对账口径

- **滞后**：TODOLIST 写「未开始」，但 `erp-server` / `erp-web` 有提交命中任务关键词 → 建议核对后改为进行中/已完成。
- **待核对**：只有 `erp-docs` 的文档提交命中 → 可能只是文档先行，不直接判为开工。
- **空转**：TODOLIST 写「进行中」，但 14 天内没有代码提交。
- **待证**：TODOLIST 写「已完成」，但没有任何提交证据。
- **无证据**：未开始且无任何提交。

关键词来自任务名 + 少量人工同义词（骨架、审计、权限、字典、参数、schema 等）；每条提示都带原始提交，便于人工复核。对账是提示，不是判决。

## 任务编辑与写回

- 可编辑：状态、负责人、完成日期、说明；任务名不可改（行定位与对账依赖它）。
- 流程：`/task/preview` 算出行级 diff → 抽屉里确认 → `/task/apply` 带文件哈希写入。
- 并发保护：预览后文件被外部改动，哈希不匹配会拒绝写入，提示刷新重试。
- 备份：写入前复制到 `~/.dsh/plugin-data/dsh-kan-gogs/backups/TODOLIST.md.<时间戳>.bak`。
- 只改目标行、只换点名的单元格；不自动 `git commit`。
- 说明含 `|` 或换行会被拒绝；状态改为「已完成」且完成日期为空时自动按今天填写。

## Host 路由

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/plugins/dsh-kan-gogs/health` | 健康检查 |
| GET | `/plugins/dsh-kan-gogs/state?force=1` | 汇总视图（30 秒缓存） |
| POST | `/plugins/dsh-kan-gogs/refresh` | 强制 `git fetch` + 重算 |
| POST | `/plugins/dsh-kan-gogs/task/preview` | 任务改动预览：diff、文件哈希、告警 |
| POST | `/plugins/dsh-kan-gogs/task/apply` | 校验哈希后写回 TODOLIST.md，留备份 |
| GET | `/plugins/dsh-kan-gogs/config` | 读取配置（token 掩码） |
| POST | `/plugins/dsh-kan-gogs/config` | 保存配置 |

## 验证

```sh
node tools/verify.mjs         # 解析 / 对账 / 真实三仓库采集
node tools/verify-client.mjs  # 客户端 bundle 格式与插槽注册
node tools/verify-host.mjs    # 6 条 Host 路由注册与清理
node tools/verify-write.mjs   # 任务预览 / 写回 / 并发拒绝（临时目录，不碰真实仓库）
```

`verify.mjs` 首次运行会在 `~/.dsh/plugin-data/dsh-kan-gogs/repos/` 下克隆三个 bare 镜像（只读），之后复用。

## 目录

```
lib/config.js     配置与数据目录
lib/git.js        bare 镜像、分支、提交、行数、本地状态
lib/todolist.js   TODOLIST 与阶段文档解析
lib/reconcile.js  任务 ↔ 提交对账
lib/state.js      汇总视图
lib/index.js      Host 路由
lib/client.js     Web bundle（侧栏入口 + 面板）
tools/verify.mjs  离线自检
tools/verify-client.mjs  客户端冒烟
tools/verify-host.mjs    Host 路由冒烟
tools/verify-write.mjs   任务写回自检（临时目录）
```
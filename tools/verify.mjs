/**
 * P0 离线自检：不依赖 DSH Host，直接跑解析与 git 采集。
 *
 * 用法：node tools/verify.mjs
 */

import assert from "node:assert/strict";
import { parseTodolist, parseStages, normalizeStatus } from "../lib/todolist.js";
import { reconcile } from "../lib/reconcile.js";
import { loadConfig } from "../lib/config.js";

let passed = 0;
let failed = 0;

async function check(label, fn) {
	try {
		await fn();
		passed += 1;
		console.log("  ok   " + label);
	} catch (error) {
		failed += 1;
		console.log("  FAIL " + label);
		console.log("       " + (error instanceof Error ? error.message : String(error)));
	}
}

const SAMPLE = `# 项目待办

## 当前状态

| 项目 | 状态 |
| --- | --- |
| 项目阶段 | 并行 |

## 一、需求

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 示例：完成《XX 需求确认书》评审 | 张三 | 未开始 | | 业务方确认后更新修订记录 |
| 编写需求确认书 | 李四 | 已完成 | 2026-11-20 | [文档](docs/a.md) |

## 二、开发

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 项目工程骨架搭建 | 张三 | 未开始 | | 前后端骨架 |
| 技术栈 POC | 张三 | 未开始 | | Boot + MyBatis-Plus |
`;

const STAGE_SAMPLE = `## 一、阶段总览

| 阶段 | 名称 | 状态 | 大致内容 |
| --- | --- | --- | --- |
| 1 | 需求确定 | **进行中** | 总览定稿 |
| 2 | 技术选型 | **进行中** | 环境准备 |
| 3 | 开发方案设计 | 未开始 | 架构 |
`;

console.log("\n[1] TODOLIST 解析");

await check("跳过「当前状态」表", () => {
	const result = parseTodolist(SAMPLE, "x.md");
	assert.equal(result.stages.length, 2);
	assert.deepEqual(result.stages.map((s) => s.key), ["需求", "开发"]);
});

await check("示例行被排除在计数外", () => {
	const result = parseTodolist(SAMPLE, "x.md");
	assert.equal(result.total, 3);
	assert.deepEqual(result.counts["已完成"], 1);
	assert.deepEqual(result.counts["未开始"], 2);
});

await check("链接被抽取", () => {
	const result = parseTodolist(SAMPLE, "x.md");
	const task = result.stages[0].tasks.find((item) => item.name === "编写需求确认书");
	assert.equal(task.links.length, 1);
	assert.equal(task.links[0].href, "docs/a.md");
});

await check("行号可用于后续写回定位", () => {
	const result = parseTodolist(SAMPLE, "x.md");
	const task = result.stages[1].tasks[0];
	assert.ok(task.line > 0);
	assert.equal(SAMPLE.split(/\r?\n/)[task.line - 1].includes("项目工程骨架搭建"), true);
});

// 工作线归组：三级标题是阶段内的工作线，看板要靠它把子任务合并到主卡片
const SECTION_SAMPLE = `## 四、开发

### 4.1 平台底座（刘颖）

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 代码仓库创建 | 刘颖 | 已完成 | 2026-11-16 | |
| 工程骨架 | 刘颖 | 进行中 | | |

### 4.2 项目申报（龚奥）

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 公司主体与总览 | 龚奥 | 未开始 | | |

#### 四级标题不参与归组

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 批次补充 | 龚奥 | 未开始 | | |
`;

await check("三级标题作为工作线挂在任务上", () => {
	const result = parseTodolist(SECTION_SAMPLE, "x.md");
	const tasks = result.stages[0].tasks;
	assert.equal(tasks.length, 4);
	assert.equal(tasks[0].section, "4.1 平台底座（刘颖）");
	assert.equal(tasks[2].section, "4.2 项目申报（龚奥）");
});

await check("四级标题不改变工作线归属", () => {
	const result = parseTodolist(SECTION_SAMPLE, "x.md");
	const task = result.stages[0].tasks.find((item) => item.name === "批次补充");
	assert.equal(task.section, "4.2 项目申报（龚奥）");
});

await check("切换阶段时工作线清空", () => {
	const text = SECTION_SAMPLE + "\n## 五、测试\n\n| 任务 | 负责人 | 状态 | 完成日期 | 说明 |\n| --- | --- | --- | --- | --- |\n| 回归测试 | 刘颖 | 未开始 | | |\n";
	const result = parseTodolist(text, "x.md");
	const task = result.stages[1].tasks.find((item) => item.name === "回归测试");
	assert.equal(task.section, "");
});

await check("对账输出带工作线字段", () => {
	const result = reconcile(parseTodolist(SECTION_SAMPLE, "x.md"), [], Date.parse("2026-11-27T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "工程骨架");
	assert.equal(task.section, "4.1 平台底座（刘颖）");
});

await check("加粗状态归一", () => {
	assert.equal(normalizeStatus("**进行中**"), "进行中");
	assert.equal(normalizeStatus("已完成（待确认）"), "已完成");
	assert.equal(normalizeStatus(""), "未开始");
});

console.log("\n[2] 阶段文档解析");

await check("阶段表解析出去粗体状态", () => {
	const stages = parseStages(STAGE_SAMPLE);
	assert.equal(stages.length, 3);
	assert.equal(stages[0].status, "进行中");
	assert.equal(stages[2].status, "未开始");
});

console.log("\n[3] 对账");

await check("未开始但有提交 → 滞后", () => {
	const todolist = parseTodolist(SAMPLE, "x.md");
	const repos = [{
		key: "server", label: "erp-server", recentCommits: [
			{ hash: "abcdef1234", at: "2026-11-26T10:00:00+08:00", author: "lisi", subject: "feat: 项目工程骨架搭建完成" },
		],
	}];
	const result = reconcile(todolist, repos, Date.parse("2026-11-27T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "项目工程骨架搭建");
	assert.equal(task.label, "滞后");
	assert.equal(task.evidence.count, 1);
	assert.equal(task.evidence.commits[0].short, "abcdef1");
});

await check("已完成但无提交 → 待证", () => {
	const todolist = parseTodolist(SAMPLE, "x.md");
	const result = reconcile(todolist, [], Date.parse("2026-11-27T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "编写需求确认书");
	assert.equal(task.label, "待证");
});

await check("进行中且 14 天无提交 → 空转", () => {
	const text = SAMPLE.replace("| 项目工程骨架搭建 | 张三 | 未开始 |", "| 项目工程骨架搭建 | 张三 | 进行中 |");
	const todolist = parseTodolist(text, "x.md");
	const repos = [{
		key: "server", label: "erp-server", recentCommits: [
			{ hash: "abcdef1234", at: "2026-10-01T10:00:00+08:00", author: "lisi", subject: "feat: 项目工程骨架搭建" },
		],
	}];
	const result = reconcile(todolist, repos, Date.parse("2026-11-27T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "项目工程骨架搭建");
	assert.equal(task.label, "空转");
});

// 拆分推进：任务自身没有命中，但同工作线在推进时不应判空转
const SIBLING_SAMPLE = `## 四、开发

### 4.1 平台底座（刘颖）

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 项目工程骨架搭建 | 刘颖 | 进行中 | | 由子项推进 |
| 前端菜单与权限管理页 | 刘颖 | 已完成 | 2026-12-05 | |

### 4.2 全媒体运营（陈玺缘）

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 账号台账 | 陈玺缘 | 进行中 | | |
`;

const siblingRepos = [{
	key: "web", label: "erp-web", recentCommits: [
		{ hash: "aaaa1111", at: "2026-12-04T10:00:00+08:00", author: "liuying", subject: "feat: 前端菜单与权限管理页完成" },
	],
}];

await check("同工作线有近期代码 → 拆分推进", () => {
	const result = reconcile(parseTodolist(SIBLING_SAMPLE, "x.md"), siblingRepos, Date.parse("2026-12-05T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "项目工程骨架搭建");
	assert.equal(task.label, "拆分推进");
	assert.ok(task.evidence.sibling && task.evidence.sibling.count === 1, "应带同工作线证据");
	assert.deepEqual(task.evidence.sibling.tasks, ["前端菜单与权限管理页"]);
});

await check("同工作线无近期代码仍判空转", () => {
	const result = reconcile(parseTodolist(SIBLING_SAMPLE, "x.md"), [], Date.parse("2026-12-05T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "项目工程骨架搭建");
	assert.equal(task.label, "空转");
	assert.equal(task.evidence.sibling && task.evidence.sibling.count, 0);
});

await check("没有工作线的任务不享受拆分推进", () => {
	const text = SIBLING_SAMPLE.replace("### 4.2 全媒体运营（陈玺缘）", "## 四、其他");
	const result = reconcile(parseTodolist(text, "x.md"), siblingRepos, Date.parse("2026-12-05T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "账号台账");
	assert.equal(task.section, "");
	assert.equal(task.label, "空转", "无工作线时仍按自身证据判定");
	assert.equal(task.evidence.sibling, null);
});

await check("同线提交超过 14 天不算拆分推进", () => {
	const old = [{ key: "web", label: "erp-web", recentCommits: [
		{ hash: "bbbb2222", at: "2026-11-01T10:00:00+08:00", author: "liuying", subject: "feat: 前端菜单与权限管理页" },
	] }];
	const result = reconcile(parseTodolist(SIBLING_SAMPLE, "x.md"), old, Date.parse("2026-12-05T00:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "项目工程骨架搭建");
	assert.equal(task.label, "空转");
});

await check("页面类同义词命中真实提交写法", () => {
	const sample = `## 二、设计

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 角色管理页 | 刘颖 | 已完成 | 2026-12-01 | |
| 配置管理页 | 刘颖 | 已完成 | 2026-12-01 | |
`;
	const repos = [{ key: "web", label: "erp-web", recentCommits: [
		{ hash: "cccc3333", at: "2026-12-01T10:00:00+08:00", author: "liuying", subject: "refactor: 抽取角色与字典启停流程" },
		{ hash: "dddd4444", at: "2026-12-01T11:00:00+08:00", author: "liuying", subject: "refactor: 配置与字典列表接入列表套件" },
	] }];
	const result = reconcile(parseTodolist(sample, "x.md"), repos, Date.parse("2026-12-05T00:00:00+08:00"));
	assert.equal(result.tasks.find((item) => item.name === "角色管理页").label, "一致");
	assert.equal(result.tasks.find((item) => item.name === "配置管理页").label, "一致");
});

console.log("\n[4] 配置");

await check("默认配置含三仓库与真实分支", async () => {
	const cfg = await loadConfig();
	assert.equal(cfg.repos.length, 3);
	const server = cfg.repos.find((repo) => repo.key === "server");
	assert.ok(server.branches.includes("develop/ERP-270111"));
	assert.ok(cfg.lookbackDays >= 1);
});

await check("归一化拒绝空 key 仓库", async () => {
	const { normalizeConfig } = await import("../lib/config.js");
	const cfg = normalizeConfig({ repos: [{ key: "", label: "x" }, { key: "a", label: "A" }] });
	assert.equal(cfg.repos.length, 1);
});

console.log("\n[5] 真实数据（ERP 三仓库，只读）");

await check("真实 TODOLIST 可解析且行数合理", async () => {
	const cfg = await loadConfig();
	const { loadTodolist } = await import("../lib/todolist.js");
	const result = await loadTodolist(cfg.todolistPath);
	assert.equal(result.exists, true, result.error || "文件不存在");
	assert.ok(result.total >= 20, "任务数偏少：" + result.total);
	assert.ok(result.stages.length >= 5, "阶段数偏少：" + result.stages.length);
});

await check("真实阶段文档解析出 6 个阶段", async () => {
	const cfg = await loadConfig();
	const { loadStages } = await import("../lib/todolist.js");
	const result = await loadStages(cfg.stagePath);
	assert.equal(result.exists, true, result.error || "文件不存在");
	assert.equal(result.stages.length, 6);
	assert.equal(result.stages[0].status, "进行中");
});

await check("三仓库镜像可采集（首次会 clone，慢）", async () => {
	const cfg = await loadConfig();
	const { collectRepo } = await import("../lib/git.js");
	for (const repo of cfg.repos) {
		const info = await collectRepo(repo, { force: true, refresh: false, lookbackDays: 30 });
		assert.equal(info.ok, true, repo.label + "：" + info.error);
		assert.ok(info.branches.length > 0, repo.label + " 没有分支");
		const primary = info.branches.find((branch) => branch.name === info.primary);
		assert.ok(primary.commits > 0, repo.label + " 主分支没有提交");
		console.log("       " + repo.label + " → " + info.primary + " · " + primary.commits + " 提交 · " + info.files + " 文件 · " + (info.loc === null ? "未统计" : info.loc + " 行"));
	}
}, 180000);

await check("代码行数只算源码：排除 md、测试与样例目录", async () => {
	const { countsTowardLoc } = await import("../lib/git.js");
	// 计入的行
	assert.equal(countsTowardLoc("src/main/java/demo/OrderService.java"), true, "业务源码应计入");
	assert.equal(countsTowardLoc("src/api/session.ts"), true, "前端源码应计入");
	// 不计入
	assert.equal(countsTowardLoc("README.md"), false, "Markdown 不计入");
	assert.equal(countsTowardLoc("docs/guide.xml"), false, "docs 目录不计入");
	assert.equal(countsTowardLoc("erp-boot/src/test/java/demo/OrderServiceTest.java"), false, "测试目录不计入");
	assert.equal(countsTowardLoc("src/components/AppTabs.spec.ts"), false, "spec 后缀不计入");
	assert.equal(countsTowardLoc("poc/README.md"), false, "POC 目录不计入");
	assert.equal(countsTowardLoc("assets/logo.png"), false, "非文本扩展名不计入");
	// 名字里带 test 但不是测试目录的照算（如 TestController 放在 main 下）
	assert.equal(countsTowardLoc("src/main/java/demo/TestController.java"), true, "main 下的业务类不受影响");
});

await check("对账匹配分强度：整串/同义词/多片段为强，单片段为弱", async () => {
	const { nGrams, matchCommit, keywordsFor } = (await import("../lib/reconcile.js")).__match;
	const judge = (name, subject) => matchCommit(subject, keywordsFor(name), nGrams(name, 3), nGrams(name, 2));

	const whole = judge("开发需求确定", "docs: 需求文档拆分为征集与开发两阶段，附件归入需求确定");
	assert.equal(whole.strength, "strong", "整串任务名出现在提交里应判强匹配");

	const multi = judge("开发需求确定", "docs: 本次归入需求确定");
	assert.equal(multi.strength, "strong", "命中两个 3 字片段应判强匹配");
	assert.ok(multi.matched.length >= 2, "强匹配应记录至少两个命中片段");

	const synonym = judge("系统架构", "feat: 系统架构设计初稿");
	assert.equal(synonym.strength, "strong", "同义词命中也算强匹配");

	// 以下两条是实测过的误报来源，必须落在弱匹配
	const initWeak = judge("生产基础设施初始化", "chore: 初始化仓库");
	assert.equal(initWeak.strength, "weak", "只共用「初始化」一个片段不能算证据");

	const connectWeak = judge("监控与日志接入", "feat: 接入真实登录会话与 HTTP 数据层");
	assert.equal(connectWeak.strength, "weak", "只共用「接入」两个字不能算证据");

	const none = judge("监控与日志接入", "fix: 修正文档错别字");
	assert.equal(none.strength, "none", "毫无重合应判无关");
});

await check("对账只按强匹配出结论，弱匹配单列", async () => {
	const todolist = parseTodolist(
		`# T

## 一、需求

| 任务 | 负责人 | 状态 | 开始日期 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 监控与日志接入 | 张三 | 进行中 | | | 只有弱匹配 |

`,
		"inline",
	);
	const repos = [{
		key: "web",
		label: "erp-web",
		recentCommits: [{ hash: "a1", at: "2026-11-27T10:00:00+08:00", author: "x", subject: "feat: 接入真实登录会话与 HTTP 数据层" }],
	}];
	const result = reconcile(todolist, repos, Date.parse("2026-11-27T12:00:00+08:00"));
	const task = result.tasks.find((item) => item.name === "监控与日志接入");
	assert.equal(task.evidence.count, 0, "弱匹配不能计入证据数");
	assert.equal(task.evidence.weakCount, 1, "弱匹配应单独计数");
	assert.equal(task.label, "空转", "进行中且无强证据应为空转，而不是一致");
});

await check("头部徽标文字归一化：去空白、限长、默认为空", async () => {
	const { normalizeConfig } = await import("../lib/config.js");
	assert.equal(normalizeConfig({ badgeText: "  一期 ·  需求  " }).badgeText, "一期 · 需求", "多余空白应压缩并去首尾");
	assert.equal(normalizeConfig({}).badgeText, "", "未设置时默认为空，表示不显示徽标");
	assert.equal(normalizeConfig({ badgeText: "x".repeat(200) }).badgeText.length, 80, "超长应截断到 80 字");
});

await check("阶段状态按绑定任务自动推进，手动覆盖优先", async () => {
	const { buildStageView, normalizeStages, pickActiveStage, pickActiveStages } = await import("../lib/stages.js");
	const tasksByStage = {
		"一、需求": [
			{ name: "a", status: "已完成" },
			{ name: "b", status: "已完成" },
		],
		"二、设计": [
			{ name: "c", status: "已完成" },
			{ name: "d", status: "未开始" },
		],
		"三、环境": [
			{ name: "e", status: "未开始" },
		],
	};

	const stages = normalizeStages([
		{ name: "需求确定", todolist: ["一、需求"] },
		{ name: "方案与设计", todolist: ["二、设计", "三、环境"] },
		{ name: "收尾", todolist: [] },
		{ name: "人工指定", todolist: ["三、环境"], manualStatus: "已完成" },
	]);
	assert.equal(stages.length, 4, "阶段应全部保留");
	assert.equal(stages[0].no, 1, "序号应按顺序重排");

	const views = buildStageView(stages, tasksByStage);
	// 全部完成 → 已完成
	assert.equal(views[0].status, "已完成", "绑定的任务全完成时阶段应已完成");
	assert.equal(views[0].stats.done, 2, "已完成任务数应正确");
	// 多绑 + 部分完成 → 进行中
	assert.equal(views[1].status, "进行中", "跨两个分组时应合并统计");
	assert.equal(views[1].stats.total, 3, "多绑时任务总数应为 3");
	assert.equal(views[1].stats.done, 1, "多绑时已完成应为 1");
	// 无绑定 → 未开始
	assert.equal(views[2].status, "未开始", "没有绑定任务时阶段应为未开始");
	// 手动覆盖优先于自动
	assert.equal(views[3].status, "已完成", "手动指定应覆盖自动计算");
	assert.equal(views[3].manual, true, "手动项应被标记");

	// 当前阶段取第一个进行中的
	assert.equal(pickActiveStage(views).name, "方案与设计", "应选中第一个进行中的阶段");

	// 分期并行推进时徽标要列出全部，不能只报第一个
	const richTasks = Object.assign({}, tasksByStage, { "四、开发": [{ name: "f", status: "进行中" }] });
	const multi = buildStageView(
		normalizeStages([
			{ name: "甲", todolist: ["二、设计"] },
			{ name: "乙", todolist: ["四、开发"] },
			{ name: "丙", todolist: ["一、需求"] },
		]),
		richTasks,
		["一、需求", "二、设计", "三、环境", "四、开发"],
	);
	assert.deepEqual(pickActiveStages(multi).map((s) => s.name), ["甲", "乙"], "应返回全部进行中的分期");
	assert.equal(pickActiveStage(multi).name, "甲", "兼容接口仍返回第一个");

	// 全部完成后回退到最后一个已完成的分期
	const allDone = buildStageView(
		normalizeStages([{ name: "甲", todolist: ["一、需求"] }, { name: "乙", todolist: ["三、环境"], manualStatus: "已完成" }]),
		tasksByStage,
		["一、需求", "二、设计", "三、环境"],
	);
	assert.deepEqual(pickActiveStages(allDone).map((s) => s.name), ["乙"], "没有进行中时取最后一个已完成的分期");

	// 绑定失效要能识别
	const broken = buildStageView(normalizeStages([{ name: "失效", todolist: ["已删除的阶段"] }]), tasksByStage, ["一、需求", "二、设计", "三、环境"]);
	assert.deepEqual(broken[0].missing, ["已删除的阶段"], "找不到的分组应进 missing");

	// 只有示例任务的分组（过滤后无任务）仍然是有效绑定，不能报失效
	const emptyStage = buildStageView(
		normalizeStages([{ name: "测试", todolist: ["五、测试"] }]),
		tasksByStage,
		["一、需求", "二、设计", "三、环境", "五、测试"],
	);
	assert.deepEqual(emptyStage[0].missing, [], "标题存在但没有任务的阶段不应报绑定失效");
	assert.equal(emptyStage[0].stats.total, 0, "空阶段任务数为 0");
	assert.equal(emptyStage[0].status, "未开始", "空阶段状态为未开始");
});

await check("同一 TODOLIST 阶段不能被两个阶段重复绑定", async () => {
	const { normalizeStages } = await import("../lib/stages.js");
	const stages = normalizeStages([
		{ name: "甲", todolist: ["一、需求"] },
		{ name: "乙", todolist: ["一、需求", "二、设计"] },
	]);
	assert.deepEqual(stages[0].todolist, ["一、需求"], "先出现的保留绑定");
	assert.deepEqual(stages[1].todolist, ["二、设计"], "后出现的重复绑定应被剔除");
});

await check("阶段定义归一化：去空名、去重、非法状态回落为空", async () => {
	const { normalizeStages } = await import("../lib/stages.js");
	const stages = normalizeStages([
		{ name: "  ", todolist: [] },
		{ name: "甲", todolist: ["一、需求", "一、需求"], manualStatus: "瞎写" },
		{ name: "甲", todolist: [] },
		{ name: "丙", todolist: ["", null] },
	]);
	assert.equal(stages.length, 2, "空名与重名都要丢掉");
	assert.deepEqual(stages[0].todolist, ["一、需求"], "重复绑定去重");
	assert.equal(stages[0].manualStatus, "", "非法状态回落为空，走自动");
	assert.deepEqual(stages[1].todolist, [], "空字符串绑定应被剔除");
});

console.log("\n" + (failed === 0 ? "全部通过" : "失败 " + failed + " 项") + "：pass=" + passed + " fail=" + failed + "\n");
if (failed > 0) process.exitCode = 1;
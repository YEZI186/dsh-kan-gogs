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
| 项目工程骨架搭建 | 李四 | 未开始 | | 前后端骨架 |
| 技术栈 POC | 李四 | 未开始 | | Boot + MyBatis-Plus |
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
	const text = SAMPLE.replace("| 项目工程骨架搭建 | 李四 | 未开始 |", "| 项目工程骨架搭建 | 李四 | 进行中 |");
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

console.log("\n" + (failed === 0 ? "全部通过" : "失败 " + failed + " 项") + "：pass=" + passed + " fail=" + failed + "\n");
if (failed > 0) process.exitCode = 1;
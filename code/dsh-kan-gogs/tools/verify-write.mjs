/**
 * TODOLIST 写回自检：在临时目录里跑，不碰真实仓库。
 */

import assert from "node:assert/strict";
import { promises as fsp } from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), "dsh-kan-gogs-"));
process.env.DSH_HOME = path.join(tmpRoot, "home");
const { previewTaskUpdate, applyTaskUpdate, textHash, parseTodolist } = await import("../lib/todolist.js");

const SAMPLE = `# 测试待办

## 一、需求

| 任务 | 负责人 | 状态 | 完成日期 | 说明 |
| --- | --- | --- | --- | --- |
| 编写需求确认书 | 李四 | 未开始 | | 初稿 |
| 另一项任务 | 张三 | 进行中 | | 备注 |
`;

const file = path.join(tmpRoot, "TODOLIST.md");
await fsp.writeFile(file, SAMPLE, "utf8");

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

const parsed = parseTodolist(SAMPLE, file);
const task = parsed.stages[0].tasks[0];

console.log("\n[1] 预览");

await check("状态从「未开始」改为「进行中」，新行保留其他列", async () => {
	const res = await previewTaskUpdate(file, { line: task.line, name: task.name, patch: { status: "进行中", owner: "李四", doneDate: "", note: "初稿" } });
	assert.equal(res.ok, true);
	assert.ok(res.next.line.includes("进行中"));
	assert.ok(res.next.line.includes("初稿"));
	assert.equal(res.old.line, "| 编写需求确认书 | 李四 | 未开始 | | 初稿 |");
});

await check("已完成自动补完成日期并给出提示", async () => {
	const res = await previewTaskUpdate(file, { line: task.line, name: task.name, patch: { status: "已完成" } });
	assert.equal(res.next.status, "已完成");
	assert.match(res.next.doneDate, /^\d{4}-\d{2}-\d{2}$/);
	assert.ok(res.warnings.length > 0);
});

await check("说明含竖线被拒绝", async () => {
	await assert.rejects(() => previewTaskUpdate(file, { line: task.line, name: task.name, patch: { note: "a|b" } }), /竖线/);
});

await check("任务名不符被拒绝", async () => {
	await assert.rejects(() => previewTaskUpdate(file, { line: task.line, name: "别的任务", patch: { status: "进行中" } }), /不一致/);
});

console.log("\n[2] 写回");

await check("带正确哈希写入并留备份", async () => {
	const res = await previewTaskUpdate(file, { line: task.line, name: task.name, patch: { status: "进行中", owner: "李四" } });
	const applied = await applyTaskUpdate(file, { line: task.line, name: task.name, patch: { status: "进行中", owner: "李四" }, fileHash: res.fileHash });
	const text = await fsp.readFile(file, "utf8");
	assert.ok(text.includes("| 编写需求确认书 | 李四 | 进行中 | | 初稿 |"));
	const backup = await fsp.readFile(applied.backup, "utf8");
	assert.ok(backup.includes("未开始"));
});

await check("过期哈希被拒绝且文件不变", async () => {
	const before = await fsp.readFile(file, "utf8");
	await assert.rejects(
		() => applyTaskUpdate(file, { line: task.line, name: task.name, patch: { status: "已完成" }, fileHash: "deadbeef" }),
		/外部修改/,
	);
	const after = await fsp.readFile(file, "utf8");
	assert.equal(after, before);
});

await check("无改动被拒绝", async () => {
	const text = await fsp.readFile(file, "utf8");
	await assert.rejects(
		() => previewTaskUpdate(file, { line: task.line, name: task.name, patch: { status: "进行中", owner: "李四", doneDate: "", note: "初稿" } }),
		/没有需要保存的改动/,
	);
	assert.equal(textHash(text), textHash(await fsp.readFile(file, "utf8")));
});

console.log("\n" + (failed === 0 ? "全部通过" : "失败 " + failed + " 项") + "：pass=" + passed + " fail=" + failed + "\n");
await fsp.rm(tmpRoot, { recursive: true, force: true });
if (failed > 0) process.exitCode = 1;
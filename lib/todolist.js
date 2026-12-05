/**
 * TODOLIST.md 与阶段文档解析。
 *
 * P0 只读：解析成结构化任务，不做任何写回。保留每行的原始列与行号，
 * 后续「半自动写回」阶段可以直接定位到单元格，而不用重新猜表结构。
 */

import { promises as fsp } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { dataDir } from "./config.js";
import { execGit } from "./git.js";

const STATUS = ["未开始", "进行中", "阻塞", "已完成", "暂缓"];

function cleanCell(text) {
	return String(text || "")
		.replace(/\*\*/g, "")
		.replace(/`/g, "")
		.trim();
}

function splitRow(line) {
	let body = line.trim();
	if (body.startsWith("|")) body = body.slice(1);
	if (body.endsWith("|")) body = body.slice(0, -1);
	return body.split("|").map((cell) => cell.trim());
}

function isSeparator(cells) {
	return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s/g, "")));
}

function extractLinks(text) {
	const links = [];
	const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
	let match = null;
	while ((match = re.exec(String(text || ""))) !== null) {
		links.push({ text: match[1], href: match[2] });
	}
	return links;
}

function normalizeStatus(raw) {
	const value = cleanCell(raw);
	if (STATUS.includes(value)) return value;
	if (value.includes("完成") || value.includes("已交付")) return "已完成";
	if (value.includes("进行") || value.includes("推进中")) return "进行中";
	if (value.includes("阻塞") || value.includes("卡住")) return "阻塞";
	if (value.includes("暂缓") || value.includes("搁置")) return "暂缓";
	if (value === "" || value === "-") return "未开始";
	return value;
}

/**
 * 解析 TODOLIST：按 `## 一、需求` 这类二级标题分阶段，只认含「任务」「状态」表头的表格。
 */
export function parseTodolist(text, filePath) {
	const lines = String(text || "").split(/\r?\n/);
	const stages = [];
	let current = null;
	let header = null;
	// 三级标题是阶段内的工作线（如「4.1 平台底座」），任务据此归组，看板合并时按它聚合成主卡
	let section = "";

	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const heading = /^##\s+(.+?)\s*$/.exec(line);
		if (heading) {
			const title = heading[1].trim();
			if (title !== "当前状态" && title !== "使用说明") {
				current = { title, key: title.replace(/^[一二三四五六七八九十]+、/, ""), tasks: [] };
				stages.push(current);
			} else {
				current = null;
			}
			section = "";
			header = null;
			continue;
		}
		// 四级及以下标题不参与归组：宁可少挂，也不把任务错挂到别的线上
		const sub = /^###\s+(.+?)\s*$/.exec(line);
		if (sub) {
			section = sub[1].trim();
			header = null;
			continue;
		}
		if (!current || !line.trim().startsWith("|")) {
			if (current && header && !line.trim().startsWith("|")) header = null;
			continue;
		}
		const cells = splitRow(line);
		if (cells.length < 2 || isSeparator(cells)) continue;
		if (!header) {
			if (cells.some((cell) => cell.includes("任务")) && cells.some((cell) => cell.includes("状态"))) {
				header = cells;
			}
			continue;
		}
		if (cells.length < header.length) {
			const padded = cells.slice();
			while (padded.length < header.length) padded.push("");
			cells.length = 0;
			padded.forEach((cell) => cells.push(cell));
		}
		const row = {};
		header.forEach((name, column) => { row[name] = cells[column] !== undefined ? cells[column] : ""; });
		const taskName = cleanCell(row["任务"] || "");
		if (taskName === "") continue;
		const note = row["说明"] || "";
		const task = {
			name: taskName,
			owner: cleanCell(row["负责人"] || ""),
			status: normalizeStatus(row["状态"]),
			statusRaw: cleanCell(row["状态"] || ""),
			startDate: cleanCell(row["开始日期"] || ""),
			doneDate: cleanCell(row["完成日期"] || ""),
			note,
			links: extractLinks(note),
			line: index + 1,
			// 所属工作线，空串表示直接挂在阶段下
			section,
			example: taskName.startsWith("示例"),
			cells: cells.slice(),
			header: header.slice(),
		};
		current.tasks.push(task);
	}

	const counts = { 未开始: 0, 进行中: 0, 阻塞: 0, 已完成: 0, 暂缓: 0, other: 0 };
	let total = 0;
	let realTotal = 0;
	for (const stage of stages) {
		for (const task of stage.tasks) {
			if (task.example) continue;
			total += 1;
			realTotal += 1;
			if (Object.prototype.hasOwnProperty.call(counts, task.status)) counts[task.status] += 1;
			else counts.other += 1;
		}
	}
	return {
		path: filePath,
		exists: true,
		stages: stages.filter((stage) => stage.tasks.length > 0),
		counts,
		total,
		realTotal,
		completion: total > 0 ? Math.round((counts["已完成"] / total) * 100) : 0,
	};
}

export async function loadTodolist(filePath) {
	try {
		const text = await fsp.readFile(filePath, "utf8");
		return parseTodolist(text, filePath);
	} catch (error) {
		return {
			path: filePath,
			exists: false,
			error: error instanceof Error ? error.message : String(error),
			stages: [],
			counts: { 未开始: 0, 进行中: 0, 阻塞: 0, 已完成: 0, 暂缓: 0, other: 0 },
			total: 0,
			realTotal: 0,
			completion: 0,
		};
	}
}

/**
 * 解析《开发周期与阶段划分》的阶段总览表：阶段 / 名称 / 状态。
 */
export function parseStages(text) {
	const lines = String(text || "").split(/\r?\n/);
	const stages = [];
	let header = null;
	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		if (!line.trim().startsWith("|")) continue;
		const cells = splitRow(line);
		if (isSeparator(cells)) continue;
		if (!header) {
			if (cells.some((cell) => cell.includes("阶段")) && cells.some((cell) => cell.includes("名称"))) header = cells;
			continue;
		}
		if (cells.length < 3) continue;
		const row = {};
		header.forEach((name, column) => { row[name] = cells[column] || ""; });
		const no = cleanCell(row["阶段"]);
		const name = cleanCell(row["名称"]);
		if (!/^\d+$/.test(no) || name === "") continue;
		stages.push({
			no: Number(no),
			name,
			status: normalizeStatus(row["状态"]),
			summary: cleanCell(row["大致内容"] || ""),
		});
	}
	return stages;
}

export async function loadStages(filePath) {
	try {
		const text = await fsp.readFile(filePath, "utf8");
		return { path: filePath, exists: true, stages: parseStages(text) };
	} catch (error) {
		return { path: filePath, exists: false, stages: [], error: error instanceof Error ? error.message : String(error) };
	}
}

export { STATUS, normalizeStatus };

//#region 任务写回（预览 / 应用）

function todayLocal() {
	const now = new Date();
	return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

export function textHash(text) {
	return createHash("sha256").update(String(text), "utf8").digest("hex");
}

function assertCellText(label, value, max) {
	const text = String(value === undefined || value === null ? "" : value).trim();
	if (text.includes("|")) throw new Error(label + "不能包含竖线 |，会破坏表格");
	if (/[\r\n]/.test(text)) throw new Error(label + "不能包含换行");
	if (text.length > max) throw new Error(label + "过长（上限 " + max + " 字）");
	return text;
}

/**
 * 在内存里算出「改完之后那一行长什么样」，不落盘。
 * 只替换点名的那几个单元格，其余列与行内空白原样保留。
 */
function buildTaskUpdate(text, payload) {
	const line = Number(payload && payload.line);
	const name = String((payload && payload.name) || "").trim();
	const patch = (payload && payload.patch) || {};
	if (!Number.isInteger(line) || line < 1) throw new Error("行号无效");
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	if (line > lines.length) throw new Error("行号超出文件范围");

	const parsed = parseTodolist(text, "");
	let target = null;
	let stage = "";
	for (const item of parsed.stages) {
		for (const task of item.tasks) {
			if (task.line === line) {
				target = task;
				stage = item.title;
			}
		}
	}
	if (!target) throw new Error("第 " + line + " 行不是任务行");
	if (target.name !== name) throw new Error("任务名与文件不一致，可能已被改动，请刷新后重试");

	const header = target.header.slice();
	const oldLine = lines[line - 1];
	// 按原始竖线切分，保留首尾管道与未改单元格的空白；splitRow 会 trim，不能拿来回写
	const lead = /^\s*\|/.test(oldLine);
	const trail = /\|\s*$/.test(oldLine);
	const cells = oldLine.split("|");
	const offset = lead ? 1 : 0;
	if (cells.length !== header.length + offset + (trail ? 1 : 0)) {
		throw new Error("表格列数异常，请手动检查第 " + line + " 行");
	}

	const next = {
		status: target.status,
		owner: target.owner,
		startDate: target.startDate,
		doneDate: target.doneDate,
		note: target.note,
	};
	const warnings = [];
	if (patch.status !== undefined) {
		const status = String(patch.status).trim();
		if (!STATUS.includes(status)) throw new Error("状态只能是：未开始 / 进行中 / 阻塞 / 已完成 / 暂缓");
		next.status = status;
	}
	if (patch.owner !== undefined) next.owner = assertCellText("负责人", patch.owner, 40);
	if (patch.startDate !== undefined) {
		const value = String(patch.startDate).trim();
		if (value !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("开始日期格式应为 YYYY-MM-DD");
		if (value !== "" && Number.isNaN(Date.parse(value))) throw new Error("开始日期不是有效日期");
		next.startDate = value;
	}
	if (patch.doneDate !== undefined) {
		const value = String(patch.doneDate).trim();
		if (value !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("完成日期格式应为 YYYY-MM-DD");
		if (value !== "" && Number.isNaN(Date.parse(value))) throw new Error("完成日期不是有效日期");
		next.doneDate = value;
	}
	if (patch.note !== undefined) next.note = assertCellText("说明", patch.note, 4000);
	// 开始日期晚于完成日期时只提示不拦：历史上补填开始日期很常见，拦下来会让人无法保存。
	if (next.startDate !== "" && next.doneDate !== "" && next.startDate > next.doneDate) {
		warnings.push("开始日期晚于完成日期，请核对后确认");
	}
	if (next.status === "已完成" && next.doneDate === "") {
		next.doneDate = todayLocal();
		warnings.push("状态改为已完成后，完成日期已按今天填写");
	}

	const fields = [
		["状态", next.status],
		["负责人", next.owner],
		["开始日期", next.startDate],
		["完成日期", next.doneDate],
		["说明", next.note],
	];
	for (const [title, value] of fields) {
		const column = header.indexOf(title);
		if (column < 0) continue;
		// 只动用户点名的字段；没点名的列保留文件原样（含加粗、链接、<br>）
		const provided = title === "状态" ? patch.status !== undefined
			: title === "负责人" ? patch.owner !== undefined
				: title === "开始日期" ? patch.startDate !== undefined
					: title === "完成日期" ? patch.doneDate !== undefined
						: patch.note !== undefined;
		if (provided) cells[offset + column] = value === "" ? " " : " " + value + " ";
	}
	const newLine = cells.join("|");
	if (newLine === oldLine) throw new Error("没有需要保存的改动");

	const nextLines = lines.slice();
	nextLines[line - 1] = newLine;
	return {
		line,
		stage,
		old: {
			status: target.status,
			owner: target.owner,
			startDate: target.startDate,
			doneDate: target.doneDate,
			note: target.note,
			line: oldLine,
		},
		next: {
			status: next.status,
			owner: next.owner,
			startDate: next.startDate,
			doneDate: next.doneDate,
			note: next.note,
			line: newLine,
		},
		warnings,
		newText: nextLines.join(eol),
	};
}

export async function previewTaskUpdate(filePath, payload) {
	const text = await fsp.readFile(filePath, "utf8");
	const built = buildTaskUpdate(text, payload);
	return {
		ok: true,
		path: filePath,
		fileHash: textHash(text),
		line: built.line,
		stage: built.stage,
		old: built.old,
		next: built.next,
		warnings: built.warnings,
	};
}

export async function applyTaskUpdate(filePath, payload) {
	const text = await fsp.readFile(filePath, "utf8");
	const expected = String((payload && payload.fileHash) || "");
	if (expected === "" || expected !== textHash(text)) {
		throw new Error("TODOLIST 已被外部修改，请刷新后重新编辑");
	}
	const built = buildTaskUpdate(text, payload);

	const backupDir = path.join(dataDir(), "backups");
	await fsp.mkdir(backupDir, { recursive: true });
	const stamp = new Date().toISOString().replace(/[:.]/g, "-");
	const backup = path.join(backupDir, path.basename(filePath) + "." + stamp + ".bak");
	await fsp.copyFile(filePath, backup);

	const tmp = filePath + "." + process.pid + ".tmp";
	await fsp.writeFile(tmp, built.newText, "utf8");
	await fsp.rename(tmp, filePath);
	return {
		ok: true,
		path: filePath,
		backup,
		fileHash: textHash(built.newText),
		line: built.line,
		old: built.old,
		next: built.next,
		warnings: built.warnings,
	};
}

/** git 子进程的错误文本：优先取 stderr 的末两行，避免整段 usage 糊在界面上。 */
function gitErrorText(error) {
	if (!error) return "未知错误";
	if (typeof error === "string") return error;
	if (error.stderr) return String(error.stderr).trim().split("\n").filter(Boolean).slice(-2).join(" ");
	return String(error.message || error);
}

/**
 * 把 TODOLIST.md 的改动提交并推送。
 *
 * 只 add / commit 这一个文件：用户工作副本里往往还有别的未提交改动，
 * 顺手 `git add -A` 会把这些一起带进提交，事后很难拆开。
 *
 * push 失败不回滚 commit——本地提交成功是既成事实，退回去反而更难收拾；
 * 把失败原因和可复制的命令一起返回，让用户自己决定重试还是手动处理。
 *
 * @param filePath TODOLIST.md 的绝对路径
 * @param options { message?, push? } push 传 false 时只提交不推送
 */
export async function commitAndPush(filePath, options = {}) {
	const dir = path.dirname(filePath);
	let root;
	let prefix;
	try {
		root = (await execGit(["rev-parse", "--show-toplevel"], { cwd: dir })).trim();
		// 用 show-prefix 而不是 path.relative：Windows 下 git 返回的是正斜杠短路径
		// （如 C:/Users/ADMINI~1/...），和 Node 拿到的长路径对不上，relative 会算出 ../
		prefix = (await execGit(["rev-parse", "--show-prefix"], { cwd: dir })).trim();
	} catch (error) {
		throw new Error("TODOLIST 所在目录不是 git 仓库：" + gitErrorText(error));
	}
	if (!root) throw new Error("无法定位 TODOLIST 所在的 git 仓库根目录");

	const rel = prefix + path.basename(filePath);
	const status = (await execGit(["status", "--porcelain", "--", rel], { cwd: root })).trim();
	if (!status) throw new Error("TODOLIST.md 没有未提交的改动，无需提交");

	await execGit(["add", "--", rel], { cwd: root });
	const message = String(options.message || "").trim() || "docs: 更新任务状态（来自看板）";
	await execGit(["commit", "-m", message, "--", rel], { cwd: root });
	const commit = (await execGit(["rev-parse", "--short", "HEAD"], { cwd: root })).trim();
	const branch = (await execGit(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: root })).trim();

	const result = { root, rel, commit, branch, message, pushed: false };
	if (options.push === false) return result;

	try {
		await execGit(["push"], { cwd: root, timeout: 120000 });
		result.pushed = true;
	} catch (error) {
		result.pushError = gitErrorText(error);
		// 只说「请先 pull」帮助有限：顺手算出落后几个提交，让界面能给出准确命令。
		// 诊断本身失败不影响主流程，只是少这点信息。
		try {
			await execGit(["fetch", "--quiet", "origin"], { cwd: root, timeout: 60000 });
			const upstream = "origin/" + branch;
			const ahead = (await execGit(["rev-list", "--count", upstream + "..HEAD"], { cwd: root })).trim();
			const behind = (await execGit(["rev-list", "--count", "HEAD.." + upstream], { cwd: root })).trim();
			result.ahead = Number(ahead) || 0;
			result.behind = Number(behind) || 0;
		} catch {
			result.ahead = null;
			result.behind = null;
		}
	}
	return result;
}

//#endregion
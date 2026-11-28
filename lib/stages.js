/**
 * 阶段划分：定义存在插件工作目录，状态由绑定的 TODOLIST 阶段自动推进。
 *
 * 为什么要单独一份文件：阶段是「上层归并」，TODOLIST 的一级标题是「任务分组」，
 * 两者粒度不同（一个阶段可能跨两个分组），所以不能只靠标题硬编码，必须可配置。
 * 存在 plugin-data 而不是项目里，换工作区、清项目目录都不会丢。
 */

import { promises as fsp } from "node:fs";
import path from "node:path";
import { dataDir } from "./config.js";

/** 阶段状态枚举，与 TODOLIST 任务状态保持同名，界面上不必再翻译一层。 */
export const STAGE_STATUSES = ["未开始", "进行中", "已完成"];

const STATUS_SET = new Set(STAGE_STATUSES);

/** 阶段定义文件：与 config.json 同目录。 */
export function stagesFile() {
	return path.join(dataDir(), "stages.json");
}

function cleanText(value) {
	return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

/**
 * 归一化阶段定义。
 *
 * 保存前统一走这里：去空名、去重绑定、按数组顺序重排 no，
 * 避免客户端传来半截数据把文件写脏。
 */
export function normalizeStages(list) {
	const out = [];
	const usedNames = new Set();
	const usedBindings = new Map();
	for (const item of Array.isArray(list) ? list : []) {
		const name = cleanText(item && item.name);
		if (!name || usedNames.has(name)) continue;
		const bindings = [];
		for (const title of Array.isArray(item.todolist) ? item.todolist : []) {
			const clean = cleanText(title);
			if (!clean || bindings.includes(clean)) continue;
			// 同一个 TODOLIST 阶段被两个阶段绑住会让进度重复计入，只保留先出现的
			if (usedBindings.has(clean)) continue;
			usedBindings.set(clean, name);
			bindings.push(clean);
		}
		const manual = cleanText(item && item.manualStatus);
		out.push({
			no: out.length + 1,
			name,
			todolist: bindings,
			manualStatus: STATUS_SET.has(manual) ? manual : "",
			note: cleanText(item && item.note),
		});
		usedNames.add(name);
	}
	return out;
}

/** 读阶段定义；文件不存在返回 null，交给调用方走回退。 */
export async function loadStagePlan() {
	try {
		const text = await fsp.readFile(stagesFile(), "utf8");
		const parsed = JSON.parse(text);
		if (!parsed || !Array.isArray(parsed.stages)) return null;
		return { stages: normalizeStages(parsed.stages), updatedAt: parsed.updatedAt || "" };
	} catch (error) {
		if (error && error.code === "ENOENT") return null;
		return { stages: [], updatedAt: "", error: String(error && error.message ? error.message : error) };
	}
}

/** 原子写：先写临时文件再 rename，避免并发写互相截断。 */
export async function saveStages(list) {
	const stages = normalizeStages(list);
	const payload = { updatedAt: new Date().toISOString(), stages };
	const dir = dataDir();
	await fsp.mkdir(dir, { recursive: true });
	const target = stagesFile();
	const tmp = target + "." + process.pid + ".tmp";
	await fsp.writeFile(tmp, JSON.stringify(payload, null, 2), "utf8");
	await fsp.rename(tmp, target);
	return payload;
}

/**
 * 从 TODOLIST 一级标题生成初始阶段：一个标题一个阶段，一对一先跑起来。
 *
 * 只在没有阶段定义时用作内存兜底，不落盘——用户没确认过的东西不该写进他的数据文件。
 */
export function stagesFromTodolist(todolist) {
	const stages = [];
	for (const stage of (todolist && todolist.stages) || []) {
		const title = cleanText(stage.title);
		if (!title) continue;
		stages.push({ no: stages.length + 1, name: title, todolist: [title], manualStatus: "", note: "" });
	}
	return stages;
}

/**
 * 按绑定关系汇总阶段状态。
 *
 * 口径：全部完成才算完；有任何一个已完成或进行中就是进行中；其余算未开始。
 * manualStatus 非空时直接采信，用于人工干预。
 */
export function resolveStageStatus(stage, tasksByStage) {
	if (stage.manualStatus) return { status: stage.manualStatus, manual: true, total: 0, done: 0, doing: 0 };
	const bound = [];
	for (const title of stage.todolist || []) {
		for (const task of tasksByStage[title] || []) bound.push(task);
	}
	const total = bound.length;
	const done = bound.filter((task) => task.status === "已完成").length;
	const doing = bound.filter((task) => task.status === "进行中" || task.status === "阻塞").length;
	let status = "未开始";
	if (total > 0 && done === total) status = "已完成";
	else if (done > 0 || doing > 0) status = "进行中";
	return { status, manual: false, total, done, doing };
}

/**
 * 把阶段定义与 TODOLIST 合并成可渲染的视图。
 *
 * 失效绑定以 TODOLIST 里实际存在的阶段标题为准，而不是「有任务的分组」：
 * 只有示例任务的阶段（如「五、测试」）过滤后没有任何任务，但它仍然存在，
 * 拿任务分组当基准会把这类阶段误报成绑定失效。
 *
 * @param stages 阶段定义
 * @param tasksByStage 按 TODOLIST 标题分组的任务
 * @param knownTitles TODOLIST 里存在的阶段标题；不传时退回用任务分组推断
 */
export function buildStageView(stages, tasksByStage, knownTitles) {
	const known = new Set(
		Array.isArray(knownTitles) && knownTitles.length > 0
			? knownTitles
			: Object.keys(tasksByStage || {}),
	);
	return (stages || []).map((stage) => {
		const resolved = resolveStageStatus(stage, tasksByStage);
		return {
			no: stage.no,
			name: stage.name,
			todolist: stage.todolist,
			manualStatus: stage.manualStatus,
			note: stage.note,
			status: resolved.status,
			manual: resolved.manual,
			stats: { total: resolved.total, done: resolved.done, doing: resolved.doing },
			missing: (stage.todolist || []).filter((title) => !known.has(title)),
		};
	});
}

/**
 * 当前进行中的分期。
 *
 * 早先只取第一个进行中的，但分期经常并行推进（需求、设计、环境、开发同时在做），
 * 只显示第一个会让人误以为项目卡在第一步。这里返回全部进行中的；
 * 没有进行中的就取最后一个已完成的分期，用于头部徽标。
 */
export function pickActiveStages(stageViews) {
	const list = stageViews || [];
	const doing = list.filter((stage) => stage.status === "进行中");
	if (doing.length > 0) return doing;
	const done = list.filter((stage) => stage.status === "已完成");
	return done.length > 0 ? [done[done.length - 1]] : [];
}

/** 兼容旧调用：取第一个进行中的分期。 */
export function pickActiveStage(stageViews) {
	const active = pickActiveStages(stageViews);
	return active.length > 0 ? active[0] : null;
}

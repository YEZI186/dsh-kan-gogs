/**
 * 配置与数据目录。
 *
 * 配置落在 DSH 的 plugin-data 下，不放进项目目录：换工作区、清项目目录都不连带丢。
 * 写盘走「临时文件 + rename」，避免并发写互相截断。
 */

import { promises as fsp } from "node:fs";
import os from "node:os";
import path from "node:path";

export const PLUGIN_KEY = "dsh-kan-gogs";

export const DEFAULT_CONFIG = {
	projectName: "示例项目",
	// 面板头部徽标的自定义文字；留空则整块不显示
	badgeText: "",
	// 数据源：只读镜像（推荐）。插件自己在 plugin-data 下设 bare 仓库，
	// 不碰用户目录里那份可能过时或未提交的 clone。
	useMirror: true,
	lookbackDays: 30,
	// 首次使用请填写自己的 TODOLIST 与阶段文档路径；留空时面板会提示未配置。
	todolistPath: "",
	stagePath: "",
	// 三仓库：label 用于界面，path 是本地工作副本（只读 dirty / 本地领先状态），
	// url 用于 bare 镜像；branches 是要跟踪的分支，不要只写默认分支。
	// 下面的地址与分支都是占位示例，改到自己的 Gogs/GitLab 实例即可。
	repos: [
		{
			key: "docs",
			label: "docs",
			path: "",
			url: "http://gogs.example.com/your-org/docs.git",
			branches: ["main"],
		},
		{
			key: "server",
			label: "server",
			path: "",
			url: "http://gogs.example.com/your-org/server.git",
			branches: ["main"],
		},
		{
			key: "web",
			label: "web",
			path: "",
			url: "http://gogs.example.com/your-org/web.git",
			branches: ["main"],
		},
	],
	gogs: {
		baseUrl: "http://gogs.example.com",
		// 只读补充用；P0 不读 Issues/PR，留空即可。
		token: "",
	},
	// 负责人 ↔ git 作者别名。一个人可能有多台机器、多个账号，所以是一对多。
	// 默认留空，在面板「成员」页里按实际团队填写。
	members: [],
};

/**
 * 归一成员映射：姓名去重、别名去重、丢弃空项。
 *
 * 同一别名出现在两个成员名下时按出现顺序保留第一个——否则归属会不确定，
 * 界面也会出现「同一个人被算两次」的假象。
 *
 * @param {Array<{name?: string, gitNames?: string[]}>} list 原始成员列表
 * @returns {Array<{name: string, gitNames: string[]}>} 归一后的成员列表
 */
function normalizeMembers(list) {
	const out = [];
	const usedNames = new Set();
	const usedAliases = new Set();
	for (const item of Array.isArray(list) ? list : []) {
		if (!item || typeof item !== "object") continue;
		const name = String(item.name || "").trim();
		if (name === "" || usedNames.has(name)) continue;
		usedNames.add(name);
		const gitNames = [];
		for (const alias of Array.isArray(item.gitNames) ? item.gitNames : []) {
			const key = String(alias || "").trim();
			if (key === "" || usedAliases.has(key)) continue;
			usedAliases.add(key);
			gitNames.push(key);
		}
		out.push({ name, gitNames });
	}
	return out;
}

export function dshHome() {
	const home = process.env.DSH_HOME !== undefined && process.env.DSH_HOME !== ""
		? process.env.DSH_HOME
		: path.join(os.homedir(), ".dsh");
	return home;
}

export function dataDir() {
	return path.join(dshHome(), "plugin-data", PLUGIN_KEY);
}

export function configFile() {
	return path.join(dataDir(), "config.json");
}

export function mirrorRoot() {
	return path.join(dataDir(), "repos");
}

let writeChain = Promise.resolve();

function merge(base, patch) {
	const out = { ...base };
	for (const key of Object.keys(patch || {})) {
		const value = patch[key];
		if (value === undefined) continue;
		if (value && typeof value === "object" && !Array.isArray(value) && base[key] && typeof base[key] === "object" && !Array.isArray(base[key])) {
			out[key] = merge(base[key], value);
		} else {
			out[key] = value;
		}
	}
	return out;
}

export function normalizeConfig(raw) {
	const cfg = merge(DEFAULT_CONFIG, raw || {});
	if (!Array.isArray(cfg.repos) || cfg.repos.length === 0) cfg.repos = DEFAULT_CONFIG.repos;
	cfg.repos = cfg.repos
		.filter((repo) => repo && typeof repo.key === "string" && repo.key !== "")
		.map((repo) => ({
			key: String(repo.key),
			label: String(repo.label || repo.key),
			path: String(repo.path || ""),
			url: String(repo.url || ""),
			branches: Array.isArray(repo.branches) ? repo.branches.map(String).filter(Boolean) : [],
		}));
	cfg.lookbackDays = Math.max(1, Math.min(365, Number(cfg.lookbackDays) || 30));
	cfg.useMirror = cfg.useMirror !== false;
	cfg.members = normalizeMembers(cfg.members);
	cfg.badgeText = String(cfg.badgeText || "").replace(/\s+/g, " ").trim().slice(0, 80);
	return cfg;
}

export async function loadConfig() {
	try {
		const raw = JSON.parse(await fsp.readFile(configFile(), "utf8"));
		return normalizeConfig(raw);
	} catch {
		return normalizeConfig({});
	}
}

export function saveConfig(next) {
	const cfg = normalizeConfig(next);
	const run = async () => {
		await fsp.mkdir(dataDir(), { recursive: true });
		const tmp = configFile() + "." + process.pid + ".tmp";
		await fsp.writeFile(tmp, JSON.stringify(cfg, null, 2), "utf8");
		await fsp.rename(tmp, configFile());
		return cfg;
	};
	const nextWrite = writeChain.then(run, run);
	writeChain = nextWrite.then(() => undefined, () => undefined);
	return nextWrite;
}

/** 回传客户端时把 token 换成占位符，避免密钥出现在页面 JSON 里。 */
export function publicConfig(cfg) {
	const copy = JSON.parse(JSON.stringify(cfg));
	if (copy.gogs && copy.gogs.token) copy.gogs.token = "__SET__";
	return copy;
}
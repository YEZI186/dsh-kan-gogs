/**
 * 只读 Git 适配层。
 *
 * 原则：
 * 1. 不碰用户目录里的工作副本——统计走 plugin-data 下的 bare 镜像；
 *    工作副本只用来读「未提交改动」这类镜像看不到的状态。
 * 2. 任何 git 调用失败都降级成 ok:false，不让一个仓库拖垮整页。
 * 3. 分支显式跟踪：main 是空骨架、真实开发在 develop/* 时，只读默认分支会得出错误结论。
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { promises as fsp } from "node:fs";
import path from "node:path";
import { mirrorRoot } from "./config.js";

const exec = promisify(execFile);

const TEXT_EXT = new Set([
	"java", "ts", "tsx", "vue", "js", "jsx", "mjs", "cjs", "css", "scss", "less",
	"html", "htm", "xml", "yml", "yaml", "sql", "sh", "ps1", "json",
	"properties", "txt", "toml", "conf", "ini",
]);

// 不计入代码行数的路径：测试样例、POC 与文档目录。面板给的是代码量，
// 测试代码与文档同属「写得出来的东西」，混在一起会让数字失去参考意义。
const SKIP_SEGMENT = /(^|\/)(test|tests|__tests__|__mocks__|e2e|mocks?|fixtures?|poc|docs)\//i;
const SKIP_SUFFIX = /\.(test|spec)\.[a-z0-9]+$/i;

/**
 * 判断一个仓库内路径是否计入代码行数。
 *
 * 只按路径与后缀判断，不看文件内容——统计走 git grep 的批量结果，
 * 逐文件读内容会慢一个数量级。
 */
export function countsTowardLoc(file) {
	const name = String(file || "");
	if (!TEXT_EXT.has(extOf(name))) return false;
	if (SKIP_SEGMENT.test(name)) return false;
	if (SKIP_SUFFIX.test(name)) return false;
	return true;
}

const STATS_TTL_MS = 60 * 1000;
const statsCache = new Map();
/** 镜像拉取节流：距上次 fetch 不足该时长就复用现有镜像。 */
const FETCH_TTL_MS = 5 * 60 * 1000;
/** 每个仓库上次 fetch 的时间戳（进程内，重启后归零会重拉一次）。 */
const lastFetchAt = new Map();

function highlight(repo) {
	return repo && repo.key ? repo.key : "unknown";
}

async function execGit(args, opts = {}) {
	const { stdout } = await exec("git", args, {
		timeout: opts.timeout ?? 30000,
		maxBuffer: 64 * 1024 * 1024,
		windowsHide: true,
		encoding: "utf8",
		// 工作副本操作（提交、推送）需要指定目录；镜像操作用 --git-dir，不靠 cwd
		cwd: opts.cwd,
	});
	return String(stdout || "");
}

// 供写回流程在工作副本里执行 git；镜像那套用 --git-dir，两者互不影响
export { execGit };

export function mirrorDir(repoKey) {
	return path.join(mirrorRoot(), repoKey + ".git");
}

async function exists(target) {
	try {
		await fsp.stat(target);
		return true;
	} catch {
		return false;
	}
}

/**
 * 确保 bare 镜像存在；refresh=true 时先 fetch。
 * 首次 clone 可能要几秒到几十秒，调用方只在 /state 冷启动或 /refresh 时触发。
 */
export async function ensureMirror(repo, refresh) {
	const dir = mirrorDir(repo.key);
	const had = await exists(path.join(dir, "HEAD"));
	if (!had) {
		if (!repo.url) return { ok: false, dir, error: "未配置仓库地址" };
		await fsp.mkdir(mirrorRoot(), { recursive: true });
		try {
			await execGit(["clone", "--bare", "--quiet", repo.url, dir], { timeout: 180000 });
		} catch (error) {
			// 半截目录留着会挡住下次 clone，清掉
			await fsp.rm(dir, { recursive: true, force: true }).catch(() => undefined);
			return { ok: false, dir, error: "镜像克隆失败：" + errorText(error) };
		}
		lastFetchAt.set(repo.key, Date.now());
		return { ok: true, dir, cloned: true, fetched: true };
	}
	// 只有点「刷新」才拉取会让面板长期看着旧数据：改成按 TTL 自动拉，
	// 5 分钟内不重复拉，失败也记时间，避免连续重试拖慢打开速度。
	const last = lastFetchAt.get(repo.key) || 0;
	const stale = !refresh && Date.now() - last < FETCH_TTL_MS;
	if (stale) return { ok: true, dir, cloned: false, fetched: false };
	try {
		await execGit(["--git-dir", dir, "fetch", "--prune", "--quiet", "origin", "+refs/heads/*:refs/heads/*"], { timeout: 120000 });
		lastFetchAt.set(repo.key, Date.now());
		return { ok: true, dir, cloned: false, fetched: true };
	} catch (error) {
		lastFetchAt.set(repo.key, Date.now());
		// fetch 失败时用旧镜像继续，标 stale
		return { ok: true, dir, cloned: false, fetched: false, stale: true, error: errorText(error) };
	}
}

function errorText(error) {
	if (!error) return "未知错误";
	if (typeof error === "string") return error;
	if (error.stderr) return String(error.stderr).trim().split("\n").slice(-2).join(" ");
	return String(error.message || error);
}

function splitZ(text) {
	return String(text || "").split("\u0000").filter((item) => item !== "");
}

function extOf(file) {
	const base = file.split("/").pop() || "";
	const dot = base.lastIndexOf(".");
	return dot >= 0 ? base.slice(dot + 1).toLowerCase() : "";
}

async function listBranches(dir) {
	const out = await execGit(["--git-dir", dir, "for-each-ref", "--format=%(refname:short)", "refs/heads"]);
	return out.split("\n").map((line) => line.trim()).filter(Boolean);
}

async function branchStat(dir, branch) {
	const [countText, lastText] = await Promise.all([
		execGit(["--git-dir", dir, "rev-list", "--count", branch]),
		execGit(["--git-dir", dir, "log", "-1", "--format=%H%x1f%aI%x1f%an%x1f%s", branch]),
	]);
	const parts = lastText.replace(/\n$/, "").split("\u001f");
	return {
		name: branch,
		commits: Number(countText.trim()) || 0,
		head: parts[0] || "",
		lastAt: parts[1] || "",
		lastAuthor: parts[2] || "",
		lastSubject: parts[3] || "",
	};
}

/**
 * 行数统计：`git grep -c ""` 一次拿到每个文件的命中行数，比逐文件 `git show` 快两个数量级。
 * 只累加文本扩展名；命令失败或无输出时退化为逐文件统计（有 8 秒预算）。
 */
async function countLoc(dir, branch, files) {
	try {
		const out = await execGit(["--git-dir", dir, "grep", "-c", "", branch], { timeout: 15000 });
		const total = { loc: 0, counted: 0 };
		let matched = false;
		for (const raw of out.split("\n")) {
			const line = raw.trim();
			if (!line) continue;
			const lastColon = line.lastIndexOf(":");
			if (lastColon <= 0) continue;
			const count = Number(line.slice(lastColon + 1));
			if (!Number.isFinite(count)) continue;
			const rest = line.slice(0, lastColon);
			const firstColon = rest.indexOf(":");
			if (firstColon < 0) continue;
			// 含非 ASCII 的路径会被 git 加引号并转义，扩展名判断前先去掉首尾引号
			const file = rest.slice(firstColon + 1).replace(/^"/, "").replace(/"$/, "");
			if (!countsTowardLoc(file)) continue;
			total.loc += count;
			total.counted += 1;
			matched = true;
		}
		if (matched) return total;
	} catch {
		// 落到逐文件统计
	}
	const deadline = Date.now() + 8000;
	let total = 0;
	let counted = 0;
	for (const file of files) {
		if (counted >= 500) break;
		if (Date.now() > deadline) return { loc: null, counted };
		if (!TEXT_EXT.has(extOf(file))) continue;
		try {
			const text = await execGit(["--git-dir", dir, "show", branch + ":" + file], { timeout: 5000 });
			total += text.length === 0 ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
			counted += 1;
		} catch {
			// 单文件取不到就跳过，不影响整体
		}
	}
	return { loc: total, counted };
}

async function localState(repo) {
	if (!repo.path) return null;
	const gitDir = path.join(repo.path, ".git");
	if (!(await exists(gitDir))) return { isRepo: false };
	try {
		const [statusOut, headOut] = await Promise.all([
			execGit(["-C", repo.path, "status", "--porcelain"]),
			execGit(["-C", repo.path, "rev-parse", "--abbrev-ref", "HEAD"], { timeout: 8000 }).catch(() => ""),
		]);
		const dirty = statusOut.split("\n").filter((line) => line.trim() !== "").length;
		return { isRepo: true, dirty, branch: headOut.trim() };
	} catch {
		return { isRepo: true, dirty: null, branch: "" };
	}
}

async function readCommits(dir, branch, limit) {
	const out = await execGit([
		"--git-dir", dir, "log", "-n", String(limit), "--format=%H%x1f%aI%x1f%an%x1f%s", branch,
	]);
	return out
		.split("\n")
		.filter(Boolean)
		.map((line) => {
			const parts = line.split("\u001f");
			return { hash: parts[0] || "", at: parts[1] || "", author: parts[2] || "", subject: parts[3] || "" };
		});
}

/**
 * 采集单个仓库信息。结果带 ok 标记，失败也返回结构完整的对象。
 */
export async function collectRepo(repo, options) {
	const cacheKey = repo.key + "|" + repo.url + "|" + (repo.branches || []).join(",");
	const cached = statsCache.get(cacheKey);
	if (!options.force && cached && Date.now() - cached.at < STATS_TTL_MS) return cached.value;

	const mirror = await ensureMirror(repo, !!options.refresh);
	if (!mirror.ok) {
		const value = {
			key: repo.key,
			label: repo.label,
			ok: false,
			error: mirror.error,
			branches: [],
			primary: "",
			commits: 0,
			files: 0,
			loc: null,
			langs: [],
			authors: [],
			last: null,
			activity: [],
			recentCommits: [],
			local: await localState(repo),
			mirror: { dir: mirror.dir, cloned: false, fetched: false, stale: false },
		};
		statsCache.set(cacheKey, { at: Date.now(), value });
		return value;
	}

	const dir = mirror.dir;
	try {
		const existing = await listBranches(dir);
		const wanted = (repo.branches || []).filter((name) => existing.includes(name));
		const tracked = wanted.length > 0 ? wanted : existing;
		const branchStats = [];
		for (const branch of tracked) branchStats.push(await branchStat(dir, branch));
		branchStats.sort((a, b) => b.commits - a.commits);
		const primary = branchStats[0] ? branchStats[0].name : "";

		let filesList = [];
		if (primary) {
			filesList = splitZ(await execGit(["--git-dir", dir, "ls-tree", "-r", "--name-only", "-z", primary]));
		}

		const langs = new Map();
		for (const file of filesList) {
			const ext = extOf(file);
			if (!ext) continue;
			langs.set(ext, (langs.get(ext) || 0) + 1);
		}

		const locResult = primary ? await countLoc(dir, primary, filesList) : { loc: null, counted: 0 };

		const authorsOut = primary
			? await execGit(["--git-dir", dir, "shortlog", "-sn", primary]).catch(() => "")
			: "";
		const authors = authorsOut
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean)
			.map((line) => {
				const match = /^(\d+)\s+(.*)$/.exec(line);
				return match ? { name: match[2], commits: Number(match[1]) } : null;
			})
			.filter(Boolean);

		const lookback = Math.max(1, Number(options.lookbackDays) || 30);
		const since = new Date(Date.now() - lookback * 86400000).toISOString();
		const activityOut = primary
			? await execGit(["--git-dir", dir, "log", "--since=" + since, "--format=%ad", "--date=short", primary]).catch(() => "")
			: "";
		const activityMap = new Map();
		for (const day of activityOut.split("\n").filter(Boolean)) {
			activityMap.set(day, (activityMap.get(day) || 0) + 1);
		}
		const activity = [...activityMap.entries()]
			.map(([date, count]) => ({ date, count }))
			.sort((a, b) => a.date.localeCompare(b.date));

		const recentCommits = primary ? await readCommits(dir, primary, 120) : [];
		const value = {
			key: repo.key,
			label: repo.label,
			ok: true,
			error: "",
			branches: branchStats,
			primary,
			commits: branchStats.reduce((sum, item) => sum + item.commits, 0),
			primaryCommits: branchStats[0] ? branchStats[0].commits : 0,
			files: filesList.length,
			loc: locResult.loc,
			locCounted: locResult.counted,
			langs: [...langs.entries()]
				.map(([ext, count]) => ({ ext, count }))
				.sort((a, b) => b.count - a.count)
				.slice(0, 8),
			authors,
			last: branchStats[0]
				? { at: branchStats[0].lastAt, author: branchStats[0].lastAuthor, subject: branchStats[0].lastSubject, hash: branchStats[0].head }
				: null,
			activity,
			recentCommits,
			local: await localState(repo),
			mirror: {
				dir: mirror.dir,
				cloned: !!mirror.cloned,
				fetched: !!mirror.fetched,
				stale: !!mirror.stale,
			},
		};
		statsCache.set(cacheKey, { at: Date.now(), value });
		return value;
	} catch (error) {
		const value = {
			key: repo.key,
			label: repo.label,
			ok: false,
			error: "读取镜像失败：" + errorText(error),
			branches: [],
			primary: "",
			commits: 0,
			files: 0,
			loc: null,
			langs: [],
			authors: [],
			last: null,
			activity: [],
			recentCommits: [],
			local: await localState(repo),
			mirror: { dir, cloned: !!mirror.cloned, fetched: !!mirror.fetched, stale: !!mirror.stale },
		};
		statsCache.set(cacheKey, { at: Date.now(), value });
		return value;
	}
}

export function clearStatsCache() {
	statsCache.clear();
}

export { highlight as repoKeyOf };
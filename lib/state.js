/**
 * 汇总状态：三仓库 + TODOLIST + 阶段文档 → 一个给客户端渲染的只读视图。
 *
 * 所有结论都带来源：仓库失败标 error，镜像过期标 stale，任务提示带提交证据。
 * 不把「没读到」写成「没有」。
 */

import { loadConfig, publicConfig } from "./config.js";
import { collectRepo, clearStatsCache } from "./git.js";
import { loadTodolist, loadStages } from "./todolist.js";
import { reconcile } from "./reconcile.js";

const STATE_TTL_MS = 30 * 1000;
let lastBuild = null;

function sum(list, pick) {
	return list.reduce((total, item) => total + (Number(pick(item)) || 0), 0);
}

function latestIso(list) {
	let latest = "";
	for (const item of list) {
		if (item && item.at && String(item.at) > latest) latest = String(item.at);
	}
	return latest;
}

/**
 * 汇总三仓库出现过的提交作者，并标出归属的负责人。
 *
 * 别名到负责人的查表来自 config.members；没配别名的人 member 为 null，
 * 成员页据此列出「待归属」。
 *
 * @param {Array} repos 仓库统计（每项含 authors: [{ name, commits }]）
 * @param {Array<{name: string, gitNames: string[]}>} members 成员映射
 * @returns {Array<{name: string, commits: number, repoCount: number, member: string|null}>} 按提交数降序
 */
function buildAuthors(repos, members) {
	const ownerOf = new Map();
	for (const member of members || []) {
		for (const alias of member.gitNames || []) ownerOf.set(alias, member.name);
	}
	const merged = new Map();
	for (const repo of repos || []) {
		for (const author of repo.authors || []) {
			const name = String((author && author.name) || "").trim();
			if (name === "") continue;
			const current = merged.get(name) || { name, commits: 0, repoCount: 0 };
			current.commits += Number(author.commits) || 0;
			current.repoCount += 1;
			merged.set(name, current);
		}
	}
	return [...merged.values()]
		.map((item) => ({ ...item, member: ownerOf.get(item.name) || null }))
		.sort((a, b) => b.commits - a.commits);
}

function trimRepo(repo) {
	return {
		key: repo.key,
		label: repo.label,
		ok: repo.ok,
		error: repo.error,
		primary: repo.primary,
		commits: repo.commits,
		primaryCommits: repo.primaryCommits,
		branches: (repo.branches || []).map((branch) => ({
			name: branch.name,
			commits: branch.commits,
			lastAt: branch.lastAt,
			lastAuthor: branch.lastAuthor,
			lastSubject: branch.lastSubject,
		})),
		files: repo.files,
		loc: repo.loc,
		locCounted: repo.locCounted,
		langs: repo.langs,
		authors: repo.authors,
		last: repo.last,
		activity: repo.activity,
		recentCommits: (repo.recentCommits || []).slice(0, 15).map((commit) => ({
			hash: commit.hash,
			short: String(commit.hash || "").slice(0, 7),
			at: commit.at,
			author: commit.author,
			subject: commit.subject,
		})),
		local: repo.local,
		mirror: repo.mirror,
	};
}

export async function buildState(options = {}) {
	const force = !!options.force;
	if (!force && lastBuild && Date.now() - lastBuild.at < STATE_TTL_MS) return lastBuild.value;

	const cfg = await loadConfig();
	const repos = await Promise.all(
		cfg.repos.map((repo) =>
			collectRepo(repo, {
				force: force || !!options.refresh,
				refresh: !!options.refresh,
				lookbackDays: cfg.lookbackDays,
			}),
		),
	);
	const todolist = await loadTodolist(cfg.todolistPath);
	const stageDoc = await loadStages(cfg.stagePath);
	const now = Date.now();
	const rec = reconcile(todolist, repos, now);

	const activeStage = stageDoc.stages.find((stage) => stage.status === "进行中")
		|| stageDoc.stages.slice().reverse().find((stage) => stage.status === "已完成")
		|| null;

	const lastAt = latestIso(repos.map((repo) => repo.last));
	const warnings = [];
	for (const repo of repos) {
		if (!repo.ok) warnings.push(`${repo.label}：${repo.error}`);
		else if (repo.mirror && repo.mirror.stale) warnings.push(`${repo.label}：拉取失败，当前显示的是旧镜像`);
	}
	if (!todolist.exists) warnings.push("TODOLIST.md 读取失败：" + (todolist.error || "文件不存在"));
	if (!stageDoc.exists) warnings.push("阶段文档读取失败：" + (stageDoc.error || "文件不存在"));

	const mergedActivity = [];
	const sinceMs = now - cfg.lookbackDays * 86400000;
	for (const repo of repos) {
		for (const commit of (repo.recentCommits || [])) {
			const at = Date.parse(commit.at);
			if (!Number.isFinite(at) || at < sinceMs) continue;
			mergedActivity.push({
				repo: repo.key,
				repoLabel: repo.label,
				hash: commit.hash,
				short: String(commit.hash || "").slice(0, 7),
				at: commit.at,
				author: commit.author,
				subject: commit.subject,
			});
		}
	}
	mergedActivity.sort((a, b) => String(b.at).localeCompare(String(a.at)));

	const view = {
		ok: true,
		generatedAt: new Date(now).toISOString(),
		config: publicConfig(cfg),
		project: {
			name: cfg.projectName,
			stage: activeStage,
			stages: stageDoc.stages,
			todolist: {
				path: todolist.path,
				exists: todolist.exists,
				completion: todolist.completion,
				total: todolist.total,
				counts: todolist.counts,
				stages: (todolist.stages || []).map((stage) => ({
					title: stage.title,
					key: stage.key,
					tasks: stage.tasks.filter((task) => !task.example).map((task) => ({
						name: task.name,
						owner: task.owner,
						status: task.status,
						startDate: task.startDate,
						doneDate: task.doneDate,
						note: task.note,
						links: task.links,
						line: task.line,
						example: task.example,
					})),
				})),
			},
		},
		metrics: {
			repos: repos.length,
			reposOk: repos.filter((repo) => repo.ok).length,
			commits: sum(repos, (repo) => repo.primaryCommits),
			files: sum(repos, (repo) => repo.files),
			loc: repos.some((repo) => repo.loc !== null && repo.loc !== undefined) ? sum(repos, (repo) => (repo.loc === null || repo.loc === undefined ? 0 : repo.loc)) : null,
			docsFiles: (repos.find((repo) => repo.key === "docs") || {}).files || 0,
			lastActivityAt: lastAt,
			daysSinceActivity: lastAt ? Math.floor((now - Date.parse(lastAt)) / 86400000) : null,
			completion: todolist.completion,
			tasksTotal: todolist.total,
			tasksDone: todolist.counts["已完成"],
		},
		repos: repos.map(trimRepo),
		reconcile: {
			summary: rec.summary,
			tasks: rec.tasks.map((task) => ({
				stage: task.stage,
				name: task.name,
				owner: task.owner,
				status: task.status,
				startDate: task.startDate,
				doneDate: task.doneDate,
				note: task.note,
				line: task.line,
				label: task.label,
				evidence: {
					count: task.evidence.count,
					codeCount: task.evidence.codeCount,
					docCount: task.evidence.docCount,
					lastAt: task.evidence.lastAt,
					daysSince: task.evidence.daysSince,
					keywords: task.evidence.keywords,
					weakCount: task.evidence.weakCount,
					weakCommits: task.evidence.weakCommits,
					commits: task.evidence.commits,
				},
			})),
			lagging: rec.lagging.slice(0, 12),
			pending: rec.pending.slice(0, 12),
			stagnant: rec.stagnant.slice(0, 12),
			unproven: rec.unproven.slice(0, 12),
			consistentCount: rec.consistent.length,
		},
		activity: mergedActivity.slice(0, 20),
		timeline: mergedActivity.slice(0, 400),
		members: cfg.members,
		authors: buildAuthors(repos, cfg.members),
		warnings,
	};
	lastBuild = { at: Date.now(), value: view };
	return view;
}

export function invalidateState() {
	lastBuild = null;
	clearStatsCache();
}
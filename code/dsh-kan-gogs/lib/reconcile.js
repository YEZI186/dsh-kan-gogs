/**
 * TODOLIST 任务 ↔ Git 提交的对账。
 *
 * P0 只给证据与提示，不改任何状态。对账永远可能误判，所以每条提示都带
 * 具体提交（短哈希 + 标题 + 日期），让人一眼能复核；没有证据的任务也照实标出。
 */

const WEAK_WORDS = new Set([
	"完成", "文档", "编写", "评审", "需求", "模块", "系统", "项目", "管理",
	"环境", "部署", "配置", "测试", "上线", "设计", "数据", "接口", "清单",
	"工作", "相关", "进行", "开始", "基础", "公共", "通用", "支持", "服务",
]);

/**
 * 任务名之外的人工同义词：任务写的是业务叫法，提交写的是代码叫法。
 * 只补「同一件事的不同说法」，不补宽泛词，否则对账会变成全员命中。
 */
const SYNONYMS = [
	{ match: /骨架|壳层/, words: ["骨架", "壳层", "skeleton"] },
	{ match: /技术栈|POC/i, words: ["poc", "mybatis", "jackson", "spring boot", "boot ", "依赖版本"] },
	{ match: /字典/, words: ["字典", "dict"] },
	{ match: /参数/, words: ["参数", "param"] },
	{ match: /审计/, words: ["审计", "audit"] },
	{ match: /权限/, words: ["权限", "permission", "auth", "rbac"] },
	{ match: /接口清单|接口契约/, words: ["接口", "api", "contract"] },
	{ match: /数据模型|表结构/, words: ["数据模型", "表结构", "schema", "migration"] },
	{ match: /架构/, words: ["架构", "分层", "模块划分", "architecture"] },
	{ match: /登录/, words: ["登录", "login", "认证"] },
	{ match: /页签|标签页/, words: ["页签", "标签页", "tabs"] },
	{ match: /代码仓库|托管平台|gogs/i, words: ["gogs", "代码托管"] },
	{ match: /部署/, words: ["部署", "deploy", "nginx", "mysql", "jdk"] },
];

function tokenize(text) {
	return String(text || "")
		.replace(/[（(].*?[)）]/g, " ")
		.split(/[^\p{L}\p{N}]+/u)
		.map((word) => word.trim())
		.filter((word) => word.length >= 2 && !/^\d+$/.test(word) && !WEAK_WORDS.has(word));
}

function keywordsFor(taskName) {
	const words = new Set(tokenize(taskName));
	for (const rule of SYNONYMS) {
		if (rule.match.test(taskName)) {
			for (const word of rule.words) words.add(word);
		}
	}
	return [...words];
}

function matchCommit(subject, keywords) {
	const haystack = String(subject || "").toLowerCase();
	const hits = [];
	for (const word of keywords) {
		if (haystack.includes(String(word).toLowerCase())) hits.push(word);
	}
	return hits;
}

/**
 * @param {{stages: Array<{title:string, tasks:Array}>}} todolist
 * @param {Array<{key:string,label:string,recentCommits:Array}>} repos
 * @param {number} now
 */
export function reconcile(todolist, repos, now) {
	const commits = [];
	for (const repo of repos || []) {
		for (const commit of repo.recentCommits || []) {
			commits.push({ ...commit, repo: repo.key, repoLabel: repo.label });
		}
	}
	commits.sort((a, b) => String(b.at).localeCompare(String(a.at)));

	const tasks = [];
	for (const stage of (todolist && todolist.stages) || []) {
		for (const task of stage.tasks) {
			if (task.example) continue;
			const keywords = keywordsFor(task.name);
			const hits = [];
			for (const commit of commits) {
				const matched = matchCommit(commit.subject, keywords);
				if (matched.length > 0) hits.push({ ...commit, matched });
			}
			const lastAt = hits[0] ? hits[0].at : "";
			const daysSince = lastAt ? Math.floor((now - Date.parse(lastAt)) / 86400000) : null;
			// 文档提交不等于代码开工：docs 仓库的提交只算「文档有进展」，避免把
			// 「部署手册改了一行」误判成「生产部署已开始」。
			const codeHits = hits.filter((commit) => commit.repo !== "docs");
			const docHits = hits.filter((commit) => commit.repo === "docs");
			let label = "无判断";
			if (task.status === "已完成") label = hits.length > 0 ? "一致" : "待证";
			else if (task.status === "进行中") {
				if (codeHits.length > 0) label = daysSince !== null && daysSince > 14 ? "空转" : "一致";
				else label = docHits.length > 0 ? "待核对" : "空转";
			} else if (task.status === "未开始") {
				if (codeHits.length > 0) label = "滞后";
				else label = docHits.length > 0 ? "待核对" : "无证据";
			} else if (task.status === "阻塞") label = "阻塞";
			else label = "暂缓";
			tasks.push({
				stage: stage.title,
				name: task.name,
				owner: task.owner,
				status: task.status,
				startDate: task.startDate,
				doneDate: task.doneDate,
				note: task.note,
				line: task.line,
				keywords,
				label,
				evidence: {
					count: hits.length,
					codeCount: codeHits.length,
					docCount: docHits.length,
					lastAt,
					daysSince,
					commits: hits.slice(0, 5).map((commit) => ({
						repo: commit.repo,
						repoLabel: commit.repoLabel,
						hash: commit.hash,
						short: String(commit.hash || "").slice(0, 7),
						at: commit.at,
						author: commit.author,
						subject: commit.subject,
						matched: commit.matched,
					})),
				},
			});
		}
	}

	const summary = { 滞后: 0, 空转: 0, 待证: 0, 待核对: 0, 一致: 0, 无证据: 0, 阻塞: 0, 暂缓: 0, 无判断: 0 };
	for (const task of tasks) summary[task.label] = (summary[task.label] || 0) + 1;

	return {
		tasks,
		summary,
		lagging: tasks.filter((task) => task.label === "滞后").sort((a, b) => b.evidence.codeCount - a.evidence.codeCount),
		pending: tasks.filter((task) => task.label === "待核对"),
		stagnant: tasks.filter((task) => task.label === "空转"),
		unproven: tasks.filter((task) => task.label === "待证"),
		consistent: tasks.filter((task) => task.label === "一致"),
	};
}
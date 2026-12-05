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
	// 页面类任务：提交写的是页面内容而不是「xx 管理页」整串
	{ match: /角色管理/, words: ["角色启停", "角色列表", "用户与角色", "角色与字典"] },
	{ match: /配置管理/, words: ["配置与字典", "配置列表"] },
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

/** 纯中文串：只有这种片段才适合做字级滑窗，中英混排另行按词处理。 */
const CJK_ONLY = /^[\u4e00-\u9fa5]+$/;

/**
 * 中文按固定字宽滑窗切词。
 *
 * 中文没有空格，整串当一个关键词会导致「开发需求确定」匹配不到「归入需求确定」。
 * 3 字窗用于强匹配，2 字窗只做弱提示——2 字太容易误中（「接入」「初始化」）。
 *
 * @param text 原始文本
 * @param size 窗口字数
 * @returns 去重后的片段
 */
function nGrams(text, size) {
	const out = new Set();
	for (const chunk of String(text || "").split(/[^\p{L}\p{N}]+/u)) {
		if (!CJK_ONLY.test(chunk) || chunk.length < size) continue;
		for (let i = 0; i + size <= chunk.length; i += 1) {
			const gram = chunk.slice(i, i + size);
			if (!WEAK_WORDS.has(gram)) out.add(gram);
		}
	}
	return [...out];
}

/**
 * 判定一条提交与任务的匹配强度。
 *
 * 强匹配：原词表（整串任务名 + 分词 + 同义词）命中；或 3 字滑窗命中 **两个以上**。
 * 后者是必要的收紧：单个 3 字片段撞车率仍高（「生产基础设施初始化」对「初始化仓库」
 * 只共用一个「初始化」，属于误报）。
 * 弱匹配：只命中单个 3 字片段或 2 字片段——只做提示，不进对账结论。
 *
 * @param subject 提交标题
 * @param keywords 原词表
 * @param grams3 3 字滑窗
 * @param grams2 2 字滑窗
 * @returns {strength: "strong"|"weak"|"none", matched: string[]}
 */
function matchCommit(subject, keywords, grams3, grams2) {
	const haystack = String(subject || "").toLowerCase();
	const strong = [];
	for (const word of keywords) {
		if (haystack.includes(String(word).toLowerCase())) strong.push(word);
	}
	if (strong.length > 0) return { strength: "strong", matched: strong };

	const byGram = [];
	for (const gram of grams3) {
		if (haystack.includes(gram.toLowerCase())) byGram.push(gram);
	}
	if (byGram.length >= 2) return { strength: "strong", matched: byGram };

	const weak = byGram.slice();
	for (const gram of grams2) {
		if (haystack.includes(gram.toLowerCase())) weak.push(gram);
	}
	return weak.length > 0 ? { strength: "weak", matched: weak } : { strength: "none", matched: [] };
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

	const rows = [];
	for (const stage of (todolist && todolist.stages) || []) {
		for (const task of stage.tasks) {
			if (task.example) continue;
			const keywords = keywordsFor(task.name);
			const grams3 = nGrams(task.name, 3);
			const grams2 = nGrams(task.name, 2);
			const hits = [];
			const weakHits = [];
			for (const commit of commits) {
				const result = matchCommit(commit.subject, keywords, grams3, grams2);
				if (result.strength === "strong") hits.push({ ...commit, matched: result.matched });
				else if (result.strength === "weak") weakHits.push({ ...commit, matched: result.matched });
			}
			const lastAt = hits[0] ? hits[0].at : "";
			const daysSince = lastAt ? Math.floor((now - Date.parse(lastAt)) / 86400000) : null;
			// 文档提交不等于代码开工：docs 仓库的提交只算「文档有进展」，避免把
			// 「部署手册改了一行」误判成「生产部署已开始」。
			const codeHits = hits.filter((commit) => commit.repo !== "docs");
			const docHits = hits.filter((commit) => commit.repo === "docs");
			rows.push({ stage, task, keywords, hits, weakHits, codeHits, docHits, lastAt, daysSince });
		}
	}

	// 工作线证据：同一阶段同一 ### 工作线里其他任务的近期代码提交。
	// 任务的产出常被拆成子项，父任务名不会写进提交标题，只看自身关键词会误判空转。
	const lines = new Map();
	for (const row of rows) {
		if (!row.task.section) continue;
		const key = row.stage.title + "|" + row.task.section;
		if (!lines.has(key)) lines.set(key, []);
		lines.get(key).push(row);
	}
	const recentFrom = now - 14 * 86400000;

	/**
	 * 取同工作线里 14 天内的代码提交，供「拆分推进」与待证核对。
	 *
	 * 没有工作线的任务返回 null：它们没有可依据的拆分关系，仍按自身证据判定。
	 */
	function siblingOf(row) {
		if (!row.task.section) return null;
		const peers = lines.get(row.stage.title + "|" + row.task.section) || [];
		const seen = new Set();
		const recentCommits = [];
		const taskNames = [];
		for (const peer of peers) {
			if (peer === row) continue;
			const recent = peer.codeHits.filter((commit) => Date.parse(commit.at) >= recentFrom);
			if (recent.length === 0) continue;
			if (taskNames.indexOf(peer.task.name) < 0) taskNames.push(peer.task.name);
			for (const commit of recent) {
				if (seen.has(commit.hash)) continue;
				seen.add(commit.hash);
				recentCommits.push(commit);
			}
		}
		recentCommits.sort((a, b) => String(b.at).localeCompare(String(a.at)));
		return {
			section: row.task.section,
			count: recentCommits.length,
			lastAt: recentCommits[0] ? recentCommits[0].at : "",
			tasks: taskNames.slice(0, 5),
			commits: recentCommits.slice(0, 5).map((commit) => ({
				repo: commit.repo,
				repoLabel: commit.repoLabel,
				hash: commit.hash,
				short: String(commit.hash || "").slice(0, 7),
				at: commit.at,
				author: commit.author,
				subject: commit.subject,
			})),
		};
	}

	const tasks = [];
	for (const row of rows) {
		const sibling = siblingOf(row);
		let label = "无判断";
		if (row.task.status === "已完成") label = row.hits.length > 0 ? "一致" : "待证";
		else if (row.task.status === "进行中") {
			if (row.codeHits.length > 0) label = row.daysSince !== null && row.daysSince > 14 ? "空转" : "一致";
			// 自身没有证据、同工作线在推进：任务被拆成子项，不判空转
			else if (sibling && sibling.count > 0) label = "拆分推进";
			else label = row.docHits.length > 0 ? "待核对" : "空转";
		} else if (row.task.status === "未开始") {
			if (row.codeHits.length > 0) label = "滞后";
			else label = row.docHits.length > 0 ? "待核对" : "无证据";
		} else if (row.task.status === "阻塞") label = "阻塞";
		else label = "暂缓";
		tasks.push({
			stage: row.stage.title,
			section: row.task.section || "",
			name: row.task.name,
			owner: row.task.owner,
			status: row.task.status,
			startDate: row.task.startDate,
			doneDate: row.task.doneDate,
			note: row.task.note,
			line: row.task.line,
			keywords: row.keywords,
			label,
			evidence: {
				count: row.hits.length,
				codeCount: row.codeHits.length,
				docCount: row.docHits.length,
				lastAt: row.lastAt,
				daysSince: row.daysSince,
				keywords: row.keywords,
				weakCount: row.weakHits.length,
				weakCommits: row.weakHits.slice(0, 5).map((commit) => ({
					repo: commit.repo,
					repoLabel: commit.repoLabel,
					hash: commit.hash,
					short: String(commit.hash || "").slice(0, 7),
					at: commit.at,
					author: commit.author,
					subject: commit.subject,
					matched: commit.matched,
				})),
				commits: row.hits.slice(0, 5).map((commit) => ({
					repo: commit.repo,
					repoLabel: commit.repoLabel,
					hash: commit.hash,
					short: String(commit.hash || "").slice(0, 7),
					at: commit.at,
					author: commit.author,
					subject: commit.subject,
					matched: commit.matched,
				})),
				sibling,
			},
		});
	}
	const summary = { 滞后: 0, 空转: 0, 拆分推进: 0, 待证: 0, 待核对: 0, 一致: 0, 无证据: 0, 阻塞: 0, 暂缓: 0, 无判断: 0 };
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

// 匹配实现导出：仅供验证脚本断言双轨判定，业务代码不要直接调用
export const __match = { nGrams, matchCommit, keywordsFor };
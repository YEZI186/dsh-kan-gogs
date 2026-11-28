/**
 * 客户端 bundle 冒烟：不装进 DSH，也能验证模块格式、导出与插槽注册。
 *
 * 用假的 window / require / ctx 跑一遍 factory；组件不渲染，只保证
 * 模块级代码不抛错、apply 的行为符合约定。
 */

import assert from "node:assert/strict";
import { promises as fsp } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientPath = path.join(here, "..", "lib", "client.js");

const code = await fsp.readFile(clientPath, "utf8");
let spec = null;
const fakeWindow = {
	__ModuleLoader__: {
		load(input) { spec = input; },
	},
};

// 客户端 bundle 是脚本，不是 ESM：用 Function 放进假 window 里执行
new Function("window", code)(fakeWindow);

assert.ok(spec, "没有调用 __ModuleLoader__.load");
assert.equal(spec.id, "dsh-kan-gogs");
assert.equal(typeof spec.factory, "function");

const fakeReact = {
	useState(value) { return [value, () => {}]; },
	useEffect() {},
	useRef(value) { return { current: value }; },
	createElement() { return null; },
	Fragment: "Fragment",
};
// 结构化假 jsx：让组件返回可遍历的元素树，用来断言「点卡片 → 打开详情」的链路
const fakeJsx = {
	jsx(type, props, key) { return { type, props, key, __el: true }; },
	jsxs(type, props, key) { return { type, props, key, __el: true }; },
};

const mod = spec.factory((name) => {
	if (name === "react") return fakeReact;
	if (name === "react/jsx-runtime") return fakeJsx;
	throw new Error("未预期的依赖：" + name);
});

assert.equal(mod.name, "dsh-kan-gogs");
assert.deepEqual(mod.inject, ["slots"]);
assert.equal(typeof mod.apply, "function");
assert.equal(typeof mod.styles, "string");
assert.ok(mod.styles.includes(".kg_panel"));

const registered = [];
const ctx = {
	slots: {
		inject(name, fn) { assert.equal(name, "sidebar.footer.action"); fn(); },
		register(reg, component) {
			registered.push({ reg, component });
			return () => {};
		},
	},
};
mod.apply(ctx);
assert.equal(registered.length, 1);
assert.equal(registered[0].reg.name, "sidebar.footer.action");
assert.equal(registered[0].reg.id, "dsh-kan-gogs");
assert.equal(typeof registered[0].component, "function");

console.log("client bundle ok：id=" + spec.id + "，入口已注册到 sidebar.footer.action");

// ── 时间线排期纯函数 ────────────────────────────────────────────────────────
// 用固定「今天」避免测试随真实日期漂移；断言覆盖四种日期组合与范围计算。
assert.ok(mod.schedule, "没有导出 schedule 纯函数");
const sch = mod.schedule;
const today = new Date(2026, 10, 27); // 2026-11-27 本地零点

const d = (y, m, day) => new Date(y, m - 1, day);
assert.equal(sch.parseDay("2026-11-20").getTime(), d(2026, 11, 20).getTime(), "parseDay 按本地零点解析，不走 UTC");
assert.equal(sch.parseDay(""), null, "空字符串解析为 null");
assert.equal(sch.parseDay("2026/11/20"), null, "非 YYYY-MM-DD 解析为 null");

const both = sch.taskBar({ startDate: "2026-11-18", doneDate: "2026-11-21" }, today);
assert.equal(both.kind, "span", "起止都有 → 区间条");
assert.equal(both.start.getTime(), d(2026, 11, 18).getTime(), "区间起点 = 开始日期");
assert.equal(both.end.getTime(), d(2026, 11, 22).getTime(), "区间终点 = 完成日次日（含当天）");

const onlyDone = sch.taskBar({ startDate: "", doneDate: "2026-11-20" }, today);
assert.equal(onlyDone.kind, "milestone", "只有完成日 → 里程碑");
assert.equal(onlyDone.start.getTime(), d(2026, 11, 20).getTime(), "里程碑落在完成日");

const onlyStart = sch.taskBar({ startDate: "2026-11-24", doneDate: "" }, today);
assert.equal(onlyStart.kind, "open", "只有开始日 → 进行中条");
assert.equal(onlyStart.end.getTime(), d(2026, 11, 28).getTime(), "进行中条画到今天次日");

const none = sch.taskBar({ startDate: "", doneDate: "" }, today);
assert.equal(none.kind, "none", "都没有日期 → 不画条");

const reversed = sch.taskBar({ startDate: "2026-11-25", doneDate: "2026-11-21" }, today);
assert.ok(reversed.end > reversed.start, "开始晚于完成时仍保证正宽度");

const schedule = sch.buildSchedule(
	[
		{ stage: "一、需求", name: "甲", status: "已完成", startDate: "2026-11-18", doneDate: "2026-11-21" },
		{ stage: "一、需求", name: "乙", status: "进行中", startDate: "2026-11-24", doneDate: "" },
		{ stage: "二、设计", name: "丙", status: "已完成", startDate: "", doneDate: "2026-11-20" },
		{ stage: "二、设计", name: "丁", status: "未开始", startDate: "", doneDate: "" },
	],
	[{ title: "一、需求" }, { title: "二、设计" }],
	today,
);
assert.equal(schedule.rows.filter((row) => row.kind === "group").length, 2, "按阶段分成 2 个分组行");
assert.equal(schedule.rows.filter((row) => row.kind === "task").length, 4, "4 个任务行");
assert.deepEqual(
	schedule.rows.filter((row) => row.kind === "group").map((row) => row.done + "/" + row.total),
	["1/2", "1/2"],
	"分组行的完成数按是否已完成统计",
);
assert.ok(schedule.origin < d(2026, 11, 18), "原点早于最早开始日，左侧留出空白");
assert.ok(schedule.totalDays >= 21, "总天数不小于 21 天");
assert.ok(schedule.todayIndex > 0 && schedule.todayIndex < schedule.totalDays, "今天落在视野内");

console.log("时间线排期 ok：4 种日期组合与阶段分组断言通过");

// ── 看板 → 详情回调链路 ─────────────────────────────────────────────────────
// 历史 bug：BoardView 内部取 p.onOpen、PanelBody 传的是 onOpenTask，
// 两边对不上导致点卡片拿到 undefined。这里把整条链路跑一遍防回归。
assert.equal(typeof mod.BoardView, "function", "没有导出 BoardView");
assert.equal(typeof mod.TaskCard, "function", "没有导出 TaskCard");
assert.equal(typeof mod.PanelBody, "function", "没有导出 PanelBody");

// 遍历元素树：遇到函数组件就用其 props 执行，得到真正的 DOM 元素后再访问
const walk = (node, visit) => {
	// children 常常是数组（如 .map 的结果），必须先展开再判断元素
	if (Array.isArray(node)) {
		node.forEach((child) => walk(child, visit));
		return;
	}
	if (!node || typeof node !== "object") return;
	let current = node;
	if (current.__el && typeof current.type === "function") {
		current = current.type(current.props) || {};
	}
	if (current.__el) visit(current);
	const children = current.props ? current.props.children : null;
	if (Array.isArray(children)) children.forEach((child) => walk(child, visit));
	else if (children) walk(children, visit);
};

const fakeTask = {
	stage: "一、需求",
	name: "回归用例任务",
	owner: "张三",
	status: "进行中",
	startDate: "",
	doneDate: "2026-11-21",
	line: 3,
	label: "一致",
	evidence: { count: 0, codeCount: 0, docCount: 0, commits: [] },
};
const fakeView = {
	reconcile: { tasks: [fakeTask], summary: { 滞后: 0 } },
	project: { todolist: { stages: [{ title: "一、需求", key: "需求", tasks: [] }] } },
};

const opened = [];
// 从 PanelBody 进入（而不是直接调 BoardView），这样能覆盖「PanelBody 传参名 ↔ BoardView 取参名」这一层
const boardTree = mod.PanelBody({ tab: "board", view: fakeView, onOpenTask: (task) => opened.push(task) });

const cards = [];
walk(boardTree, (node) => {
	if (node.props && node.props.className === "kg_tcard") cards.push(node);
});
assert.equal(cards.length, 1, "看板应渲染出 1 张任务卡片");
assert.equal(typeof cards[0].props.onClick, "function", "卡片应绑定点击处理");

let clickError = null;
try {
	cards[0].props.onClick();
} catch (error) {
	clickError = error;
}
assert.equal(clickError, null, "点卡片不应抛错（onOpen 未传会是 undefined 调用）");
assert.equal(opened.length, 1, "点卡片应触发一次打开详情");
assert.equal(opened[0] && opened[0].name, "回归用例任务", "传出的应是该任务本身");

console.log("看板详情链路 ok：点卡片能触发 onOpenTask");

// ── 详情抽屉必须有内容 ───────────────────────────────────────────────────────
// 历史 bug：children 数组被放在 h(type, props, key) 的第三参数上（那是 React 的 key），
// 抽屉根节点没有子节点，表现为「能打开但一片空白」。
assert.equal(typeof mod.TaskDrawer, "function", "没有导出 TaskDrawer");

const drawerTask = {
	stage: "一、需求",
	name: "抽屉内容用例",
	owner: "李四",
	status: "进行中",
	startDate: "2026-11-24",
	doneDate: "",
	note: "备注文本",
	line: 9,
	label: "一致",
	evidence: { count: 0, codeCount: 0, docCount: 0, commits: [], lastAt: "", daysSince: null },
};
const drawerElements = [];
const drawerTree = mod.TaskDrawer({ task: drawerTask, onClose: () => {}, onSaved: () => {} });
drawerElements.push(drawerTree);

assert.ok(drawerTree && drawerTree.props, "抽屉应渲染出一个元素");
assert.equal(drawerTree.props.className, "kg_drawer", "根节点应是抽屉容器");
assert.ok(Array.isArray(drawerTree.props.children), "抽屉根节点的 children 必须是数组（放错到 key 位置会变成 undefined）");
assert.ok(drawerTree.props.children.length >= 2, "抽屉应同时含头部与正文两个子节点");
assert.equal(drawerTree.key, undefined, "children 不应被误当成 key");

const drawerParts = [];
walk(drawerTree, (node) => drawerParts.push(node.props && node.props.className));
assert.ok(drawerParts.includes("kg_drawer_h"), "抽屉应包含头部节点");
assert.ok(drawerParts.includes("kg_drawer_b"), "抽屉应包含正文节点");

const drawerBody = [];
walk(drawerTree, (node) => {
	if (node.props && node.props.className === "kg_drawer_b") drawerBody.push(node);
});
assert.equal(drawerBody.length, 1, "抽屉正文应只有一个");
assert.ok(Array.isArray(drawerBody[0].props.children) && drawerBody[0].props.children.length > 0, "抽屉正文不能为空");

console.log("详情抽屉内容 ok：头部与正文节点都在");

// ── 主题三态开关 ────────────────────────────────────────────────────────────
assert.ok(mod.theme, "没有导出主题工具");
assert.deepEqual(mod.theme.THEMES, ["auto", "light", "dark"], "三态顺序应为 跟随 → 浅色 → 深色");
assert.equal(mod.theme.nextTheme("auto"), "light", "跟随 DSH 的下一个是浅色");
assert.equal(mod.theme.nextTheme("light"), "dark", "浅色的下一个是深色");
assert.equal(mod.theme.nextTheme("dark"), "auto", "深色的下一个回到跟随 DSH");
assert.equal(mod.theme.themeLabel("auto"), "跟随 DSH", "跟随态的名称");
assert.equal(mod.theme.themeLabel("light"), "浅色", "浅色态的名称");
assert.equal(mod.theme.themeLabel("dark"), "深色", "深色态的名称");
// Node 环境没有 localStorage，loadTheme 必须回退 auto 而不是抛错
assert.equal(mod.theme.loadTheme(), "auto", "无存储时默认跟随 DSH");

assert.ok(mod.styles.includes("[data-kg-theme=light]"), "缺少浅色色板");
assert.ok(mod.styles.includes("[data-kg-theme=dark]"), "缺少深色色板");
assert.ok(mod.styles.includes("--kg-bg:#0B1220"), "深色色板没有定义背景色");
assert.ok(mod.styles.includes("--kg-text:#E2E8F0"), "深色色板没有定义文字色");

console.log("主题开关 ok：三态循环、默认回退与两套色板都在");

// ── 成员映射：作者名归属 ────────────────────────────────────────────────────
assert.equal(typeof mod.authorLabel, "function", "没有导出 authorLabel");
assert.equal(typeof mod.MembersView, "function", "没有导出 MembersView");

const members = [
	{ name: "张三", gitNames: ["zhangsan", "zhangsan-alt"] },
	{ name: "李四", gitNames: ["lisi"] },
];
assert.equal(mod.authorLabel("zhangsan", members), "张三（zhangsan）", "已映射的作者应显示负责人");
assert.equal(mod.authorLabel("zhangsan-alt", members), "张三（zhangsan-alt）", "同一负责人的第二个别名也应命中");
assert.equal(mod.authorLabel("lisi", members), "李四（lisi）", "另一个负责人的别名");
assert.equal(mod.authorLabel("stranger", members), "stranger", "未映射的作者原样返回，不猜归属");
assert.equal(mod.authorLabel("", members), "", "空作者返回空串");
assert.equal(mod.authorLabel(null, members), "", "null 不抛错");
assert.equal(mod.authorLabel("zhangsan", []), "zhangsan", "没有成员配置时原样返回");

// ── 成员页：已归属与待归属分区 ──────────────────────────────────────────────
const memberView = {
	members,
	authors: [
		{ name: "zhangsan", commits: 13, repoCount: 2, member: "张三" },
		{ name: "lisi", commits: 16, repoCount: 2, member: "李四" },
		{ name: "newbie", commits: 2, repoCount: 1, member: null },
	],
};
const membersTree = mod.MembersView({ view: memberView, onSaved: () => {} });
const memberClasses = [];
walk(membersTree, (node) => memberClasses.push(node.props && node.props.className));
assert.equal(memberClasses.filter((name) => name === "kg_member").length, 2, "应为 2 个负责人各渲染一张卡");
assert.equal(memberClasses.filter((name) => name === "kg_pend").length, 1, "只有 1 个作者待归属");
assert.equal(memberClasses.filter((name) => name === "kg_alias").length, 3, "三条别名各渲染一个 chip");

const emptyMembersTree = mod.MembersView({ view: { members: [], authors: [] }, onSaved: () => {} });
const emptyClasses = [];
walk(emptyMembersTree, (node) => emptyClasses.push(node.props && node.props.className));
assert.equal(emptyClasses.filter((name) => name === "kg_member").length, 0, "没有成员时不渲染卡片");
assert.ok(emptyClasses.includes("kg_card_s"), "空态应有提示文案");

console.log("成员映射 ok：作者归属、成员卡与待归属分区都正常");

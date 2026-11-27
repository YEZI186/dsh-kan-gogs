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
const fakeJsx = { jsx() { return null; }, jsxs() { return null; } };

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

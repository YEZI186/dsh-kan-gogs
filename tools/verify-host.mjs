/**
 * Host 路由冒烟：不启动 DSH，用假的 ctx / webServer 注册路由并调用 handler。
 * 覆盖 /health 与 /config（/state 的数据链路已由 verify.mjs 覆盖）。
 */

import assert from "node:assert/strict";
import { apply } from "../lib/index.js";

const routes = new Map();
const disposers = [];
const webCtx = {
	effect(fn) {
		const result = fn();
		assert.equal(typeof result, "function", "effect 必须返回清理函数");
		disposers.push(result);
	},
	webServer: {
		register(route) {
			routes.set(route.path, route);
			return () => { routes.delete(route.path); };
		},
	},
};

const ctx = {
	inject(names, callback) {
		assert.deepEqual(names, ["webServer"]);
		callback(webCtx);
	},
};

apply(ctx);
assert.ok(routes.has("/plugins/dsh-kan-gogs/health"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/state"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/refresh"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/config"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/task/preview"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/task/apply"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/members"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/stages"));
assert.ok(routes.has("/plugins/dsh-kan-gogs/task/commit"));
assert.equal(routes.size, 9);

function call(path, req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		const res = {
			statusCode: 0,
			headers: {},
			setHeader(name, value) { this.headers[name] = value; },
			end(body) { resolve({ status: this.statusCode, headers: this.headers, body }); },
		};
		try {
			routes.get(path).handler(req || { method: "GET", url: path, headers: {} }, res);
		} catch (error) {
			reject(error);
		}
	});
}

const health = await call("/plugins/dsh-kan-gogs/health");
assert.equal(health.status, 200);
const healthBody = JSON.parse(health.body);
assert.equal(healthBody.ok, true);
assert.equal(healthBody.name, "dsh-kan-gogs");

const config = await call("/plugins/dsh-kan-gogs/config");
assert.equal(config.status, 200);
const configBody = JSON.parse(config.body);
assert.equal(configBody.ok, true);
assert.equal(configBody.config.repos.length, 3);
assert.equal(typeof configBody.config.badgeText, "string", "config 应带 badgeText 字段");
assert.ok(Array.isArray(configBody.config.members), "config 应带 members 字段");
assert.ok(configBody.config.members.length >= 1, "默认应预置至少一个负责人");
const firstMember = configBody.config.members[0];
assert.ok(typeof firstMember.name === "string" && firstMember.name !== "", "成员姓名不能为空");
assert.ok(Array.isArray(firstMember.gitNames), "成员的 gitNames 应为数组");
const token = configBody.config.gogs.token;
assert.ok(token === "" || token === "__SET__", "token 不能明文回传：" + token);

const membersGet = await call("/plugins/dsh-kan-gogs/members", { method: "GET", url: "/plugins/dsh-kan-gogs/members", headers: {} });
assert.equal(membersGet.status, 405, "members 只接受 POST");

const membersCross = await call("/plugins/dsh-kan-gogs/members", {
	method: "POST",
	url: "/plugins/dsh-kan-gogs/members",
	headers: { origin: "http://evil.example", host: "127.0.0.1:50322" },
});
assert.equal(membersCross.status, 403, "跨源写入必须被拒绝");

const stagesGet = await call("/plugins/dsh-kan-gogs/stages", { method: "GET", url: "/plugins/dsh-kan-gogs/stages", headers: {} });
assert.equal(stagesGet.status, 405, "stages 只接受 POST");

const stagesCross = await call("/plugins/dsh-kan-gogs/stages", {
	method: "POST",
	url: "/plugins/dsh-kan-gogs/stages",
	headers: { origin: "http://evil.example", host: "127.0.0.1:50322" },
});
assert.equal(stagesCross.status, 403, "跨源写入必须被拒绝");

// 缺 stages 数组必须被挡住，否则空请求会把用户的阶段定义覆盖成空
const stagesEmpty = await call("/plugins/dsh-kan-gogs/stages", {
	method: "POST",
	url: "/plugins/dsh-kan-gogs/stages",
	headers: { host: "127.0.0.1:50322" },
	body: JSON.stringify({}),
});
assert.equal(stagesEmpty.status, 400, "缺少 stages 数组应返回 400");

const commitGet = await call("/plugins/dsh-kan-gogs/task/commit", { method: "GET", url: "/plugins/dsh-kan-gogs/task/commit", headers: {} });
assert.equal(commitGet.status, 405, "task/commit 只接受 POST");

const commitCross = await call("/plugins/dsh-kan-gogs/task/commit", {
	method: "POST",
	url: "/plugins/dsh-kan-gogs/task/commit",
	headers: { origin: "http://evil.example", host: "127.0.0.1:50322" },
});
assert.equal(commitCross.status, 403, "跨源提交必须被拒绝");

for (const dispose of disposers) dispose();
assert.equal(routes.size, 0, "清理函数应移除全部路由");

console.log("host routes ok：9 条路由注册 / 清理正常，config 掩码生效，stages 与 task/commit 校验生效");
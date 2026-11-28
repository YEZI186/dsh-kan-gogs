/**
 * 插件入口（Host 半侧）。
 *
 * 路由：/health、/state、/refresh、/task/preview、/task/apply、/task/commit、/config、/members、/stages。
 * 读仓库的部分全程只读；写入落在 TODOLIST.md、plugin-data 下的 config.json/stages.json；
 * /task/commit 是唯一的 git 写操作：只提交 TODOLIST.md 单文件，不改其它路径。
 *
 * webServer 是硬依赖：用 ctx.inject 等它就绪；写成 ctx.get 取不到就 return 的话，
 * 会出现「插件装上了但一条路由都没有」，浏览器只报空响应。
 */

import { buildState, invalidateState } from "./state.js";
import { loadConfig, saveConfig, publicConfig } from "./config.js";
import { saveStages } from "./stages.js";
import { previewTaskUpdate, applyTaskUpdate, commitAndPush } from "./todolist.js";

const NAME = "dsh-kan-gogs";
const VERSION = "0.5.0";
const API = "/plugins/" + NAME;

function sendJson(res, status, payload) {
	const body = JSON.stringify(payload);
	res.statusCode = status;
	res.setHeader("content-type", "application/json; charset=utf-8");
	res.setHeader("cache-control", "no-store");
	res.end(body);
}

function isSameOrigin(req) {
	const origin = req && req.headers ? req.headers.origin : "";
	if (!origin) return true;
	const host = (req.headers && req.headers.host) || "";
	try {
		return new URL(origin).host === host;
	} catch {
		return false;
	}
}

function readJsonBody(req, limit = 1024 * 1024) {
	return new Promise((resolve, reject) => {
		let size = 0;
		const chunks = [];
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > limit) {
				reject(new Error("请求体过大"));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => {
			if (chunks.length === 0) {
				resolve({});
				return;
			}
			try {
				resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
			} catch (error) {
				reject(new Error("JSON 解析失败：" + (error instanceof Error ? error.message : String(error))));
			}
		});
		req.on("error", reject);
	});
}

// 并发保护：两个页面同时打开时，只允许一次克隆/统计在跑
let building = null;
function getState(options) {
	if (!building) {
		building = buildState(options).finally(() => { building = null; });
	}
	return building;
}

export function apply(ctx) {
	ctx.inject(["webServer"], (webCtx) => {
		webCtx.effect(() => {
			const disposers = [
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/health",
					handler: (_req, res) => {
						sendJson(res, 200, { ok: true, name: NAME, version: VERSION });
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/state",
					handler: async (req, res) => {
						try {
							const url = String((req && req.url) || "");
							const force = /[?&]force=1/.test(url);
							const view = await getState({ force });
							sendJson(res, 200, view);
						} catch (error) {
							sendJson(res, 500, {
								ok: false,
								error: error instanceof Error ? error.message : String(error),
							});
						}
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/refresh",
					handler: async (req, res) => {
						if (!isSameOrigin(req)) {
							sendJson(res, 403, { ok: false, error: "仅允许同源请求" });
							return;
						}
						try {
							invalidateState();
							const view = await getState({ force: true, refresh: true });
							sendJson(res, 200, view);
						} catch (error) {
							sendJson(res, 500, {
								ok: false,
								error: error instanceof Error ? error.message : String(error),
							});
						}
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/task/preview",
					handler: async (req, res) => {
						if (!isSameOrigin(req)) {
							sendJson(res, 403, { ok: false, error: "仅允许同源请求" });
							return;
						}
						if ((req.method || "").toUpperCase() !== "POST") {
							sendJson(res, 405, { ok: false, error: "仅支持 POST" });
							return;
						}
						try {
							const body = await readJsonBody(req);
							const cfg = await loadConfig();
							sendJson(res, 200, await previewTaskUpdate(cfg.todolistPath, body));
						} catch (error) {
							sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) });
						}
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/task/apply",
					handler: async (req, res) => {
						if (!isSameOrigin(req)) {
							sendJson(res, 403, { ok: false, error: "仅允许同源请求" });
							return;
						}
						if ((req.method || "").toUpperCase() !== "POST") {
							sendJson(res, 405, { ok: false, error: "仅支持 POST" });
							return;
						}
						try {
							const body = await readJsonBody(req);
							const cfg = await loadConfig();
							const result = await applyTaskUpdate(cfg.todolistPath, body);
							invalidateState();
							sendJson(res, 200, result);
						} catch (error) {
							sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) });
						}
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/task/commit",
					handler: async (req, res) => {
						if (!isSameOrigin(req)) {
							sendJson(res, 403, { ok: false, error: "仅允许同源请求" });
							return;
						}
						if ((req.method || "").toUpperCase() !== "POST") {
							sendJson(res, 405, { ok: false, error: "仅支持 POST" });
							return;
						}
						try {
							const body = await readJsonBody(req);
							const cfg = await loadConfig();
							const result = await commitAndPush(cfg.todolistPath, {
								message: body && body.message,
								push: !(body && body.push === false),
							});
							invalidateState();
							sendJson(res, 200, { ok: true, ...result });
						} catch (error) {
							sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) });
						}
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/config",
					handler: async (req, res) => {
						try {
							if ((req.method || "GET").toUpperCase() === "GET") {
								const cfg = await loadConfig();
								sendJson(res, 200, { ok: true, config: publicConfig(cfg) });
								return;
							}
							if (!isSameOrigin(req)) {
								sendJson(res, 403, { ok: false, error: "仅允许同源请求" });
								return;
							}
							const body = await readJsonBody(req);
							const current = await loadConfig();
							const patch = body && body.config ? body.config : body;
							// 页面回传的 __SET__ 表示「沿用已存 token」，不能被占位符覆盖
							if (patch && patch.gogs && patch.gogs.token === "__SET__") {
								patch.gogs.token = current.gogs.token;
							}
							const next = await saveConfig({ ...current, ...patch, gogs: { ...current.gogs, ...(patch.gogs || {}) }, repos: Array.isArray(patch.repos) && patch.repos.length ? patch.repos : current.repos });
							invalidateState();
							sendJson(res, 200, { ok: true, config: publicConfig(next) });
						} catch (error) {
							sendJson(res, 400, {
								ok: false,
								error: error instanceof Error ? error.message : String(error),
							});
						}
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/members",
					handler: async (req, res) => {
						if (!isSameOrigin(req)) {
							sendJson(res, 403, { ok: false, error: "仅允许同源请求" });
							return;
						}
						if ((req.method || "").toUpperCase() !== "POST") {
							sendJson(res, 405, { ok: false, error: "仅支持 POST" });
							return;
						}
						try {
							const body = await readJsonBody(req);
							const current = await loadConfig();
							// 只认 members：其它配置走 /config，避免两个入口互相覆盖
							const patch = body && Array.isArray(body.members) ? body.members : current.members;
							const next = await saveConfig({ ...current, members: patch });
							invalidateState();
							sendJson(res, 200, { ok: true, members: next.members });
						} catch (error) {
							sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) });
						}
					},
				}),
				webCtx.webServer.register({
					kind: "exact",
					path: API + "/stages",
					handler: async (req, res) => {
						if (!isSameOrigin(req)) {
							sendJson(res, 403, { ok: false, error: "仅允许同源请求" });
							return;
						}
						if ((req.method || "").toUpperCase() !== "POST") {
							sendJson(res, 405, { ok: false, error: "仅支持 POST" });
							return;
						}
						try {
							const body = await readJsonBody(req);
							if (!body || !Array.isArray(body.stages)) {
								sendJson(res, 400, { ok: false, error: "请求体需要 stages 数组" });
								return;
							}
							const saved = await saveStages(body.stages);
							invalidateState();
							sendJson(res, 200, { ok: true, stages: saved.stages, updatedAt: saved.updatedAt });
						} catch (error) {
							sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) });
						}
					},
				}),
			];
			return () => {
				for (const dispose of disposers) {
					try {
						if (typeof dispose === "function") dispose();
					} catch {
						// 卸载阶段的失败不往外抛
					}
				}
			};
		});
	});
}

export const name = NAME;
export const version = VERSION;
/**
 * dsh-kan-gogs · Client 半侧。
 *
 * 手写 __ModuleLoader__ bundle（零构建零依赖）：侧栏一个「进度」入口，
 * 点开是浮在当前会话上的项目进度面板。
 *
 * P0 只做「总览」：三仓库状态、阶段、TODOLIST 完成度、对账提示、最近活动。
 * 看板 / 时间线 / 甘特图在 P1、P2 接入，这里先给出明确的占位，不谎称已完成。
 */

window.__ModuleLoader__.load({
	id: "dsh-kan-gogs",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var react = require("react");
		var jsx = require("react/jsx-runtime");
		// 浮层要 portal 到 body；拿不到 react-dom 时就地渲染，position:fixed 一样成立
		var reactDom = null;
		try { reactDom = require("react-dom"); } catch (e) { reactDom = null; }

		function h(type, props, key) {
			if (props !== null && props !== undefined && props.key !== undefined) {
				var next = Object.assign({}, props);
				var realKey = next.key;
				delete next.key;
				return jsx.jsxs(type, next, realKey);
			}
			return jsx.jsxs(type, props, key);
		}

		var API = "/plugins/dsh-kan-gogs";
		var PANEL_ID = "dsh-kan-gogs";

		//#region 样式
var css = [
			".kg_entry{display:flex;align-items:center;gap:8px;height:32px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#0F172A);font:inherit;font-size:13px;cursor:pointer}",
			".kg_entry:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(15,118,110,.10))}",
			".kg_entry_glyph{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;color:var(--dsw-alias-state-business-primary,#0F766E)}",
			".kg_entry_rail{justify-content:center;padding:0;width:32px}",
			".kg_nav_entry{display:flex;align-items:center;gap:8px;width:100%;border:0;background:transparent;color:inherit;font:inherit;font-size:13px;text-align:left;cursor:pointer}",
			".kg_nav_entry_plain{padding:6px 10px;min-height:32px}",
			".kg_nav_entry:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}",
			".kg_nav_glyph{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;color:var(--dsw-alias-state-business-primary,#0F766E);flex:0 0 auto}",
			".kg_nav_label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_ovl{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.42);backdrop-filter:blur(2px)}",
			".kg_panel{--kg-bg:var(--dsw-alias-bg-base,#F8FAFC);--kg-surface:var(--dsw-alias-bg-layer-1,#FFFFFF);--kg-surface2:var(--dsw-alias-bg-layer-2,#FFFFFF);--kg-border:var(--dsw-alias-border-l1,rgba(0,0,0,.08));--kg-border2:var(--dsw-alias-border-l2,rgba(0,0,0,.14));--kg-text:var(--dsw-alias-label-primary,#0F172A);--kg-text2:var(--dsw-alias-label-secondary,#64748B);--kg-text3:var(--dsw-alias-label-tertiary,#94A3B8);--kg-accent:var(--dsw-alias-state-business-primary,#0F766E);--kg-success:var(--dsw-alias-state-success-primary,#10B981);--kg-warn:var(--dsw-alias-state-warn-primary,#F59E0B);--kg-error:var(--dsw-alias-state-error-primary,#EF4444);--kg-idle:var(--dsw-alias-state-idle-primary,#94A3B8);--kg-hover:var(--dsw-alias-interactive-bg-hover,rgba(15,118,110,.10));position:relative;display:flex;flex-direction:column;width:min(1240px,calc(100vw - 88px));height:min(880px,calc(100vh - 64px));background:var(--kg-bg);border:1px solid var(--kg-border);border-radius:16px;box-shadow:0 24px 80px rgba(0,0,0,.28);overflow:hidden;color:var(--kg-text)}",
			".kg_head{display:flex;align-items:center;gap:12px;padding:14px 18px;background:var(--kg-surface);border-bottom:1px solid var(--kg-border)}",
			".kg_title{font-size:15px;font-weight:650;letter-spacing:.2px}",
			".kg_proj{font-size:12px;color:var(--kg-text2)}",
			".kg_stage{margin-left:4px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--kg-success) 14%,transparent);color:var(--kg-success);font-size:12px;font-weight:600}",
			".kg_spacer{flex:1}",
			".kg_btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border:1px solid var(--kg-border2);border-radius:8px;background:var(--kg-surface);color:var(--kg-text);font:inherit;font-size:12px;cursor:pointer}",
			".kg_btn:hover{border-color:var(--kg-accent);color:var(--kg-accent)}",
			".kg_btn:disabled{opacity:.55;cursor:default}",
			".kg_btn_primary{background:var(--dsw-alias-button-primary-fill,#0F766E);border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff)}",
			".kg_btn_primary:hover{border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff);filter:brightness(1.06)}",
			".kg_close{width:30px;height:30px;border:0;border-radius:8px;background:transparent;color:var(--kg-text2);font-size:16px;cursor:pointer}",
			".kg_close:hover{background:color-mix(in srgb,var(--kg-text) 8%,transparent);color:var(--kg-text)}",
			".kg_tabs{display:flex;gap:4px;padding:8px 18px 0;background:var(--kg-surface);border-bottom:1px solid var(--kg-border)}",
			".kg_tab{position:relative;padding:8px 12px;border:0;border-radius:8px 8px 0 0;background:transparent;color:var(--kg-text2);font:inherit;font-size:13px;cursor:pointer}",
			".kg_tab:hover{color:var(--kg-text)}",
			".kg_tab_on{color:var(--kg-accent);font-weight:650;background:var(--kg-bg)}",
			".kg_tab_on:after{content:'';position:absolute;left:10px;right:10px;bottom:-1px;height:2px;background:var(--kg-accent);border-radius:2px}",
			".kg_body{flex:1;overflow:auto;padding:16px 18px 22px}",
			".kg_sec{margin-bottom:16px}",
			".kg_sec_t{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:13px;font-weight:650;color:var(--kg-text)}",
			".kg_sec_t small{font-weight:400;color:var(--kg-text3)}",
			".kg_cards{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}",
			".kg_card{padding:12px 14px;background:var(--kg-surface);border:1px solid var(--kg-border);border-radius:12px;box-shadow:0 1px 2px rgba(0,0,0,.05)}",
			".kg_card_k{font-size:12px;color:var(--kg-text2)}",
			".kg_card_v{margin-top:4px;font-size:22px;font-weight:680;letter-spacing:.2px;color:var(--kg-text)}",
			".kg_card_s{margin-top:2px;font-size:11px;color:var(--kg-text3)}",
			".kg_grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}",
			".kg_repo{padding:12px 14px;background:var(--kg-surface);border:1px solid var(--kg-border);border-radius:12px}",
			".kg_repo_h{display:flex;align-items:baseline;gap:8px}",
			".kg_repo_n{font-size:14px;font-weight:650}",
			".kg_repo_b{margin-left:auto;padding:1px 7px;border-radius:999px;background:color-mix(in srgb,var(--kg-text) 8%,transparent);color:var(--kg-text2);font-size:11px}",
			".kg_bad{background:color-mix(in srgb,var(--kg-error) 14%,transparent);color:var(--kg-error)}",
			".kg_repo_m{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}",
			".kg_repo_m div{font-size:11px;color:var(--kg-text3)}",
			".kg_repo_m b{display:block;font-size:14px;font-weight:650;color:var(--kg-text)}",
			".kg_repo_l{margin-top:8px;font-size:11px;color:var(--kg-text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_dirty{display:inline-block;margin-top:6px;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--kg-warn) 16%,transparent);color:var(--kg-warn);font-size:10px}",
			".kg_stages{display:flex;gap:6px;flex-wrap:wrap}",
			".kg_stage_chip{display:flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--kg-border);border-radius:999px;background:var(--kg-surface);font-size:12px;color:var(--kg-text2)}",
			".kg_dot{width:7px;height:7px;border-radius:50%;background:var(--kg-idle)}",
			".kg_dot_on{background:var(--kg-accent)}",
			".kg_dot_done{background:var(--kg-success)}",
			".kg_bar{display:flex;height:22px;border-radius:6px;overflow:hidden;background:color-mix(in srgb,var(--kg-text) 10%,transparent)}",
			".kg_bar span{display:block;min-width:2px}",
			".kg_legend{display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;font-size:11px;color:var(--kg-text2)}",
			".kg_legend i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px}",
			".kg_list{display:flex;flex-direction:column;gap:6px}",
			".kg_alert{display:flex;gap:10px;padding:9px 12px;border:1px solid color-mix(in srgb,var(--kg-warn) 40%,transparent);border-radius:10px;background:color-mix(in srgb,var(--kg-warn) 10%,transparent);font-size:12px;color:var(--dsw-alias-state-warn-label,var(--kg-text))}",
			".kg_alert_bad{border-color:color-mix(in srgb,var(--kg-error) 40%,transparent);background:color-mix(in srgb,var(--kg-error) 10%,transparent);color:var(--kg-error)}",
			".kg_task{padding:9px 12px;border:1px solid var(--kg-border);border-radius:10px;background:var(--kg-surface)}",
			".kg_task_h{display:flex;align-items:center;gap:8px;font-size:12px}",
			".kg_tag{padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--kg-text) 8%,transparent);color:var(--kg-text2);font-size:10px}",
			".kg_ev{margin-top:6px;padding-left:10px;border-left:2px solid color-mix(in srgb,var(--kg-text) 12%,transparent);font-size:11px;color:var(--kg-text2)}",
			".kg_ev div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--kg-accent)}",
			".kg_act{display:grid;grid-template-columns:86px 74px 1fr;gap:8px;padding:7px 2px;border-bottom:1px dashed color-mix(in srgb,var(--kg-text) 10%,transparent);font-size:12px}",
			".kg_act:last-child{border-bottom:0}",
			".kg_act time{color:var(--kg-text3);font-size:11px}",
			".kg_act b{font-weight:600;color:var(--kg-text2)}",
			".kg_act span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_ph{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:420px;gap:10px;color:var(--kg-text3);font-size:13px;text-align:center;padding:0 24px}",
			".kg_ph b{color:var(--kg-text2);font-size:15px}",
			".kg_loading{padding:40px;text-align:center;color:var(--kg-text2);font-size:13px}",
			".kg_err{margin:16px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--kg-error) 35%,transparent);border-radius:10px;background:color-mix(in srgb,var(--kg-error) 8%,transparent);color:var(--kg-error);font-size:12px;white-space:pre-wrap}",
			".kg_toolbar{display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap}",
			".kg_input{height:30px;padding:0 10px;border:1px solid var(--kg-border2);border-radius:8px;background:var(--kg-surface);color:var(--kg-text);font:inherit;font-size:12px;min-width:190px}",
			".kg_chip{height:26px;padding:0 10px;border:1px solid var(--kg-border2);border-radius:999px;background:var(--kg-surface);font:inherit;font-size:11px;color:var(--kg-text2);cursor:pointer}",
			".kg_chip_on{border-color:var(--kg-accent);background:color-mix(in srgb,var(--kg-accent) 12%,transparent);color:var(--kg-accent)}",
			".kg_board{display:flex;gap:10px;align-items:flex-start;overflow-x:auto;padding-bottom:10px}",
			".kg_col{flex:0 0 214px;background:color-mix(in srgb,var(--kg-text) 4%,var(--kg-bg));border:1px solid var(--kg-border);border-radius:12px;padding:8px}",
			".kg_col_h{display:flex;align-items:center;gap:6px;padding:2px 4px 8px;font-size:12px;font-weight:650;color:var(--kg-text)}",
			".kg_col_n{margin-left:auto;color:var(--kg-text3);font-weight:400}",
			".kg_tcard{background:var(--kg-surface);border:1px solid var(--kg-border);border-radius:10px;padding:8px 10px;margin-bottom:6px;cursor:pointer}",
			".kg_tcard:hover{border-color:var(--kg-accent);box-shadow:0 2px 8px rgba(0,0,0,.12)}",
			".kg_tcard_n{font-size:12px;font-weight:600;line-height:1.45}",
			".kg_tcard_m{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:10px;color:var(--kg-text3);flex-wrap:wrap}",
			".kg_lb{padding:1px 6px;border-radius:999px;font-size:10px;white-space:nowrap}",
			".kg_drawer{position:absolute;top:0;right:0;bottom:0;width:min(380px,46vw);background:var(--kg-surface);border-left:1px solid var(--kg-border);box-shadow:-8px 0 24px rgba(0,0,0,.12);display:flex;flex-direction:column;z-index:2}",
			".kg_drawer_h{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--kg-border)}",
			".kg_drawer_t{font-size:13px;font-weight:650;flex:1;line-height:1.4}",
			".kg_drawer_b{flex:1;overflow:auto;padding:12px 14px;font-size:12px}",
			".kg_kv{display:grid;grid-template-columns:64px 1fr;gap:6px 10px;margin:0 0 14px}",
			".kg_kv dt{color:var(--kg-text3)}",
			".kg_kv dd{margin:0;color:var(--kg-text)}",
			".kg_day{margin-bottom:14px}",
			".kg_day_h{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:650;color:var(--kg-text);margin-bottom:6px}",
			".kg_day_h small{font-weight:400;color:var(--kg-text3)}",
			".kg_edit{display:grid;gap:10px}",
			".kg_field{display:grid;gap:4px}",
			".kg_field label{font-size:11px;color:var(--kg-text2)}",
			".kg_field input,.kg_field select,.kg_field textarea{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--kg-border2);border-radius:8px;background:var(--kg-surface2);color:var(--kg-text);font:inherit;font-size:12px}",
			".kg_field textarea{min-height:72px;resize:vertical;line-height:1.5}",
			".kg_actions{display:flex;gap:8px;justify-content:flex-end;margin-top:2px}",
			".kg_diff{border:1px solid var(--kg-border);border-radius:8px;background:var(--kg-surface2);padding:8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.6;white-space:pre-wrap;word-break:break-all}",
			".kg_diff_del{display:block;padding:2px 4px;border-radius:4px;color:var(--kg-error);background:color-mix(in srgb,var(--kg-error) 8%,transparent)}",
			".kg_diff_add{display:block;padding:2px 4px;border-radius:4px;color:var(--kg-success);background:color-mix(in srgb,var(--kg-success) 10%,transparent)}",
			".kg_hint{font-size:11px;color:var(--kg-text3);line-height:1.6}",
		].join("\n");
		//#endregion

		//#region 工具
		function fmtNum(value) {
			if (value === null || value === undefined) return "—";
			try { return Number(value).toLocaleString("zh-CN"); } catch (e) { return String(value); }
		}
		function fmtDate(iso) {
			if (!iso) return "—";
			var d = new Date(iso);
			if (isNaN(d.getTime())) return String(iso);
			return (d.getMonth() + 1) + "-" + String(d.getDate()).padStart(2, "0") + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
		}
		function fmtDay(iso) {
			if (!iso) return "—";
			var d = new Date(iso);
			if (isNaN(d.getTime())) return String(iso);
			return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
		}
		function daysText(days) {
			if (days === null || days === undefined) return "—";
			if (days <= 0) return "今天";
			return days + " 天前";
		}
		function tint(color, percent) {
			return "color-mix(in srgb, " + color + " " + percent + "%, transparent)";
		}
		function statusColor(status) {
			if (status === "已完成") return "var(--kg-success)";
			if (status === "进行中") return "var(--kg-warn)";
			if (status === "阻塞") return "var(--kg-error)";
			if (status === "暂缓") return "var(--kg-accent)";
			return "var(--kg-idle)";
		}

		function fetchJson(url, options) {
			return fetch(url, options).then(function (res) {
				return res.text().then(function (text) {
					var body = null;
					try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
					if (!res.ok) {
						throw new Error((body && body.error) || ("HTTP " + res.status));
					}
					return body;
				});
			});
		}

		function badge(status) {
			var color = statusColor(status);
			return h("span", {
				key: "b",
				className: "kg_tag",
				style: { background: tint(color, 16), color: color },
				children: status,
			});
		}
		//#endregion

		//#region 图标
		/** 里程碑：竖线 + 旗帜 + 底点，对应总览/时间线/甘特，区别于 Git 分支图标。 */
		function MilestoneIcon(p) {
			var size = (p && p.size) || 18;
			return h("svg", {
				width: size, height: size, viewBox: "0 0 24 24", fill: "none",
				stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [
					h("path", { key: "a", d: "M5 3v18" }),
					h("path", { key: "b", d: "M5 6h11l-2.5 3.5L16 13H5" }),
					h("circle", { key: "c", cx: 5, cy: 18, r: 1.3, fill: "currentColor", stroke: "none" }),
				],
			});
		}
		//#endregion

		//#region 子视图
		function MetricCards(p) {
			var m = p.metrics || {};
			var items = [
				{ k: "任务完成率", v: (m.completion || 0) + "%", s: (m.tasksDone || 0) + " / " + (m.tasksTotal || 0) + " 项" },
				{ k: "主分支提交", v: fmtNum(m.commits), s: m.reposOk + " / " + m.repos + " 仓库可用" },
				{ k: "代码行数", v: fmtNum(m.loc), s: m.loc === null ? "统计超时" : "文本文件" },
				{ k: "文档数", v: fmtNum(m.docsFiles), s: "erp-docs" },
				{ k: "最近活动", v: daysText(m.daysSinceActivity), s: fmtDate(m.lastActivityAt) },
				{ k: "对账滞后", v: fmtNum((p.reconcile && p.reconcile.summary && p.reconcile.summary["滞后"]) || 0), s: "未开始但有代码提交" },
			];
			return h("div", { className: "kg_cards", children: items.map(function (item, index) {
				return h("div", { key: index, className: "kg_card", children: [
					h("div", { key: "k", className: "kg_card_k", children: item.k }),
					h("div", { key: "v", className: "kg_card_v", children: item.v }),
					h("div", { key: "s", className: "kg_card_s", children: item.s }),
				] });
			}) });
		}

		function StageBand(p) {
			var stages = p.stages || [];
			if (stages.length === 0) return h("div", { className: "kg_card_s", children: "阶段文档未读取到" });
			return h("div", { className: "kg_stages", children: stages.map(function (stage) {
				var cls = "kg_dot" + (stage.status === "已完成" ? " kg_dot_done" : stage.status === "进行中" ? " kg_dot_on" : "");
				return h("div", { key: stage.no, className: "kg_stage_chip", title: stage.summary || "", children: [
					h("i", { key: "d", className: cls }),
					h("span", { key: "n", children: stage.no + " " + stage.name }),
					h("span", { key: "s", style: { color: "var(--kg-text3)" }, children: stage.status }),
				] });
			}) });
		}

		function RepoCard(p) {
			var repo = p.repo;
			var last = repo.last || {};
			return h("div", { className: "kg_repo", children: [
				h("div", { key: "h", className: "kg_repo_h", children: [
					h("span", { key: "n", className: "kg_repo_n", children: repo.label }),
					h("span", { key: "b", className: "kg_repo_b" + (repo.ok ? "" : " kg_bad"), children: repo.ok ? repo.primary : "不可用" }),
				] }),
				h("div", { key: "m", className: "kg_repo_m", children: [
					h("div", { key: "c", children: [h("b", { key: "v", children: fmtNum(repo.primaryCommits) }), "提交"] }),
					h("div", { key: "f", children: [h("b", { key: "v", children: fmtNum(repo.files) }), "文件"] }),
					h("div", { key: "l", children: [h("b", { key: "v", children: fmtNum(repo.loc) }), "行"] }),
				] }),
				h("div", { key: "last", className: "kg_repo_l", title: last.subject || "", children: last.at ? fmtDay(last.at) + " · " + last.author + " · " + (last.subject || "") : "暂无提交" }),
				repo.local && repo.local.dirty > 0 ? h("div", { key: "d", className: "kg_dirty", children: "本地有 " + repo.local.dirty + " 处未提交改动" }) : null,
				h("div", { key: "br", className: "kg_repo_l", children: (repo.branches || []).map(function (branch) {
					return branch.name + " (" + branch.commits + ")";
				}).join("  ·  ") }),
			] });
		}

		function TodoBar(p) {
			var counts = (p.project && p.project.todolist && p.project.todolist.counts) || {};
			var order = [
				{ key: "已完成", color: "var(--kg-success)" },
				{ key: "进行中", color: "var(--kg-warn)" },
				{ key: "阻塞", color: "var(--kg-error)" },
				{ key: "暂缓", color: "var(--kg-accent)" },
				{ key: "未开始", color: "var(--kg-idle)" },
			];
			var total = order.reduce(function (sum, item) { return sum + (counts[item.key] || 0); }, 0);
			if (total === 0) return h("div", { className: "kg_card_s", children: "TODOLIST 未读取到任务" });
			return h("div", { children: [
				h("div", { key: "bar", className: "kg_bar", children: order.map(function (item) {
					var value = counts[item.key] || 0;
					if (!value) return null;
					return h("span", { key: item.key, title: item.key + " " + value, style: { width: (value / total * 100) + "%", background: item.color } });
				}) }),
				h("div", { key: "lg", className: "kg_legend", children: order.map(function (item) {
					return h("span", { key: item.key, children: [
						h("i", { key: "i", style: { background: item.color } }),
						item.key + " " + (counts[item.key] || 0),
					] });
				}) }),
			] });
		}

		function LaggingList(p) {
			var reconcile = p.reconcile || {};
			var lagging = reconcile.lagging || [];
			var pending = reconcile.pending || [];
			var pendingNode = pending.length > 0
				? h("div", { key: "p", className: "kg_ev", style: { marginTop: "8px", paddingLeft: "0", borderLeft: "0" }, children: "仅文档有进展、待核对：" + pending.slice(0, 5).map(function (task) { return task.name; }).join("、") + (pending.length > 5 ? " 等 " + pending.length + " 项" : "") })
				: null;
			if (lagging.length === 0 && !pendingNode) return h("div", { className: "kg_card_s", children: "没有「未开始但有代码提交」的任务" });
			return h("div", { className: "kg_list", children: [
				lagging.map(function (task, index) {
					return h("div", { key: "t" + index, className: "kg_task", children: [
						h("div", { key: "h", className: "kg_task_h", children: [
							h("span", { key: "n", children: task.name }),
							badge(task.status),
							h("span", { key: "s", style: { color: "var(--kg-text3)" }, children: task.stage }),
							h("span", { key: "c", style: { marginLeft: "auto", color: "var(--kg-warn)" }, children: task.evidence.codeCount + " 条代码提交" }),
						] }),
						h("div", { key: "e", className: "kg_ev", children: task.evidence.commits.map(function (commit) {
							return h("div", { key: commit.hash, title: commit.subject, children: [
								h("span", { key: "d", children: fmtDay(commit.at) + " " }),
								h("span", { key: "r", children: commit.repoLabel + " " }),
								h("span", { key: "h", className: "kg_mono", children: commit.short + " " }),
								h("span", { key: "s", children: commit.subject }),
							] });
						}) }),
					] });
				}),
				pendingNode,
			] });
		}

		function ActivityList(p) {
			var list = p.activity || [];
			if (list.length === 0) return h("div", { className: "kg_card_s", children: "没有活动记录" });
			return h("div", { children: list.map(function (commit, index) {
				return h("div", { key: index, className: "kg_act", children: [
					h("time", { key: "t", children: fmtDay(commit.at) }),
					h("b", { key: "r", children: commit.repoLabel }),
					h("span", { key: "s", title: commit.subject, children: [
						h("span", { key: "a", className: "kg_mono", children: commit.short + " " }),
						commit.subject,
					] }),
				] });
			}) });
		}

		function labelStyle(label) {
			var map = {
				"滞后": ["--kg-warn", 16],
				"待核对": ["--kg-accent", 14],
				"一致": ["--kg-success", 14],
				"空转": ["--kg-error", 14],
				"待证": ["--kg-idle", 18],
				"无证据": ["--kg-idle", 12],
				"阻塞": ["--kg-error", 14],
				"暂缓": ["--kg-accent", 12],
			};
			var item = map[label] || ["--kg-idle", 12];
			var color = "var(" + item[0] + ")";
			return [tint(color, item[1]), color];
		}

		function LabelChip(p) {
			var pair = labelStyle(p.label);
			return h("span", { className: "kg_lb", style: { background: pair[0], color: pair[1] }, title: p.title || "", children: p.label });
		}

		function TaskCard(p) {
			var task = p.task;
			return h("div", {
				className: "kg_tcard",
				role: "button",
				tabIndex: 0,
				title: "预览 / 编辑任务",
				onClick: function () { p.onOpen(task); },
				onKeyDown: function (event) { if (event.key === "Enter") p.onOpen(task); },
				children: [
					h("div", { key: "n", className: "kg_tcard_n", children: task.name }),
					h("div", { key: "m", className: "kg_tcard_m", children: [
						badge(task.status),
						h(LabelChip, { key: "l", label: task.label }),
						task.owner ? h("span", { key: "o", children: task.owner }) : null,
						h("span", { key: "c", style: { marginLeft: "auto" }, children: task.evidence.count > 0 ? task.evidence.count + " 提交" : "无提交" }),
					] }),
				],
			});
		}

		function TaskDrawer(p) {
			var task = p.task;
			var evidence = task.evidence || { commits: [], count: 0 };
			var editingPair = react.useState(false);
			var editing = editingPair[0];
			var setEditing = editingPair[1];
			var draftPair = react.useState({ status: task.status, owner: task.owner || "", doneDate: task.doneDate || "", note: task.note || "" });
			var draft = draftPair[0];
			var setDraft = draftPair[1];
			var busyPair = react.useState(false);
			var busy = busyPair[0];
			var setBusy = busyPair[1];
			var previewPair = react.useState(null);
			var preview = previewPair[0];
			var setPreview = previewPair[1];
			var errorPair = react.useState("");
			var error = errorPair[0];
			var setError = errorPair[1];

			react.useEffect(function () {
				setEditing(false);
				setPreview(null);
				setError("");
				setDraft({ status: task.status, owner: task.owner || "", doneDate: task.doneDate || "", note: task.note || "" });
			}, [task.line, task.name]);

			function update(field, value) {
				setDraft(function (prev) {
					var next = Object.assign({}, prev);
					next[field] = value;
					return next;
				});
			}
			function startEdit() {
				setDraft({ status: task.status, owner: task.owner || "", doneDate: task.doneDate || "", note: task.note || "" });
				setPreview(null);
				setError("");
				setEditing(true);
			}
			function cancelEdit() {
				setEditing(false);
				setPreview(null);
				setError("");
			}
			function doPreview() {
				setBusy(true);
				setError("");
				fetchJson(API + "/task/preview", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ line: task.line, name: task.name, patch: draft }),
				}).then(function (res) {
					setPreview(res);
				}).catch(function (err) {
					setError(String(err && err.message ? err.message : err));
				}).finally(function () { setBusy(false); });
			}
			function doApply() {
				if (!preview) return;
				setBusy(true);
				setError("");
				fetchJson(API + "/task/apply", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ line: task.line, name: task.name, patch: draft, fileHash: preview.fileHash }),
				}).then(function () {
					if (p.onSaved) p.onSaved();
					p.onClose();
				}).catch(function (err) {
					setError(String(err && err.message ? err.message : err));
				}).finally(function () { setBusy(false); });
			}

			var head = h("div", { key: "h", className: "kg_drawer_h", children: [
				h("div", { key: "t", className: "kg_drawer_t", children: task.name }),
				h("button", { key: "c", type: "button", className: "kg_close", "aria-label": "关闭详情", onClick: p.onClose, children: "✕" }),
			] });

			var errorNode = error ? h("div", { key: "err", className: "kg_err", style: { margin: "0 0 10px" }, children: error }) : null;

			if (preview) {
				return h("div", { className: "kg_drawer", onClick: function (event) { event.stopPropagation(); } }, [
					head,
					h("div", { key: "b", className: "kg_drawer_b", children: [
						errorNode,
						h("div", { key: "t", className: "kg_sec_t", children: ["确认修改", h("small", { key: "s", children: "TODOLIST 第 " + preview.line + " 行" })] }),
						h("div", { key: "d", className: "kg_diff", children: [
							h("span", { key: "del", className: "kg_diff_del", children: "- " + preview.old.line }),
							h("span", { key: "add", className: "kg_diff_add", children: "+ " + preview.next.line }),
						] }),
						(preview.warnings && preview.warnings.length > 0) ? h("div", { key: "w", className: "kg_hint", style: { marginTop: "8px" }, children: preview.warnings.join("；") }) : null,
						h("div", { key: "a", className: "kg_actions", style: { marginTop: "14px" }, children: [
							h("button", { key: "back", type: "button", className: "kg_btn", disabled: busy, onClick: function () { setPreview(null); }, children: "返回编辑" }),
							h("button", { key: "ok", type: "button", className: "kg_btn kg_btn_primary", disabled: busy, onClick: doApply, children: busy ? "写入中…" : "确认写入" }),
						] }),
					] }),
				]);
			}

			if (editing) {
				return h("div", { className: "kg_drawer", onClick: function (event) { event.stopPropagation(); } }, [
					head,
					h("div", { key: "b", className: "kg_drawer_b", children: [
						errorNode,
						h("div", { key: "f", className: "kg_edit", children: [
							h("div", { key: "status", className: "kg_field", children: [
								h("label", { key: "l", children: "状态" }),
								h("select", {
									key: "i", value: draft.status,
									onChange: function (event) { update("status", event.target.value); },
									children: ["未开始", "进行中", "阻塞", "已完成", "暂缓"].map(function (item) {
										return h("option", { key: item, value: item, children: item });
									}),
								}),
							] }),
							h("div", { key: "owner", className: "kg_field", children: [
								h("label", { key: "l", children: "负责人" }),
								h("input", { key: "i", value: draft.owner, placeholder: "未指定", onChange: function (event) { update("owner", event.target.value); } }),
							] }),
							h("div", { key: "date", className: "kg_field", children: [
								h("label", { key: "l", children: "完成日期" }),
								h("input", { key: "i", type: "date", value: draft.doneDate, onChange: function (event) { update("doneDate", event.target.value); } }),
							] }),
							h("div", { key: "note", className: "kg_field", children: [
								h("label", { key: "l", children: "说明" }),
								h("textarea", { key: "i", value: draft.note, placeholder: "可留空；支持 <br> 与 Markdown 链接", onChange: function (event) { update("note", event.target.value); } }),
							] }),
						] }),
						h("div", { key: "a", className: "kg_actions", style: { marginTop: "14px" }, children: [
							h("button", { key: "cancel", type: "button", className: "kg_btn", disabled: busy, onClick: cancelEdit, children: "取消" }),
							h("button", { key: "save", type: "button", className: "kg_btn kg_btn_primary", disabled: busy, onClick: doPreview, children: busy ? "计算中…" : "保存" }),
						] }),
						h("div", { key: "hint", className: "kg_hint", style: { marginTop: "10px" }, children: "保存前会显示 diff；只写回 TODOLIST.md，不自动 git commit。" }),
					] }),
				]);
			}

			return h("div", { className: "kg_drawer", onClick: function (event) { event.stopPropagation(); } }, [
				head,
				h("div", { key: "b", className: "kg_drawer_b", children: [
					h("dl", { key: "kv", className: "kg_kv", children: [
						h("dt", { key: "s1", children: "阶段" }), h("dd", { key: "v1", children: task.stage }),
						h("dt", { key: "s2", children: "状态" }), h("dd", { key: "v2", children: task.status }),
						h("dt", { key: "s3", children: "对账" }), h("dd", { key: "v3", children: h(LabelChip, { label: task.label }) }),
						h("dt", { key: "s4", children: "负责人" }), h("dd", { key: "v4", children: task.owner || "未指定" }),
						h("dt", { key: "s5", children: "完成日期" }), h("dd", { key: "v5", children: task.doneDate || "—" }),
						h("dt", { key: "s6", children: "TODOLIST" }), h("dd", { key: "v6", children: "第 " + task.line + " 行" }),
					] }),
					task.note ? h("div", { key: "note", className: "kg_hint", style: { marginBottom: "12px" }, children: task.note }) : null,
					h("div", { key: "edit", className: "kg_actions", style: { justifyContent: "flex-start", marginBottom: "14px" }, children: [
						h("button", { key: "e", type: "button", className: "kg_btn", onClick: startEdit, children: "编辑任务" }),
					] }),
					h("div", { key: "et", className: "kg_sec_t", children: ["提交证据", h("small", { key: "s", children: "代码 " + evidence.codeCount + " · 文档 " + evidence.docCount })] }),
					evidence.commits.length === 0
						? h("div", { key: "e0", className: "kg_card_s", children: "没有命中任何提交。对账只做提示，可能是任务名与提交写法差异，需人工核对。" })
						: h("div", { key: "e1", className: "kg_ev", children: evidence.commits.map(function (commit) {
							return h("div", { key: commit.hash, title: commit.subject, children: [
								h("span", { key: "d", children: fmtDay(commit.at) + " " }),
								h("span", { key: "r", children: commit.repoLabel + " " }),
								h("span", { key: "h", className: "kg_mono", children: commit.short + " " }),
								h("span", { key: "s", children: commit.subject }),
							] });
						}) }),
				] }),
			]);
		}
		function BoardView(p) {
			var view = p.view;
			var tasks = (view.reconcile && view.reconcile.tasks) || [];
			var stages = (view.project.todolist && view.project.todolist.stages) || [];
			var qPair = react.useState("");
			var q = qPair[0];
			var setQ = qPair[1];
			var lagPair = react.useState(false);
			var onlyLag = lagPair[0];
			var setOnlyLag = lagPair[1];

			var keyword = q.trim().toLowerCase();
			var filtered = tasks.filter(function (task) {
				if (onlyLag && task.label !== "滞后") return false;
				if (!keyword) return true;
				return (task.name + " " + task.owner + " " + task.stage).toLowerCase().indexOf(keyword) >= 0;
			});
			var byStage = {};
			stages.forEach(function (stage) { byStage[stage.title] = []; });
			filtered.forEach(function (task) {
				if (!byStage[task.stage]) byStage[task.stage] = [];
				byStage[task.stage].push(task);
			});
			var columns = stages.length > 0 ? stages.map(function (stage) { return { title: stage.title, key: stage.key, tasks: byStage[stage.title] || [] }; }) : Object.keys(byStage).map(function (title) { return { title: title, key: title, tasks: byStage[title] }; });

			return h("div", { children: [
				h("div", { key: "t", className: "kg_toolbar", children: [
					h("input", {
						key: "q", className: "kg_input", value: q, placeholder: "搜索任务 / 负责人",
						onChange: function (event) { setQ(event.target.value); },
					}),
					h("button", {
						key: "l", type: "button", className: "kg_chip" + (onlyLag ? " kg_chip_on" : ""),
						onClick: function () { setOnlyLag(!onlyLag); },
						children: "只看滞后（" + ((view.reconcile.summary && view.reconcile.summary["滞后"]) || 0) + "）",
					}),
					h("span", { key: "c", style: { color: "var(--kg-text3)", fontSize: "11px" }, children: "共 " + filtered.length + " 项 · 点击卡片看证据" }),
				] }),
				h("div", { key: "b", className: "kg_board", children: columns.map(function (column) {
					var done = column.tasks.filter(function (task) { return task.status === "已完成"; }).length;
					return h("div", { key: column.title, className: "kg_col", children: [
						h("div", { key: "h", className: "kg_col_h", children: [
							h("span", { key: "n", children: column.key }),
							h("span", { key: "c", className: "kg_col_n", children: done + "/" + column.tasks.length }),
						] }),
						column.tasks.length === 0
							? h("div", { key: "e", className: "kg_card_s", style: { padding: "6px 4px" }, children: "暂无任务" })
							: column.tasks.map(function (task) { return h(TaskCard, { key: task.line, task: task, onOpen: p.onOpen }); }),
					] });
				}) }),
			] });
		}

		function TimelineView(p) {
			var all = p.view.timeline || [];
			var repoPair = react.useState("all");
			var repo = repoPair[0];
			var setRepo = repoPair[1];
			var qPair = react.useState("");
			var q = qPair[0];
			var setQ = qPair[1];

			var repos = [];
			all.forEach(function (commit) { if (repos.indexOf(commit.repoLabel) < 0) repos.push(commit.repoLabel); });
			var keyword = q.trim().toLowerCase();
			var list = all.filter(function (commit) {
				if (repo !== "all" && commit.repoLabel !== repo) return false;
				if (!keyword) return true;
				return (commit.subject + " " + commit.author + " " + commit.repoLabel).toLowerCase().indexOf(keyword) >= 0;
			});

			var days = [];
			var lastDate = "";
			list.forEach(function (commit) {
				var date = fmtDay(commit.at);
				if (date !== lastDate) {
					days.push({ date: date, commits: [] });
					lastDate = date;
				}
				days[days.length - 1].commits.push(commit);
			});

			return h("div", { children: [
				h("div", { key: "t", className: "kg_toolbar", children: [
					h("button", { key: "all", type: "button", className: "kg_chip" + (repo === "all" ? " kg_chip_on" : ""), onClick: function () { setRepo("all"); }, children: "全部仓库" }),
					repos.map(function (name) {
						return h("button", { key: name, type: "button", className: "kg_chip" + (repo === name ? " kg_chip_on" : ""), onClick: function () { setRepo(name); }, children: name });
					}),
					h("input", { key: "q", className: "kg_input", value: q, placeholder: "搜索提交 / 作者", onChange: function (event) { setQ(event.target.value); } }),
					h("span", { key: "c", style: { color: "var(--kg-text3)", fontSize: "11px" }, children: list.length + " 条提交 · 近 30 天" }),
				] }),
				list.length === 0
					? h("div", { key: "e", className: "kg_ph", children: "没有符合条件的提交" })
					: h("div", { key: "d", children: days.map(function (day) {
						return h("div", { key: day.date, className: "kg_day", children: [
							h("div", { key: "h", className: "kg_day_h", children: [
								h("span", { key: "d", children: day.date }),
								h("small", { key: "c", children: day.commits.length + " 条" }),
							] }),
							day.commits.map(function (commit, index) {
								return h("div", { key: index, className: "kg_act", children: [
									h("time", { key: "t", children: fmtDate(commit.at) }),
									h("b", { key: "r", children: commit.repoLabel }),
									h("span", { key: "s", title: commit.subject, children: [
										h("span", { key: "h", className: "kg_mono", children: commit.short + " " }),
										commit.subject,
										h("span", { key: "a", style: { color: "var(--kg-text3)" }, children: " · " + commit.author }),
									] }),
								] });
							}),
						] });
					}) }),
			] });
		}

		function Placeholder(p) {
			return h("div", { className: "kg_ph", children: [
				h("b", { key: "t", children: p.title }),
				h("span", { key: "d", children: p.desc }),
			] });
		}
		//#endregion

		//#region 面板
		function Overview(p) {
			var view = p.view;
			return h("div", { children: [
				h("div", { key: "c", className: "kg_sec", children: h(MetricCards, { metrics: view.metrics, reconcile: view.reconcile }) }),
				(view.warnings && view.warnings.length) ? h("div", { key: "w", className: "kg_sec", children: h("div", { className: "kg_list", children: view.warnings.map(function (text, index) {
					return h("div", { key: index, className: "kg_alert", children: ["⚠ ", text] });
				}) }) }) : null,
				h("div", { key: "st", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["阶段", h("small", { key: "s", children: "来自《开发周期与阶段划分》" })] }),
					h(StageBand, { key: "b", stages: view.project.stages }),
				] }),
				h("div", { key: "rp", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["仓库", h("small", { key: "s", children: "只读镜像，不改工作副本" })] }),
					h("div", { key: "g", className: "kg_grid3", children: view.repos.map(function (repo) {
						return h(RepoCard, { key: repo.key, repo: repo });
					}) }),
				] }),
				h("div", { key: "td", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["TODOLIST", h("small", { key: "s", children: view.project.todolist.path })] }),
					h(TodoBar, { key: "b", project: view.project }),
				] }),
				h("div", { key: "lg", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["对账提示", h("small", { key: "s", children: "未开始但有代码提交，建议核对后更新 TODOLIST" })] }),
					h(LaggingList, { key: "b", reconcile: view.reconcile }),
				] }),
				h("div", { key: "ac", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["最近活动", h("small", { key: "s", children: "三仓库近期提交" })] }),
					h(ActivityList, { key: "b", activity: view.activity }),
				] }),
			] });
		}

		function PanelBody(p) {
			var tab = p.tab;
			if (tab === "board") {
				return h(BoardView, { view: p.view, onOpen: p.onOpenTask });
			}
			if (tab === "timeline") {
				return h(TimelineView, { view: p.view });
			}
			if (tab === "gantt") {
				return h(Placeholder, { title: "甘特图（P2）", desc: "按任务实际区间画条、完成日期画里程碑；计划日期需 TODOLIST 增列后再做计划 vs 实际。" });
			}
			return h(Overview, { view: p.view });
		}

		function Overlay(p) {
			var tabPair = react.useState("overview");
			var tab = tabPair[0];
			var setTab = tabPair[1];
			var viewPair = react.useState(null);
			var view = viewPair[0];
			var setView = viewPair[1];
			var errPair = react.useState("");
			var err = errPair[0];
			var setErr = errPair[1];
			var busyPair = react.useState(false);
			var busy = busyPair[0];
			var setBusy = busyPair[1];
			var selectedPair = react.useState(null);
			var selected = selectedPair[0];
			var setSelected = selectedPair[1];
			var mounted = react.useRef(true);

			react.useEffect(function () {
				mounted.current = true;
				return function () { mounted.current = false; };
			}, []);

			function load(force) {
				setBusy(true);
				setErr("");
				fetchJson(API + "/state" + (force ? "?force=1" : ""))
					.then(function (data) {
						if (!mounted.current) return;
						setView(data);
					})
					.catch(function (error) {
						if (!mounted.current) return;
						setErr(String(error && error.message ? error.message : error));
					})
					.finally(function () {
						if (mounted.current) setBusy(false);
					});
			}

			react.useEffect(function () {
				load(false);
			}, []);

			react.useEffect(function () {
				function onKey(event) {
					if (event.key === "Escape") p.onClose();
				}
				document.addEventListener("keydown", onKey);
				return function () { document.removeEventListener("keydown", onKey); };
			}, []);

			var stage = view && view.project && view.project.stage;
			var title = h("div", { key: "t", className: "kg_head", children: [
				h("div", { key: "l", children: [
					h("div", { key: "a", className: "kg_title", children: "Gogs 项目进度" }),
					h("div", { key: "b", className: "kg_proj", children: (view && view.project && view.project.name) || "示例项目 ERP" }),
				] }),
				stage ? h("span", { key: "s", className: "kg_stage", children: "阶段 " + stage.no + " · " + stage.name }) : null,
				h("div", { key: "sp", className: "kg_spacer" }),
				view && view.generatedAt ? h("span", { key: "g", className: "kg_proj", children: "更新于 " + fmtDate(view.generatedAt) }) : null,
				h("button", {
					key: "rf", type: "button", className: "kg_btn", disabled: busy,
					onClick: function () {
						setBusy(true); setErr("");
						fetchJson(API + "/refresh", { method: "POST" })
							.then(function (data) { if (mounted.current) setView(data); })
							.catch(function (error) { if (mounted.current) setErr(String(error && error.message ? error.message : error)); })
							.finally(function () { if (mounted.current) setBusy(false); });
					},
					children: busy ? "刷新中…" : "刷新",
				}),
				h("button", { key: "c", type: "button", className: "kg_close", "aria-label": "关闭", title: "关闭", onClick: p.onClose, children: "✕" }),
			] });

			var tabs = h("div", { key: "tabs", className: "kg_tabs", children: [
				{ id: "overview", label: "总览" },
				{ id: "board", label: "任务看板" },
				{ id: "timeline", label: "时间线" },
				{ id: "gantt", label: "甘特图" },
			].map(function (item) {
				return h("button", {
					key: item.id, type: "button",
					className: "kg_tab" + (tab === item.id ? " kg_tab_on" : ""),
					onClick: function () { setTab(item.id); },
					children: item.label,
				});
			}) });

			var body = null;
			if (err) body = h("div", { key: "b", className: "kg_err", children: "加载失败：" + err });
			else if (!view) body = h("div", { key: "b", className: "kg_loading", children: "正在读取三仓库与 TODOLIST…" });
			else body = h("div", { key: "b", className: "kg_body", children: h(PanelBody, { tab: tab, view: view, onOpenTask: setSelected }) });

			var panel = h("div", {
				className: "kg_panel", role: "dialog", "aria-modal": "true", "aria-label": "Gogs 项目进度",
				onClick: function (event) { event.stopPropagation(); },
				children: [title, tabs, body, selected ? h(TaskDrawer, { key: "d", task: selected, onClose: function () { setSelected(null); }, onSaved: function () { load(true); } }) : null],
			});

			var tree = h("div", { className: "kg_ovl", onClick: p.onClose, children: panel });
			if (reactDom && typeof document !== "undefined") return reactDom.createPortal(tree, document.body);
			return tree;
		}

		function Entry(props) {
			var openPair = react.useState(false);
			var open = openPair[0];
			var setOpen = openPair[1];
			var hostPair = react.useState(null);
			var host = hostPair[0];
			var setHost = hostPair[1];
			var clsPair = react.useState("");
			var cls = clsPair[0];
			var setCls = clsPair[1];
			var compactPair = react.useState(false);
			var compact = compactPair[0];
			var setCompact = compactPair[1];

			react.useEffect(function () {
				if (!reactDom || typeof document === "undefined") return undefined;
				var created = null;
				var mo = null;
				var ro = null;
				var timer = null;
				var tries = 0;

				function findNav() {
					return document.querySelector('nav[class*="panelList"]');
				}
				function findMore(nav) {
					return nav ? nav.querySelector('button[aria-haspopup="menu"]') : null;
				}
				/** More 可能被 Menu 包一层：取它落在 nav 下的那个直接子节点作锚点。 */
				function anchorOf(nav, more) {
					if (!more) return null;
					var node = more;
					while (node && node.parentNode && node.parentNode !== nav) node = node.parentNode;
					return node && node.parentNode === nav ? node : null;
				}
				function readCls(nav, more) {
					var row = more || nav.querySelector('[class*="panelRow"]');
					return row ? String(row.className || "").split(/\s+/).filter(function (name) {
						return name && name.indexOf("panelActive") < 0;
					}).join(" ") : "";
				}
				function syncWidth(nav) {
					var next = nav.clientWidth < 120;
					setCompact(function (prev) { return prev === next ? prev : next; });
				}
				function place(nav) {
					if (!created) {
						created = document.createElement("div");
						created.setAttribute("data-kg-entry-host", "true");
						// display:contents：按钮直接参与 nav 的 flex 布局，不额外套一层盒
						created.style.display = "contents";
					}
					var more = findMore(nav);
					var anchor = anchorOf(nav, more);
					if (created.parentNode !== nav || (anchor && created.nextSibling !== anchor)) {
						if (anchor) nav.insertBefore(created, anchor);
						else nav.appendChild(created);
					}
					var nextCls = readCls(nav, more);
					setCls(function (prev) { return prev === nextCls ? prev : nextCls; });
					syncWidth(nav);
					setHost(created);
					if (ro) {
						ro.disconnect();
						ro.observe(nav);
					}
				}
				function sync() {
					var nav = findNav();
					if (!nav) return false;
					place(nav);
					return true;
				}
				function attempt() {
					if (sync()) return;
					if (++tries > 40) return;
					timer = setTimeout(attempt, 50);
				}
				attempt();

				if (typeof MutationObserver === "function") {
					mo = new MutationObserver(function () {
						var nav = findNav();
						if (!nav) return;
						// 只认「自己被甩出文档」或「More 位置变了」；不做末位自我纠正，避免与其它入口插件互搬
						if (!created || !created.isConnected) { place(nav); return; }
						var more = findMore(nav);
						if (more && anchorOf(nav, more) && created.nextSibling !== anchorOf(nav, more)) place(nav);
					});
					mo.observe(document.body, { childList: true, subtree: true });
				}
				if (typeof ResizeObserver === "function") {
					ro = new ResizeObserver(function () {
						var nav = findNav();
						if (nav) syncWidth(nav);
					});
					var initialNav = findNav();
					if (initialNav) ro.observe(initialNav);
				}

				return function () {
					if (timer) clearTimeout(timer);
					if (mo) mo.disconnect();
					if (ro) ro.disconnect();
					if (created && created.parentNode) created.parentNode.removeChild(created);
				};
			}, []);

			var navButton = h("button", {
				type: "button",
				className: (cls ? cls + " " : "kg_nav_entry_plain ") + "kg_nav_entry",
				"aria-label": "项目进度",
				title: "项目进度",
				"data-kg-entry": "true",
				onClick: function () { setOpen(true); },
				children: [
					h("span", { key: "g", className: "kg_nav_glyph", children: h(MilestoneIcon, { size: 18 }) }),
					compact ? null : h("span", { key: "l", className: "kg_nav_label", children: "项目进度" }),
				],
			});

			// 找不到侧栏面板列表时退回页脚常驻插槽，功能不变
			var fallback = h("button", {
				type: "button",
				className: "kg_entry kg_entry_rail",
				"aria-label": "项目进度",
				title: "项目进度",
				onClick: function () { setOpen(true); },
				children: h("span", { key: "g", className: "kg_entry_glyph", children: h(MilestoneIcon, { size: 18 }) }),
			});

			return h(react.Fragment, { children: [
				host ? reactDom.createPortal(navButton, host) : fallback,
				open ? h(Overlay, { key: "o", onClose: function () { setOpen(false); } }) : null,
			] });
		}
		//#endregion

		//#region 插件体
		var inject = ["slots"];

		function apply(ctx) {
			// 样式随插件体注入：宿主不保证会渲染 exports.styles，自己挂最稳
			try {
				if (typeof document !== "undefined" && !document.getElementById("dsh-kan-gogs-style")) {
					var tag = document.createElement("style");
					tag.id = "dsh-kan-gogs-style";
					tag.textContent = css;
					document.head.appendChild(tag);
				}
			} catch (e) {
				// 无 DOM 环境（测试）时跳过
			}
			ctx.slots.inject("sidebar.footer.action", function () {
				return ctx.slots.register({ name: "sidebar.footer.action", id: PANEL_ID, order: 12, label: "项目进度" }, Entry);
			});
		}

		exports.name = "dsh-kan-gogs";
		exports.PANEL_ID = PANEL_ID;
		exports.Entry = Entry;
		exports.Overlay = Overlay;
		exports.apply = apply;
		exports.inject = inject;
		exports.styles = css;
		return module.exports;
	},
});
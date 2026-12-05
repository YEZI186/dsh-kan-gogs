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
			".kg_panel[data-kg-theme=light]{--kg-bg:#F8FAFC;--kg-surface:#FFFFFF;--kg-surface2:#FFFFFF;--kg-border:rgba(15,23,42,.10);--kg-border2:rgba(15,23,42,.16);--kg-text:#0F172A;--kg-text2:#64748B;--kg-text3:#94A3B8;--kg-accent:#0F766E;--kg-success:#10B981;--kg-warn:#F59E0B;--kg-error:#EF4444;--kg-idle:#94A3B8;--kg-hover:rgba(15,118,110,.10)}",
			".kg_panel[data-kg-theme=dark]{--kg-bg:#0B1220;--kg-surface:#151E2E;--kg-surface2:#1C2740;--kg-border:rgba(255,255,255,.10);--kg-border2:rgba(255,255,255,.18);--kg-text:#E2E8F0;--kg-text2:#94A3B8;--kg-text3:#64748B;--kg-accent:#2DD4BF;--kg-success:#34D399;--kg-warn:#FBBF24;--kg-error:#F87171;--kg-idle:#64748B;--kg-hover:rgba(45,212,191,.14)}",
			".kg_btn.kg_btn_icon{width:30px;padding:0;font-size:14px;line-height:1;justify-content:center}",
			".kg_head{display:flex;align-items:center;gap:12px;padding:14px 18px;background:var(--kg-surface);border-bottom:1px solid var(--kg-border)}",
			".kg_title{font-size:15px;font-weight:650;letter-spacing:.2px}",
			".kg_proj{font-size:12px;color:var(--kg-text2)}",
			".kg_stage{margin-left:4px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--kg-success) 14%,transparent);color:var(--kg-success);font-size:12px;font-weight:600;max-width:min(680px,54vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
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
			".kg_main{flex:1;min-height:0;min-width:0;position:relative;display:flex}",
			".kg_body{flex:1;min-width:0;overflow:auto;padding:16px 18px 22px;box-sizing:border-box}",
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
			".kg_ok{display:flex;align-items:center;gap:6px;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--kg-success) 12%,transparent);color:var(--kg-success);font-size:12px;font-weight:600}",
			".kg_stage_btn{cursor:pointer}",
			".kg_stage_btn:hover{background:color-mix(in srgb,var(--kg-success) 22%,transparent)}",
			".kg_stage_add{border:1px dashed color-mix(in srgb,var(--kg-text) 25%,transparent);background:transparent;color:var(--kg-text3);font:inherit;font-size:12px;cursor:pointer}",
			".kg_stage_add:hover{border-color:var(--kg-accent);color:var(--kg-accent)}",
			".kg_badge_input{margin-left:4px;height:28px;width:min(420px,42vw);font-size:12px}",
			".kg_stage_chip.kg_stage_manual{border-color:color-mix(in srgb,var(--kg-warn) 45%,transparent)}",
			".kg_stage_flag{font-size:10px;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--kg-warn) 16%,transparent);color:var(--kg-warn)}",
			".kg_stage_bad{font-size:10px;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--kg-error) 16%,transparent);color:var(--kg-error)}",
			".kg_stage_editor{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--kg-border);border-radius:10px;background:var(--kg-surface)}",
			".kg_stage_editor_h{font-size:11px;color:var(--kg-text3);line-height:1.6}",
			".kg_stage_row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 0;border-bottom:1px dashed color-mix(in srgb,var(--kg-text) 10%,transparent)}",
			".kg_stage_row:last-of-type{border-bottom:0}",
			// 名称与状态下拉固定宽度，把剩余空间让给绑定区（那里内容最多）
			".kg_stage_row > input.kg_input_sm{flex:0 0 150px;width:150px}",
			".kg_stage_row > select.kg_input_sm{flex:0 0 84px;width:84px}",
			".kg_stage_bind{display:flex;flex-wrap:wrap;gap:4px;flex:1;min-width:180px}",
			".kg_stage_editor_f{display:flex;gap:8px;justify-content:flex-end;padding-top:6px}",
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
			".kg_tl_wrap{height:100%;min-height:0;display:flex;flex-direction:column}",
			".kg_tl{flex:1;min-height:240px;border:1px solid var(--kg-border);border-radius:12px;overflow:hidden;background:var(--kg-surface);display:flex;flex-direction:column}",
			".kg_tl_head{display:flex;flex:none;height:44px;border-bottom:1px solid var(--kg-border);background:var(--kg-surface2)}",
			".kg_tl_corner{flex:none;display:flex;align-items:center;padding:0 10px;font-size:11px;font-weight:600;color:var(--kg-text3);border-right:1px solid var(--kg-border)}",
			".kg_tl_clip{flex:1;min-width:0;overflow:hidden;position:relative}",
			".kg_tl_hin{position:relative;height:44px;will-change:transform}",
			".kg_tl_month{position:absolute;top:0;height:22px;padding:4px 6px;font-size:11px;font-weight:650;color:var(--kg-text2);border-left:1px solid var(--kg-border);white-space:nowrap;box-sizing:border-box}",
			".kg_tl_day{position:absolute;top:22px;height:22px;display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--kg-text3);border-left:1px solid color-mix(in srgb,var(--kg-border) 60%,transparent);box-sizing:border-box}",
			".kg_tl_day_we{background:color-mix(in srgb,var(--kg-text) 4%,transparent)}",
			".kg_tl_body{flex:1;min-height:0;display:flex}",
			".kg_tl_left{flex:none;overflow:hidden;border-right:1px solid var(--kg-border);background:var(--kg-surface)}",
			".kg_tl_lin{position:relative;will-change:transform}",
			".kg_tl_group{position:absolute;left:0;right:0;display:flex;align-items:center;gap:6px;padding:0 10px;background:color-mix(in srgb,var(--kg-text) 4%,var(--kg-bg));border-bottom:1px solid var(--kg-border)}",
			".kg_tl_gt{flex:1;min-width:0;font-size:11px;font-weight:650;color:var(--kg-text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_tl_gc{font-size:10px;color:var(--kg-text3);font-variant-numeric:tabular-nums}",
			".kg_tl_task{position:absolute;left:0;right:0;display:flex;align-items:center;padding:0 10px 0 16px;border-bottom:1px solid color-mix(in srgb,var(--kg-border) 60%,transparent)}",
			".kg_tl_tb{display:flex;align-items:center;gap:6px;width:100%;min-width:0;padding:0;border:0;background:none;color:var(--kg-text);font:inherit;font-size:12px;text-align:left;cursor:pointer}",
			".kg_tl_dot{width:6px;height:6px;flex:none;border-radius:50%}",
			".kg_tl_tn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_tl_right{flex:1;min-width:0;overflow:auto;overflow-anchor:none}",
			".kg_tl_canvas{position:relative}",
			".kg_tl_col{position:absolute;top:0;bottom:0;border-left:1px solid color-mix(in srgb,var(--kg-border) 55%,transparent);pointer-events:none}",
			".kg_tl_col_we{background:color-mix(in srgb,var(--kg-text) 3%,transparent)}",
			".kg_tl_band{position:absolute;left:0;right:0;background:color-mix(in srgb,var(--kg-text) 4%,transparent);border-bottom:1px solid var(--kg-border);pointer-events:none}",
			".kg_tl_bar{position:absolute;height:16px;padding:0 6px;border-radius:5px;color:#fff;font-size:10px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.12);box-sizing:border-box}",
			".kg_tl_bar:hover{filter:brightness(1.06)}",
			".kg_tl_bar_open{border-right:2px dashed rgba(255,255,255,.75)}",
			".kg_tl_ms{position:absolute;width:10px;height:10px;border-radius:50%;cursor:pointer;box-shadow:0 0 0 2px color-mix(in srgb,var(--kg-surface) 80%,transparent)}",
			".kg_tl_today{position:absolute;top:0;bottom:0;border-left:1px dashed var(--kg-error);pointer-events:none;z-index:2}",
			".kg_tl_legend{display:flex;align-items:center;gap:5px;margin-left:auto;font-size:10px;color:var(--kg-text3)}",
			".kg_tl_legend span{margin-right:8px}",
			".kg_tl_lg{display:inline-block;width:14px;height:8px;border-radius:3px;vertical-align:middle}",
			".kg_tl_lg_bar{background:var(--kg-accent)}",
			".kg_tl_lg_ms{width:8px;height:8px;border-radius:50%;background:var(--kg-accent)}",
			".kg_tl_lg_open{background:var(--kg-accent);border-right:2px dashed var(--kg-surface)}",
			".kg_tl_switch{display:inline-flex;gap:4px}",
			".kg_tl_month_wide{top:0;height:44px;line-height:44px;padding:0 10px}",
			".kg_tl_hint{margin-top:10px;padding:8px 12px;border-radius:8px;background:color-mix(in srgb,var(--kg-warn) 10%,transparent);color:var(--kg-text2);font-size:11px;line-height:1.6}",
			".kg_member_grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}",
			".kg_member{background:var(--kg-surface);border:1px solid var(--kg-border);border-radius:12px;padding:10px 12px}",
			".kg_member_h{display:flex;align-items:center;gap:8px;margin-bottom:8px}",
			".kg_member_n{font-size:13px;font-weight:650}",
			".kg_member_c{font-size:11px;color:var(--kg-text3)}",
			".kg_member_a{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:22px;margin-bottom:8px}",
			".kg_alias{display:inline-flex;align-items:center;gap:2px;padding:2px 3px 2px 8px;border-radius:999px;background:color-mix(in srgb,var(--kg-accent) 12%,transparent);color:var(--kg-accent);font-size:11px}",
			".kg_alias_x{border:0;background:none;color:inherit;cursor:pointer;font-size:13px;line-height:1;padding:0 3px}",
			".kg_member_in{display:flex;align-items:center;gap:6px}",
			".kg_input_sm{height:26px;min-width:110px;flex:1;font-size:11px}",
			".kg_btn.kg_btn_ghost{height:24px;padding:0 8px;font-size:11px}",
			".kg_btn.kg_btn_danger{color:var(--kg-error);border-color:color-mix(in srgb,var(--kg-error) 35%,transparent)}",
			".kg_pend{display:flex;align-items:center;gap:8px;padding:8px 2px;border-bottom:1px dashed color-mix(in srgb,var(--kg-text) 10%,transparent);font-size:12px}",
			".kg_pend:last-child{border-bottom:0}",
			".kg_pend_n{font-weight:600;min-width:90px}",
			".kg_pend_c{font-size:11px;color:var(--kg-text3);min-width:120px}",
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
			".kg_board3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:start}",
			".kg_col3{min-width:0;background:color-mix(in srgb,var(--kg-text) 4%,var(--kg-bg));border:1px solid var(--kg-border);border-radius:12px;padding:8px}",
			".kg_card3{background:var(--kg-surface);border:1px solid var(--kg-border);border-radius:10px;margin-bottom:8px;overflow:hidden}",
			".kg_card3_h{display:flex;flex-direction:column;gap:6px;padding:8px 10px;cursor:pointer}",
			".kg_card3_h:hover{background:color-mix(in srgb,var(--kg-text) 3%,transparent)}",
			".kg_card3_t{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:650;color:var(--kg-text)}",
			".kg_card3_t span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_card3_n{flex:none;font-size:11px;font-weight:400;color:var(--kg-text3);font-variant-numeric:tabular-nums}",
			".kg_bar{height:4px;border-radius:999px;background:color-mix(in srgb,var(--kg-text) 10%,transparent);overflow:hidden}",
			".kg_bar_i{height:100%;border-radius:999px;background:var(--kg-success)}",
			".kg_sub{display:flex;flex-direction:column;gap:2px;padding:4px 6px 6px;border-top:1px solid var(--kg-border)}",
			".kg_srow{display:flex;align-items:center;gap:6px;padding:4px 6px;border:0;border-radius:6px;background:none;color:var(--kg-text);font:inherit;font-size:11px;text-align:left;cursor:pointer}",
			".kg_srow:hover{background:var(--kg-hover)}",
			".kg_srow .kg_tag{flex:none}",
			".kg_sdot{width:6px;height:6px;flex:none;border-radius:50%}",
			".kg_sname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".kg_smeta{flex:none;font-size:10px;color:var(--kg-text3)}",
			"@media(max-width:760px){.kg_board3{grid-template-columns:1fr}}",
		].join("\n");
		//#endregion

		//#region 工具
		/** 主题偏好的存储键（本机 UI 偏好，不进仓库、不同步）。 */
		var THEME_KEY = "dsh-kan-gogs:theme";
		/** 三态：跟随 DSH / 浅色 / 深色；顺序即点击循环顺序。 */
		var THEMES = ["auto", "light", "dark"];

		/**
		 * 读取主题偏好。
		 *
		 * 存储不可用（隐私模式、被禁用）时回退「跟随 DSH」，不抛错。
		 */
		function loadTheme() {
			try {
				var value = localStorage.getItem(THEME_KEY);
				return THEMES.indexOf(value) >= 0 ? value : "auto";
			} catch (e) {
				return "auto";
			}
		}

		/** 写入主题偏好；失败静默（只影响是否记住，不影响本次显示）。 */
		function saveTheme(value) {
			try { localStorage.setItem(THEME_KEY, value); } catch (e) { /* 存不下就只生效本次 */ }
		}

		/** 循环到下一个主题。 */
		function nextTheme(value) {
			var index = THEMES.indexOf(value);
			return THEMES[(index + 1) % THEMES.length];
		}

		/** 主题的中文名，用于按钮 title 与无障碍标签。 */
		function themeLabel(value) {
			if (value === "light") return "浅色";
			if (value === "dark") return "深色";
			return "跟随 DSH";
		}

		/** 主题的按钮图标：☀ 浅色 / ☾ 深色 / ◐ 跟随。 */
		function themeIcon(value) {
			if (value === "light") return "☀";
			if (value === "dark") return "☾";
			return "◐";
		}

		/**
		 * 把 git 作者名显示成「负责人（账号）」。
		 *
		 * 没配映射的人原样返回，不猜归属——猜错比不显示更容易误导人。
		 *
		 * @param {string} name git 提交人
		 * @param {Array} members 成员映射（每项含 name 与 gitNames）
		 */
		function authorLabel(name, members) {
			var text = String(name || "").trim();
			if (text === "") return "";
			var list = members || [];
			for (var i = 0; i < list.length; i += 1) {
				var member = list[i];
				if (member && Array.isArray(member.gitNames) && member.gitNames.indexOf(text) >= 0) {
					return member.name + "（" + text + "）";
				}
			}
			return text;
		}

		/** 责任人名 → 成员对象；用于判断别名是否已被占用。 */
		function memberNames(members) {
			return (members || []).map(function (item) { return item && item.name; }).filter(Boolean);
		}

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

		//#region 任务时间线排期
		/** 一天的毫秒数。时间线条只按天摆，不涉及时分。 */
		var DAY_MS = 86400000;

		/**
		 * 解析 `YYYY-MM-DD` 为本地零点。
		 *
		 * 不能直接 new Date(text)：它按 UTC 解释纯日期，东八区会落到当天 08:00，
		 * 整条时间轴跟着右移。
		 */
		function parseDay(value) {
			var text = String(value || "").trim();
			if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
			var parts = text.split("-").map(Number);
			var date = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
			return isNaN(date.getTime()) ? null : date;
		}

		/** 按本地日历加天数；跨月跨年由 setDate 处理。 */
		function addDays(date, count) {
			var next = new Date(date.getTime());
			next.setDate(next.getDate() + count);
			return next;
		}

		/** 日期相对原点的天数差（向下取整到天）。 */
		function dayOffset(date, origin) {
			return Math.round((date.getTime() - origin.getTime()) / DAY_MS);
		}

		/**
		 * 把一条任务折成时间条。
		 *
		 * 用户的填写口径是「开始日期 → 完成日期」，所以：
		 * - 两者都有：画区间条，终点取完成日的次日零点（完成日当天算在内）；
		 * - 只有完成日：画成完成日产成的里程碑条（窄条），不编造开始时间；
		 * - 只有开始日且未完成：画到今天，表示仍在推进；
		 * - 都没有：不画条（`kind: "none"`），该行只留任务名，避免用创建时间编位置。
		 */
		function taskBar(task, today) {
			var start = parseDay(task.startDate);
			var done = parseDay(task.doneDate);
			if (start && done) {
				var spanEnd = addDays(done, 1);
				if (spanEnd <= start) spanEnd = addDays(start, 1);
				return { kind: "span", start: start, end: spanEnd };
			}
			if (done) return { kind: "milestone", start: done, end: addDays(done, 1) };
			if (start) {
				var openEnd = addDays(today, 1);
				return { kind: "open", start: start, end: openEnd > start ? openEnd : addDays(start, 1) };
			}
			return { kind: "none", start: null, end: null };
		}

		/**
		 * 把对账任务排成「阶段分组 + 任务行」的扁平序列。
		 *
		 * 扁平序列是为了让左列与画布共用同一套 y 坐标：分组行高与任务行高不同，
		 * 嵌套渲染会让两边各算一次偏移，滚动时容易错位。
		 *
		 * @param {Array} tasks 对账结果里的任务（含 stage / startDate / doneDate）
		 * @param {Array} stages TODOLIST 阶段顺序
		 * @param {Date} today 今天（本地零点）
		 */
		function buildSchedule(tasks, stages, today) {
			var order = [];
			var groups = {};
			(stages || []).forEach(function (stage) {
				if (order.indexOf(stage.title) < 0) order.push(stage.title);
			});
			tasks.forEach(function (task) {
				var title = task.stage || "其他";
				if (order.indexOf(title) < 0) order.push(title);
				if (!groups[title]) groups[title] = [];
				groups[title].push(task);
			});

			var rows = [];
			var earliest = null;
			var latest = null;
			order.forEach(function (title) {
				var list = groups[title] || [];
				if (list.length === 0) return;
				var done = list.filter(function (task) { return task.status === "已完成"; }).length;
				rows.push({ kind: "group", title: title, total: list.length, done: done });
				list.forEach(function (task) {
					var bar = taskBar(task, today);
					if (bar.start) {
						if (!earliest || bar.start < earliest) earliest = bar.start;
						if (!latest || bar.end > latest) latest = bar.end;
					}
					rows.push({ kind: "task", task: task, bar: bar });
				});
			});

			// 今天必须在视野内：任务全部早于今天时也留出后半段空白，方便看「拖了多久」。
			if (!latest || latest < addDays(today, 1)) latest = addDays(today, 1);
			var origin = addDays(earliest || today, -2);
			var totalDays = Math.max(21, dayOffset(latest, origin) + 8);
			return {
				origin: origin,
				totalDays: totalDays,
				todayIndex: dayOffset(today, origin),
				rows: rows,
			};
		}

		/** 当月 1 号（本地零点）。 */
		function firstOfMonth(date) {
			return new Date(date.getFullYear(), date.getMonth(), 1);
		}

		/** 按月偏移；跨年交给 Date 处理，返回当月 1 号。 */
		function addMonths(date, count) {
			return new Date(date.getFullYear(), date.getMonth() + count, 1);
		}

		/** 相差的整月数（只比年月，忽略日）。 */
		function monthsBetween(from, to) {
			return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
		}

		/**
		 * 日期在月视图里的横向位置（单位：月）。
		 *
		 * 月内按天比例插值而不是取整，否则同月内不同日期的条会全部叠在月初。
		 *
		 * @param {Date} date 目标日期
		 * @param {Date} start 月视图原点（某月 1 号）
		 */
		function monthPosition(date, start) {
			var offset = monthsBetween(start, firstOfMonth(date));
			var daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
			return offset + (date.getDate() - 1) / daysInMonth;
		}
		//#endregion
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

		/**
		 * 推送失败时给可执行建议：只说「请先 pull」帮助有限，
		 * 带上落后/领先的提交数，用户才知道该 rebase 还是该处理凭证。
		 */
		function pushHint(result) {
			var parts = ["推送失败：" + (result.pushError || "未知原因")];
			if (typeof result.behind === "number" && result.behind > 0) {
				parts.push("远端有 " + result.behind + " 个新提交未拉取（本地领先 " + (result.ahead || 0) + " 个）。");
				parts.push("在 " + result.root + " 执行 git pull --rebase 后再 push；若提示冲突需先解决。");
			} else {
				parts.push("可在 " + result.root + " 手动执行 git push。");
			}
			return parts.join(" ");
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
			if (stages.length === 0) return h("div", { className: "kg_card_s", children: "还没有分期，点右上角「编辑分期」创建" });
			return h("div", { className: "kg_stages", children: stages.map(function (stage) {
				var cls = "kg_dot" + (stage.status === "已完成" ? " kg_dot_done" : stage.status === "进行中" ? " kg_dot_on" : "");
				var stats = stage.stats || {};
				var progress = stats.total > 0 ? " " + stats.done + "/" + stats.total : "";
				var tip = [stage.note, (stage.todolist || []).length ? "绑定：" + stage.todolist.join("、") : "未绑定 TODOLIST 阶段"].filter(Boolean).join("\n");
				return h("div", { key: stage.no, className: "kg_stage_chip" + (stage.manual ? " kg_stage_manual" : ""), title: tip, children: [
					h("i", { key: "d", className: cls }),
					h("span", { key: "n", children: stage.no + " " + stage.name }),
					h("span", { key: "s", style: { color: "var(--kg-text3)" }, children: stage.status + progress }),
					stage.manual ? h("span", { key: "m", className: "kg_stage_flag", children: "手动" }) : null,
					(stage.missing && stage.missing.length > 0) ? h("span", { key: "x", className: "kg_stage_bad", title: "绑定的 TODOLIST 阶段已不存在：" + stage.missing.join("、"), children: "绑定失效" }) : null,
				] });
			}) });
		}

		/**
		 * 分期编辑面板。
		 *
		 * 用内联展开而不是弹窗：分期数量少、改完要立刻对照下面的任务分布，
		 * 弹窗会挡住参考信息。
		 */
		function StageEditor(p) {
			var seedPair = react.useState((p.stages || []).map(function (stage) {
				return { name: stage.name, todolist: (stage.todolist || []).slice(), manualStatus: stage.manualStatus || "" };
			}));
			var draft = seedPair[0];
			var setDraft = seedPair[1];
			var busyPair = react.useState(false);
			var busy = busyPair[0];
			var setBusy = busyPair[1];
			var errPair = react.useState("");
			var err = errPair[0];
			var setErr = errPair[1];
			var titles = p.titles || [];

			function patch(index, key, value) {
				setDraft(function (prev) {
					return prev.map(function (item, at) { return at === index ? Object.assign({}, item, { [key]: value }) : item; });
				});
			}

			function toggleBinding(index, title) {
				setDraft(function (prev) {
					return prev.map(function (item, at) {
						if (at !== index) return item;
						var has = item.todolist.indexOf(title) >= 0;
						var next = has ? item.todolist.filter(function (x) { return x !== title; }) : item.todolist.concat([title]);
						return Object.assign({}, item, { todolist: next });
					});
				});
			}

			function move(index, delta) {
				setDraft(function (prev) {
					var to = index + delta;
					if (to < 0 || to >= prev.length) return prev;
					var copy = prev.slice();
					var tmp = copy[index];
					copy[index] = copy[to];
					copy[to] = tmp;
					return copy;
				});
			}

			function remove(index) {
				setDraft(function (prev) { return prev.filter(function (_, at) { return at !== index; }); });
			}

			function add() {
				setDraft(function (prev) { return prev.concat([{ name: "", todolist: [], manualStatus: "" }]); });
			}

			function save() {
				var cleaned = draft
					.map(function (item) {
						return { name: String(item.name || "").trim(), todolist: item.todolist, manualStatus: item.manualStatus };
					})
					.filter(function (item) { return item.name !== ""; });
				if (cleaned.length === 0) {
					setErr("至少要有一个分期");
					return;
				}
				setBusy(true);
				setErr("");
				fetchJson(API + "/stages", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ stages: cleaned }),
				}).then(function () {
					if (typeof p.onSaved === "function") p.onSaved();
				}).catch(function (error) {
					setErr(String(error && error.message ? error.message : error));
				}).finally(function () { setBusy(false); });
			}

			return h("div", { className: "kg_stage_editor", children: [
				h("div", { key: "h", className: "kg_stage_editor_h", children: "分期划分：勾选绑定的 TODOLIST 阶段后，状态由这些任务的完成情况自动推进" }),
				draft.map(function (item, index) {
					return h("div", { key: "r" + index, className: "kg_stage_row", children: [
						h("input", {
							key: "n", className: "kg_input kg_input_sm", value: item.name, placeholder: "分期名称",
							onChange: function (event) { patch(index, "name", event.target.value); },
						}),
						h("div", { key: "b", className: "kg_stage_bind", children: titles.map(function (title) {
							var on = item.todolist.indexOf(title) >= 0;
							return h("button", {
								key: title, type: "button", className: "kg_chip" + (on ? " kg_chip_on" : ""),
								onClick: function () { toggleBinding(index, title); },
								children: title,
							});
						}) }),
						h("select", {
							key: "m", className: "kg_input kg_input_sm", value: item.manualStatus,
							onChange: function (event) { patch(index, "manualStatus", event.target.value); },
							children: [
								h("option", { key: "a", value: "", children: "自动" }),
								h("option", { key: "b", value: "未开始", children: "未开始" }),
								h("option", { key: "c", value: "进行中", children: "进行中" }),
								h("option", { key: "d", value: "已完成", children: "已完成" }),
							],
						}),
						h("button", { key: "u", type: "button", className: "kg_btn kg_btn_ghost", onClick: function () { move(index, -1); }, children: "↑" }),
						h("button", { key: "d", type: "button", className: "kg_btn kg_btn_ghost", onClick: function () { move(index, 1); }, children: "↓" }),
						h("button", { key: "x", type: "button", className: "kg_btn kg_btn_ghost kg_btn_danger", onClick: function () { remove(index); }, children: "删除" }),
					] });
				}),
				err ? h("div", { key: "e", className: "kg_alert", children: "⚠ " + err }) : null,
				h("div", { key: "f", className: "kg_stage_editor_f", children: [
					h("button", { key: "a", type: "button", className: "kg_btn", onClick: add, children: "+ 新增分期" }),
					h("button", { key: "c", type: "button", className: "kg_btn", onClick: function () { if (typeof p.onCancel === "function") p.onCancel(); }, children: "取消" }),
					h("button", { key: "s", type: "button", className: "kg_btn kg_btn_primary", disabled: busy, onClick: save, children: busy ? "保存中…" : "保存" }),
				] }),
			] });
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
				h("div", { key: "last", className: "kg_repo_l", title: last.subject || "", children: last.at ? fmtDay(last.at) + " · " + authorLabel(last.author, p.members) + " · " + (last.subject || "") : "暂无提交" }),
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
								h("span", { key: "a", style: { color: "var(--kg-text3)" }, children: " · " + authorLabel(commit.author, p.members) }),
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
						h("span", { key: "u", style: { color: "var(--kg-text3)" }, children: " · " + authorLabel(commit.author, p.members) }),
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
				"拆分推进": ["--kg-accent", 14],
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
			var draftPair = react.useState({ status: task.status, owner: task.owner || "", startDate: task.startDate || "", doneDate: task.doneDate || "", note: task.note || "" });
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
			// 写入成功后不直接关抽屉：还要让用户决定要不要顺手提交推送
			var appliedPair = react.useState(null);
			var applied = appliedPair[0];
			var setApplied = appliedPair[1];
			var commitPair = react.useState(null);
			var commitResult = commitPair[0];
			var setCommitResult = commitPair[1];
			var msgPair = react.useState("");
			var commitMsg = msgPair[0];
			var setCommitMsg = msgPair[1];

			react.useEffect(function () {
				setEditing(false);
				setPreview(null);
				setError("");
				setDraft({ status: task.status, owner: task.owner || "", startDate: task.startDate || "", doneDate: task.doneDate || "", note: task.note || "" });
			}, [task.line, task.name]);

			function update(field, value) {
				setDraft(function (prev) {
					var next = Object.assign({}, prev);
					next[field] = value;
					return next;
				});
			}
			function startEdit() {
				setDraft({ status: task.status, owner: task.owner || "", startDate: task.startDate || "", doneDate: task.doneDate || "", note: task.note || "" });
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
				}).then(function (result) {
					if (p.onSaved) p.onSaved();
					// 留在抽屉里，等用户决定是否提交推送
					setPreview(null);
					setEditing(false);
					setApplied(result || {});
				}).catch(function (err) {
					setError(String(err && err.message ? err.message : err));
				}).finally(function () { setBusy(false); });
			}

			/**
			 * 提交推送。
			 *
			 * 只提交 TODOLIST.md 一个文件；push 失败时后端已保留本地提交，
			 * 这里如实显示失败原因，不假装整体成功。
			 */
			function doCommit(withPush) {
				setBusy(true);
				setError("");
				fetchJson(API + "/task/commit", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ message: commitMsg, push: withPush !== false }),
				}).then(function (result) {
					setCommitResult(result || {});
					if (p.onSaved) p.onSaved();
				}).catch(function (err) {
					setError(String(err && err.message ? err.message : err));
				}).finally(function () { setBusy(false); });
			}

			var head = h("div", { key: "h", className: "kg_drawer_h", children: [
				h("div", { key: "t", className: "kg_drawer_t", children: task.name }),
				h("button", { key: "c", type: "button", className: "kg_close", "aria-label": "关闭详情", onClick: p.onClose, children: "✕" }),
			] });

			var errorNode = error ? h("div", { key: "err", className: "kg_err", style: { margin: "0 0 10px" }, children: error }) : null;

			if (applied) {
				return h("div", { className: "kg_drawer", onClick: function (event) { event.stopPropagation(); }, children: [
					head,
					h("div", { key: "b", className: "kg_drawer_b", children: [
						errorNode,
						h("div", { key: "ok", className: "kg_ok", children: "✔ 已写入 TODOLIST.md" + (applied.line ? " 第 " + applied.line + " 行" : "") }),
						applied.backup ? h("div", { key: "bk", className: "kg_hint", style: { marginTop: "6px" }, children: "写入前已备份：" + applied.backup }) : null,
						commitResult
							? h("div", { key: "cr", className: "kg_ok", style: { marginTop: "12px" }, children: (commitResult.pushed ? "✔ 已提交并推送 " : "✔ 已提交，但推送未成功 ") + commitResult.commit + " · " + commitResult.branch })
							: h("div", { key: "cf", children: [
								h("div", { key: "hint", className: "kg_hint", style: { marginTop: "12px" }, children: "提交只包含 TODOLIST.md 这一个文件，不会带上工作副本里其它未提交改动。" }),
								h("div", { key: "msg", className: "kg_field", style: { marginTop: "8px" }, children: [
									h("label", { key: "l", children: "提交信息（留空用默认）" }),
									h("input", { key: "i", value: commitMsg, placeholder: "docs: 更新任务状态（来自看板）", onChange: function (event) { setCommitMsg(event.target.value); } }),
								] }),
								h("div", { key: "a", className: "kg_actions", style: { marginTop: "12px" }, children: [
									h("button", { key: "c1", type: "button", className: "kg_btn kg_btn_primary", disabled: busy, onClick: function () { doCommit(true); }, children: busy ? "处理中…" : "提交并推送" }),
									h("button", { key: "c2", type: "button", className: "kg_btn", disabled: busy, onClick: function () { doCommit(false); }, children: "只提交不推送" }),
								] }),
							] }),
						(commitResult && commitResult.pushError) ? h("div", { key: "pe", className: "kg_err", style: { marginTop: "10px" }, children: pushHint(commitResult) }) : null,
						h("div", { key: "f", className: "kg_actions", style: { marginTop: "14px" }, children: [
							h("button", { key: "done", type: "button", className: "kg_btn", onClick: p.onClose, children: "完成" }),
						] }),
					] }),
				] });
			}

			if (preview) {
				return h("div", { className: "kg_drawer", onClick: function (event) { event.stopPropagation(); }, children: [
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
				] });
			}

			if (editing) {
				return h("div", { className: "kg_drawer", onClick: function (event) { event.stopPropagation(); }, children: [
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
							h("div", { key: "start", className: "kg_field", children: [
								h("label", { key: "l", children: "开始日期" }),
								h("input", { key: "i", type: "date", value: draft.startDate, onChange: function (event) { update("startDate", event.target.value); } }),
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
				] });
			}

			return h("div", { className: "kg_drawer", onClick: function (event) { event.stopPropagation(); }, children: [
				head,
				h("div", { key: "b", className: "kg_drawer_b", children: [
					h("dl", { key: "kv", className: "kg_kv", children: [
						h("dt", { key: "s1", children: "阶段" }), h("dd", { key: "v1", children: task.stage }),
						h("dt", { key: "s2", children: "状态" }), h("dd", { key: "v2", children: task.status }),
						h("dt", { key: "s3", children: "对账" }), h("dd", { key: "v3", children: h(LabelChip, { label: task.label }) }),
						h("dt", { key: "s4", children: "负责人" }), h("dd", { key: "v4", children: task.owner || "未指定" }),
						h("dt", { key: "s5", children: "开始日期" }), h("dd", { key: "v5", children: task.startDate || "—" }),
						h("dt", { key: "s5b", children: "完成日期" }), h("dd", { key: "v5b", children: task.doneDate || "—" }),
						h("dt", { key: "s6", children: "TODOLIST" }), h("dd", { key: "v6", children: "第 " + task.line + " 行" }),
					] }),
					task.note ? h("div", { key: "note", className: "kg_hint", style: { marginBottom: "12px" }, children: task.note }) : null,
					h("div", { key: "edit", className: "kg_actions", style: { justifyContent: "flex-start", marginBottom: "14px" }, children: [
						h("button", { key: "e", type: "button", className: "kg_btn", onClick: startEdit, children: "编辑任务" }),
					] }),
					h("div", { key: "et", className: "kg_sec_t", children: ["提交证据", h("small", { key: "s", children: "强匹配 " + evidence.count + " · 代码 " + evidence.codeCount + " · 文档 " + evidence.docCount + (evidence.weakCount > 0 ? " · 疑似 " + evidence.weakCount : "") })] }),
					h("div", { key: "kw", className: "kg_hint", style: { marginBottom: "8px" }, children: "匹配关键词：" + ((evidence.keywords || []).length === 0 ? "—" : (evidence.keywords || []).slice(0, 12).join("、") + ((evidence.keywords || []).length > 12 ? " 等 " + (evidence.keywords || []).length + " 个" : "")) }),
					evidence.commits.length === 0
						? h("div", { key: "e0", className: "kg_card_s", children: "没有强匹配的提交。对账只做提示，可能是任务名与提交写法差异，需人工核对。" })
						: h("div", { key: "e1", className: "kg_ev", children: evidence.commits.map(function (commit) {
							return h("div", { key: commit.hash, title: commit.subject, children: [
								h("span", { key: "d", children: fmtDay(commit.at) + " " }),
								h("span", { key: "r", children: commit.repoLabel + " " }),
								h("span", { key: "h", className: "kg_mono", children: commit.short + " " }),
								h("span", { key: "s", children: commit.subject }),
								h("span", { key: "a", style: { color: "var(--kg-text3)" }, children: " · " + authorLabel(commit.author, p.members) }),
								(commit.matched && commit.matched.length > 0) ? h("span", { key: "m", style: { color: "var(--kg-success)" }, children: " · 命中 " + commit.matched.join("、") }) : null,
							] });
						}) }),
					(evidence.weakCount > 0) ? h("div", { key: "wk", style: { marginTop: "10px" }, children: [
						h("div", { key: "h", className: "kg_hint", style: { marginBottom: "6px" }, children: "疑似相关 " + evidence.weakCount + " 条（仅 2 字重合，不计入对账结论，需人工判断）" }),
						h("div", { key: "l", className: "kg_ev", style: { opacity: .8 }, children: (evidence.weakCommits || []).map(function (commit) {
							return h("div", { key: "w-" + commit.hash, title: commit.subject, children: [
								h("span", { key: "d", children: fmtDay(commit.at) + " " }),
								h("span", { key: "r", children: commit.repoLabel + " " }),
								h("span", { key: "h", className: "kg_mono", children: commit.short + " " }),
								h("span", { key: "s", children: commit.subject }),
								(commit.matched && commit.matched.length > 0) ? h("span", { key: "m", style: { color: "var(--kg-text3)" }, children: " · 仅含 " + commit.matched.join("、") }) : null,
							] });
						}) }),
					] }) : null,
					(evidence.sibling && evidence.sibling.count > 0) ? h("div", { key: "sg", style: { marginTop: "10px" }, children: [
						h("div", { key: "h", className: "kg_hint", style: { marginBottom: "6px" }, children: "同工作线近期代码提交 " + evidence.sibling.count + " 条（来自 " + ((evidence.sibling.tasks || []).join("、") || "同线其他任务") + "，仅供核对）" }),
						h("div", { key: "l", className: "kg_ev", style: { opacity: .8 }, children: (evidence.sibling.commits || []).map(function (commit) {
							return h("div", { key: "sg-" + commit.hash, title: commit.subject, children: [
								h("span", { key: "d", children: fmtDay(commit.at) + " " }),
								h("span", { key: "r", children: commit.repoLabel + " " }),
								h("span", { key: "h", className: "kg_mono", children: commit.short + " " }),
								h("span", { key: "s", children: commit.subject }),
							] });
						}) }),
					] }) : null,
				] }),
			] });
		}
		/**
		 * 开发阶段按工作线聚合：列 = 人，列内主卡片 = 三级标题工作线。
		 *
		 * 负责人为空或不在成员表里的任务归到「未分配」，不让任务因为没有归属就从看板上消失。
		 */
		function groupDev(tasks, members) {
			var columns = [];
			for (var i = 0; i < members.length; i += 1) {
				columns.push({ title: members[i].name, tasks: [], groups: [] });
			}
			var unassigned = { title: "未分配", tasks: [], groups: [] };
			for (var j = 0; j < tasks.length; j += 1) {
				var task = tasks[j];
				var column = null;
				for (var k = 0; k < columns.length; k += 1) {
					if (columns[k].title === task.owner) column = columns[k];
				}
				if (!column) column = unassigned;
				column.tasks.push(task);
			}
			if (unassigned.tasks.length > 0) columns.push(unassigned);
			for (var c = 0; c < columns.length; c += 1) {
				var names = [];
				var groups = {};
				for (var t = 0; t < columns[c].tasks.length; t += 1) {
					var key = columns[c].tasks[t].section || "本阶段其他";
					if (!groups[key]) {
						groups[key] = [];
						names.push(key);
					}
					groups[key].push(columns[c].tasks[t]);
				}
				columns[c].groups = names.map(function (name) {
					return { title: name, tasks: groups[name] };
				});
			}
			return columns;
		}

		/**
		 * 主任务卡片：工作线标题 + 完成数 + 进度条。
		 *
		 * 默认折叠：开发阶段子任务合起来三十多项，先给汇总，再让人按需展开。
		 */
		function MasterCard(p) {
			var group = p.group;
			var done = group.tasks.filter(function (task) { return task.status === "已完成"; }).length;
			var total = group.tasks.length;
			var percent = total > 0 ? Math.round((done / total) * 100) : 0;
			return h("div", { className: "kg_card3", children: [
				h("div", {
					key: "h", className: "kg_card3_h", role: "button", tabIndex: 0,
					"aria-expanded": p.open ? "true" : "false",
					title: p.open ? "收起子任务" : "展开子任务",
					onClick: p.onToggle,
					onKeyDown: function (event) {
						if (event.key === "Enter" || event.key === " ") {
							event.preventDefault();
							p.onToggle();
						}
					},
					children: [
						h("div", { key: "t", className: "kg_card3_t", children: [
							h("span", { key: "n", children: (p.open ? "▾ " : "▸ ") + group.title }),
							h("span", { key: "c", className: "kg_card3_n", children: done + "/" + total + " · " + percent + "%" }),
						] }),
						h("div", { key: "b", className: "kg_bar", children: h("div", { className: "kg_bar_i", style: { width: percent + "%" } }) }),
					],
				}),
				p.open ? h("div", { key: "s", className: "kg_sub", children: group.tasks.map(function (task) {
					return h("button", {
						key: task.line, type: "button", className: "kg_srow", title: "预览 / 编辑任务",
						onClick: function () { p.onOpen(task); },
						children: [
							h("span", { key: "d", className: "kg_sdot", style: { background: statusColor(task.status) } }),
							// 子任务行只给色点时状态读不出来，补一枚与泳道卡片同款的徽章
							badge(task.status),
							h("span", { key: "n", className: "kg_sname", children: task.name }),
							h(LabelChip, { key: "l", label: task.label }),
							h("span", { key: "m", className: "kg_smeta", children: task.evidence.count > 0 ? task.evidence.count + " 提交" : "无提交" }),
						],
					});
				}) }) : null,
			] });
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
			var memberPair = react.useState("all");
			var memberFilter = memberPair[0];
			var setMemberFilter = memberPair[1];
			var members = view.members || [];
			var modePair = react.useState("stage");
			var mode = modePair[0];
			var setMode = modePair[1];
			var expandPair = react.useState({});
			var expanded = expandPair[0];
			var setExpanded = expandPair[1];

			/** 展开状态按「列 + 工作线」记：换列换线互不影响。 */
			function toggleGroup(key) {
				var next = {};
				for (var name in expanded) {
					if (Object.prototype.hasOwnProperty.call(expanded, name)) next[name] = expanded[name];
				}
				next[key] = !next[key];
				setExpanded(next);
			}

			var keyword = q.trim().toLowerCase();
			var filtered = tasks.filter(function (task) {
				if (onlyLag && task.label !== "滞后") return false;
				if (memberFilter !== "all" && task.owner !== memberFilter) return false;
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
			
			// 开发视图只认标题含「开发」的那个阶段；找不到就不给入口，避免空壳按钮
			var devStage = null;
			for (var s = 0; s < stages.length; s += 1) {
				if (stages[s].title.indexOf("开发") >= 0) {
					devStage = stages[s];
					break;
				}
			}
			var devTasks = devStage ? filtered.filter(function (task) { return task.stage === devStage.title; }) : [];
			var devColumns = devStage ? groupDev(devTasks, members) : [];
			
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
					devStage ? h("button", {
						key: "dev", type: "button", className: "kg_chip" + (mode === "dev" ? " kg_chip_on" : ""),
						title: "按三条工作线分列，子任务合并到主卡片",
						onClick: function () { setMode(mode === "dev" ? "stage" : "dev"); },
						children: "开发（三人三列）",
					}) : null,
					members.length > 0 ? h("span", { key: "sep", className: "kg_tl_gc", style: { color: "var(--kg-text3)", fontSize: "11px" }, children: "负责人" }) : null,
					members.length > 0 ? h("button", {
						key: "m-all", type: "button", className: "kg_chip" + (memberFilter === "all" ? " kg_chip_on" : ""),
						onClick: function () { setMemberFilter("all"); },
						children: "全部",
					}) : null,
					members.map(function (member) {
						return h("button", {
							key: "m-" + member.name, type: "button", className: "kg_chip" + (memberFilter === member.name ? " kg_chip_on" : ""),
							onClick: function () { setMemberFilter(memberFilter === member.name ? "all" : member.name); },
							children: member.name,
						});
					}),
					h("span", { key: "c", style: { color: "var(--kg-text3)", fontSize: "11px" }, children: "共 " + filtered.length + " 项 · 点击卡片看证据" }),
				] }),
				mode === "dev" && devStage
					? h("div", { key: "d", className: "kg_board3", children: devColumns.map(function (column) {
						var done = column.tasks.filter(function (task) { return task.status === "已完成"; }).length;
						return h("div", { key: column.title, className: "kg_col3", children: [
							h("div", { key: "h", className: "kg_col_h", children: [
								h("span", { key: "n", children: column.title }),
								h("span", { key: "c", className: "kg_col_n", children: done + "/" + column.tasks.length }),
							] }),
							column.tasks.length === 0
								? h("div", { key: "e", className: "kg_card_s", style: { padding: "6px 4px" }, children: "本阶段无任务" })
								: column.groups.map(function (group) {
									var key = column.title + "|" + group.title;
									return h(MasterCard, {
										key: key, group: group, open: !!expanded[key],
										onToggle: function () { toggleGroup(key); },
										onOpen: p.onOpenTask,
									});
								}),
							] });
						}) })
					: h("div", { key: "b", className: "kg_board", children: columns.map(function (column) {
						var done = column.tasks.filter(function (task) { return task.status === "已完成"; }).length;
						return h("div", { key: column.title, className: "kg_col", children: [
							h("div", { key: "h", className: "kg_col_h", children: [
								h("span", { key: "n", children: column.key }),
								h("span", { key: "c", className: "kg_col_n", children: done + "/" + column.tasks.length }),
							] }),
							column.tasks.length === 0
								? h("div", { key: "e", className: "kg_card_s", style: { padding: "6px 4px" }, children: "暂无任务" })
								: column.tasks.map(function (task) { return h(TaskCard, { key: task.line, task: task, onOpen: p.onOpenTask }); }),
							] });
						}) }),
			] });
		}

		function TimelineView(p) {
			var tasks = (p.view.reconcile && p.view.reconcile.tasks) || [];
			var stages = (p.view.project && p.view.project.todolist && p.view.project.todolist.stages) || [];
			var qPair = react.useState("");
			var q = qPair[0];
			var setQ = qPair[1];
			var scrollPair = react.useState({ left: 0, top: 0 });
			var scroll = scrollPair[0];
			var setScroll = scrollPair[1];
			// 视图粒度只在本次打开内有效：默认日视图，切走不记忆
			var viewPair = react.useState("day");
			var granularity = viewPair[0];
			var setGranularity = viewPair[1];
			// 右侧画布可用宽度：月视图要按月数均分，不能写死每格像素
			var boxRef = react.useRef(null);
			var boxPair = react.useState(900);
			var boxW = boxPair[0];
			var setBoxW = boxPair[1];
			react.useEffect(function () {
				function measure() {
					var node = boxRef.current;
					if (node && node.clientWidth > 0) setBoxW(node.clientWidth);
				}
				measure();
				window.addEventListener("resize", measure);
				return function () { window.removeEventListener("resize", measure); };
			}, [granularity]);

			var keyword = q.trim().toLowerCase();
			var filtered = tasks.filter(function (task) {
				if (!keyword) return true;
				return (task.name + " " + (task.owner || "") + " " + (task.stage || "")).toLowerCase().indexOf(keyword) >= 0;
			});

			var today = new Date();
			today.setHours(0, 0, 0, 0);
			var schedule = buildSchedule(filtered, stages, today);
			var rows = schedule.rows;

			// 布局常量：日宽 / 月宽 / 任务行高 / 分组行高 / 左侧任务名列宽
			var DAY_PX = 36;
			var MONTH_PX = 110;
			var ROW_H = 30;
			var GROUP_H = 26;
			var LEFT_W = 216;

			// 视图粒度：日视图按天出列，月视图按月出列（月内按天数比例定位）
			var dayView = granularity === "day";

			/** 月视图的横向范围：最早月前留一个月、最晚月后留一个月 */
			function monthRange() {
				var earliest = null;
				var latest = null;
				rows.forEach(function (row) {
					if (row.kind !== "task" || row.bar.kind === "none") return;
					if (!earliest || row.bar.start < earliest) earliest = row.bar.start;
					if (!latest || row.bar.end > latest) latest = row.bar.end;
				});
				var from = firstOfMonth(earliest || today);
				var to = firstOfMonth(latest || today);
				var start = addMonths(from, -1);
				var end = addMonths(to, 1);
				return { start: start, months: monthsBetween(start, end) + 1 };
			}

			var month = dayView ? null : monthRange();
			// 月视图至少铺 6 个月并把可用宽度均分，避免短跨度时右侧留一大片空白
			var monthCount = dayView ? 0 : Math.max(6, month.months);
			var monthPx = dayView ? MONTH_PX : Math.max(72, Math.floor((boxW || 900) / monthCount));

			/** 时间 → 横向像素；两种视图共用，避免各处各算一套。 */
			function xOf(date) {
				return dayView
					? dayOffset(date, schedule.origin) * DAY_PX
					: monthPosition(date, month.start) * monthPx;
			}

			var width = dayView ? schedule.totalDays * DAY_PX : monthCount * monthPx;
			var todayX = xOf(today);

			// 行 y 坐标：分组行与任务行高度不同，统一在这里累加，左右两栏共用
			var tops = [];
			var cursor = 0;
			rows.forEach(function (row, index) {
				tops[index] = cursor;
				cursor += row.kind === "group" ? GROUP_H : ROW_H;
			});
			var height = cursor;

			var scheduled = filtered.filter(function (task) {
				return !!(parseDay(task.startDate) || parseDay(task.doneDate));
			}).length;

			function onScroll(event) {
				var node = event.currentTarget;
				setScroll({ left: node.scrollLeft, top: node.scrollTop });
			}

			function open(task) {
				if (typeof p.onOpenTask === "function") p.onOpenTask(task);
			}

			/** 月份刻度：把连续同月的天数合成一格 */
			function months() {
				var spans = [];
				for (var i = 0; i < schedule.totalDays; i += 1) {
					var day = addDays(schedule.origin, i);
					var key = day.getFullYear() + "-" + day.getMonth();
					var last = spans[spans.length - 1];
					if (last && last.key === key) last.days += 1;
					else spans.push({ key: key, label: day.getFullYear() + "/" + (day.getMonth() + 1), days: 1, at: i });
				}
				return spans;
			}

			/** 条的原生 tooltip：任务名 + 状态 + 起止 + 对账结论 */
			function tipOf(row) {
				var task = row.task;
				var lines = [task.name, "阶段：" + (task.stage || "—"), "状态：" + task.status];
				lines.push("开始：" + (task.startDate || "未填"));
				lines.push("完成：" + (task.doneDate || "未填"));
				if (task.owner) lines.push("负责人：" + task.owner);
				lines.push("对账：" + (task.label || "—"));
				return lines.join("\n");
			}

			var head = h("div", { key: "head", className: "kg_tl_head", children: [
				h("div", { key: "corner", className: "kg_tl_corner", style: { width: LEFT_W + "px" }, children: "任务 / 阶段" }),
				h("div", { key: "clip", className: "kg_tl_clip", children: h("div", { className: "kg_tl_hin", style: { width: width + "px", transform: "translateX(" + (-scroll.left) + "px)" }, children: dayView ? [
					months().map(function (span) {
						return h("div", { key: "m" + span.key, className: "kg_tl_month", style: { left: span.at * DAY_PX + "px", width: span.days * DAY_PX + "px" }, children: span.label });
					}),
					Array.from({ length: schedule.totalDays }, function (_, day) {
						var date = addDays(schedule.origin, day);
						var weekend = date.getDay() === 0 || date.getDay() === 6;
						return h("div", {
							key: "d" + day,
							className: "kg_tl_day" + (weekend ? " kg_tl_day_we" : ""),
							style: { left: day * DAY_PX + "px", width: DAY_PX + "px" },
							children: date.getDate(),
						});
					}),
				] : Array.from({ length: monthCount }, function (_, index) {
					var date = addMonths(month.start, index);
					return h("div", {
						key: "mm" + index,
						className: "kg_tl_month kg_tl_month_wide",
						style: { left: index * monthPx + "px", width: monthPx + "px" },
						children: date.getFullYear() + "/" + (date.getMonth() + 1),
					});
				}) }) }),
			] });

			var leftCol = h("div", { key: "left", className: "kg_tl_left", style: { width: LEFT_W + "px" }, children: h("div", { className: "kg_tl_lin", style: { height: height + "px", transform: "translateY(" + (-scroll.top) + "px)" }, children: rows.map(function (row, index) {
				if (row.kind === "group") {
					return h("div", { key: "g" + row.title, className: "kg_tl_group", style: { top: tops[index] + "px", height: GROUP_H + "px" }, children: [
						h("span", { key: "t", className: "kg_tl_gt", children: row.title }),
						h("span", { key: "c", className: "kg_tl_gc", children: row.done + "/" + row.total }),
					] });
				}
				var task = row.task;
				return h("div", { key: "t" + task.line, className: "kg_tl_task", style: { top: tops[index] + "px", height: ROW_H + "px" }, children: [
					h("button", {
						key: "b", type: "button", className: "kg_tl_tb", title: tipOf(row),
						onClick: function () { open(task); },
						children: [
							h("span", { key: "s", className: "kg_tl_dot", style: { background: statusColor(task.status) } }),
							h("span", { key: "n", className: "kg_tl_tn", children: task.name }),
						],
					}),
				] });
			}) }) });

			var canvas = h("div", { key: "right", className: "kg_tl_right", ref: boxRef, onScroll: onScroll, children: h("div", { key: "body", className: "kg_tl_canvas", style: { width: width + "px", height: height + "px" }, children: [
				dayView
					? Array.from({ length: schedule.totalDays }, function (_, day) {
						var date = addDays(schedule.origin, day);
						var weekend = date.getDay() === 0 || date.getDay() === 6;
						return h("div", { key: "l" + day, className: "kg_tl_col" + (weekend ? " kg_tl_col_we" : ""), style: { left: day * DAY_PX + "px", width: DAY_PX + "px" } });
					})
					: Array.from({ length: monthCount }, function (_, index) {
						return h("div", { key: "lm" + index, className: "kg_tl_col", style: { left: index * monthPx + "px", width: monthPx + "px" } });
					}),
				rows.map(function (row, index) {
					if (row.kind === "group") {
						return h("div", { key: "gb" + row.title, className: "kg_tl_band", style: { top: tops[index] + "px", height: GROUP_H + "px" } });
					}
					var task = row.task;
					var bar = row.bar;
					if (bar.kind === "none") return null;
					var color = statusColor(task.status);
					var barLeft = xOf(bar.start);
					var top = tops[index] + (ROW_H - 16) / 2;
					if (bar.kind === "milestone") {
						var unit = dayView ? DAY_PX : monthPx / 30;
						return h("div", {
							key: "m" + task.line, className: "kg_tl_ms", title: tipOf(row),
							style: { left: barLeft + unit / 2 - 5 + "px", top: top + 3 + "px", background: color },
							onClick: function () { open(task); },
						});
					}
					var barWidth = xOf(bar.end) - barLeft;
					// 宽度不够放下两三个字时不写文字，避免出现「开发…」这种碎字；完整信息在 tooltip 里
					var showLabel = barWidth >= 64;
					return h("div", {
						key: "b" + task.line,
						className: "kg_tl_bar" + (bar.kind === "open" ? " kg_tl_bar_open" : ""),
						title: tipOf(row),
						style: {
							left: barLeft + "px",
							width: Math.max(8, barWidth - 2) + "px",
							top: top + "px",
							background: color,
						},
						onClick: function () { open(task); },
						children: showLabel ? task.name : null,
					});
				}),
				(todayX >= 0 && todayX <= width)
					? h("div", { key: "today", className: "kg_tl_today", style: { left: todayX + "px" }, title: "今天" })
					: null,
			] }) });

			var toolbar = h("div", { key: "t", className: "kg_toolbar", children: [
				h("input", {
					key: "q", className: "kg_input", value: q, placeholder: "搜索任务 / 负责人 / 阶段",
					onChange: function (event) { setQ(event.target.value); },
				}),
				h("span", { key: "g", className: "kg_tl_switch", children: [
					h("button", {
						key: "day", type: "button", className: "kg_chip" + (dayView ? " kg_chip_on" : ""),
						onClick: function () { setGranularity("day"); }, children: "日视图",
					}),
					h("button", {
						key: "month", type: "button", className: "kg_chip" + (dayView ? "" : " kg_chip_on"),
						onClick: function () { setGranularity("month"); }, children: "月视图",
					}),
				] }),
				h("span", { key: "c", style: { color: "var(--kg-text3)", fontSize: "11px" }, children: "共 " + filtered.length + " 项 · 已排期 " + scheduled + " 项 · 按开始日期到完成日期" }),
				h("span", { key: "lg", className: "kg_tl_legend", children: [
					h("i", { key: "a", className: "kg_tl_lg kg_tl_lg_bar" }), h("span", { key: "b", children: "区间" }),
					h("i", { key: "c", className: "kg_tl_lg kg_tl_lg_ms" }), h("span", { key: "d", children: "只填完成日" }),
					h("i", { key: "e", className: "kg_tl_lg kg_tl_lg_open" }), h("span", { key: "f", children: "进行中" }),
				] }),
			] });

			if (filtered.length === 0) {
				return h("div", { className: "kg_tl_wrap", children: [toolbar, h("div", { key: "e", className: "kg_ph", children: "没有符合条件的任务" })] });
			}

			return h("div", { className: "kg_tl_wrap", children: [
				toolbar,
				h("div", { key: "tl", className: "kg_tl", children: [
					head,
					h("div", { key: "body", className: "kg_tl_body", children: [leftCol, canvas] }),
				] }),
				scheduled === 0
					? h("div", { key: "hint", className: "kg_tl_hint", children: "任务还没填开始日期或完成日期，时间线只列出任务名。填好后这里会按时段画出进度。" })
					: null,
			] });
		}

		function MemberCard(p) {
			var member = p.member;
			var inputPair = react.useState("");
			var input = inputPair[0];
			var setInput = inputPair[1];
			var aliases = member.gitNames || [];

			/** 别名去空白后交给上层；空串直接忽略，避免产生没有名字的 chip */
			function addAlias() {
				var alias = input.trim();
				if (alias === "") return;
				setInput("");
				p.onAddAlias(member.name, alias);
			}

			return h("div", { className: "kg_member", children: [
				h("div", { key: "h", className: "kg_member_h", children: [
					h("span", { key: "n", className: "kg_member_n", children: member.name }),
					h("span", { key: "c", className: "kg_member_c", children: aliases.length + " 个账号" }),
					h("button", {
						key: "d", type: "button", className: "kg_btn kg_btn_ghost kg_btn_danger", disabled: p.busy,
						title: "删除该成员（别名一并移除）",
						onClick: function () { p.onRemoveMember(member.name); },
						children: "删除",
					}),
				] }),
				h("div", { key: "a", className: "kg_member_a", children: aliases.length === 0
					? [h("span", { key: "empty", className: "kg_member_c", children: "还没有绑定 git 账号" })]
					: aliases.map(function (alias) {
						return h("span", { key: "chip-" + alias, className: "kg_alias", children: [
							h("span", { key: "t", children: alias }),
							h("button", {
								key: "x", type: "button", className: "kg_alias_x", title: "移除 " + alias, disabled: p.busy,
								onClick: function () { p.onRemoveAlias(member.name, alias); },
								children: "×",
							}),
						] });
					}) }),
				h("div", { key: "in", className: "kg_member_in", children: [
					h("input", {
						key: "i", className: "kg_input kg_input_sm", value: input,
						placeholder: "添加 git 账号，如 zhangsan",
						onChange: function (event) { setInput(event.target.value); },
						onKeyDown: function (event) { if (event.key === "Enter") addAlias(); },
					}),
					h("button", {
						key: "b", type: "button", className: "kg_btn", disabled: p.busy || input.trim() === "",
						onClick: addAlias, children: "添加",
					}),
				] }),
			] });
		}

		function PendingAuthor(p) {
			var author = p.author;
			var pickPair = react.useState("");
			var pick = pickPair[0];
			var setPick = pickPair[1];

			return h("div", { className: "kg_pend", children: [
				h("span", { key: "n", className: "kg_pend_n", children: author.name }),
				h("span", { key: "c", className: "kg_pend_c", children: author.commits + " 提交 · " + author.repoCount + " 个仓库" }),
				h("select", {
					key: "s", className: "kg_input kg_input_sm", value: pick,
					onChange: function (event) { setPick(event.target.value); },
					children: [h("option", { key: "none", value: "", children: "选负责人…" })].concat((p.members || []).map(function (member) {
						return h("option", { key: member.name, value: member.name, children: member.name });
					})),
				}),
				h("button", {
					key: "b", type: "button", className: "kg_btn", disabled: p.busy || pick === "",
					onClick: function () { p.onAssign(author.name, pick); setPick(""); },
					children: "归到",
				}),
			] });
		}

		function MembersView(p) {
			var view = p.view;
			var members = view.members || [];
			var authors = view.authors || [];
			var pending = authors.filter(function (author) { return !author.member; });
			var busyPair = react.useState(false);
			var busy = busyPair[0];
			var setBusy = busyPair[1];
			var errPair = react.useState("");
			var err = errPair[0];
			var setErr = errPair[1];
			var newPair = react.useState("");
			var newName = newPair[0];
			var setNewName = newPair[1];

			var aliasCount = members.reduce(function (total, member) {
				return total + ((member.gitNames || []).length);
			}, 0);

			/** 写回映射：成功让外层重拉 state，失败只报错、界面继续显示旧值 */
			function persist(next) {
				setBusy(true);
				setErr("");
				fetchJson(API + "/members", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ members: next }),
				}).then(function () {
					if (typeof p.onSaved === "function") p.onSaved();
				}).catch(function (error) {
					setErr(String(error && error.message ? error.message : error));
				}).finally(function () { setBusy(false); });
			}

			function addAlias(name, alias) {
				persist(members.map(function (member) {
					if (member.name !== name) return member;
					var names = (member.gitNames || []).slice();
					if (names.indexOf(alias) < 0) names.push(alias);
					return { name: member.name, gitNames: names };
				}));
			}

			function removeAlias(name, alias) {
				persist(members.map(function (member) {
					if (member.name !== name) return member;
					return { name: member.name, gitNames: (member.gitNames || []).filter(function (item) { return item !== alias; }) };
				}));
			}

			function removeMember(name) {
				persist(members.filter(function (member) { return member.name !== name; }));
			}

			function addMember() {
				var name = newName.trim();
				if (name === "") return;
				if (memberNames(members).indexOf(name) >= 0) {
					setErr("已经有同名成员：" + name);
					return;
				}
				setNewName("");
				persist(members.concat([{ name: name, gitNames: [] }]));
			}

			/** 归属一个作者：先从别人名下摘掉，再挂到目标成员，避免一个别名挂两处 */
			function assign(author, name) {
				var next = members.map(function (member) {
					return { name: member.name, gitNames: (member.gitNames || []).filter(function (item) { return item !== author; }) };
				});
				var hit = false;
				next = next.map(function (member) {
					if (member.name !== name) return member;
					hit = true;
					return { name: member.name, gitNames: member.gitNames.concat([author]) };
				});
				if (!hit) next.push({ name: name, gitNames: [author] });
				persist(next);
			}

			return h("div", { children: [
				h("div", { key: "t", className: "kg_toolbar", children: [
					h("span", { key: "c", style: { color: "var(--kg-text3)", fontSize: "11px" }, children: "负责人 " + members.length + " 人 · 已绑定账号 " + aliasCount + " 个 · 待归属 " + pending.length + " 个" }),
					h("span", { key: "h", style: { color: "var(--kg-text3)", fontSize: "11px", marginLeft: "auto" }, children: "改动即时保存" }),
				] }),
				err ? h("div", { key: "e", className: "kg_err", style: { margin: "0 0 12px" }, children: err }) : null,
				h("div", { key: "own", className: "kg_sec", children: [
					h("div", { key: "h", className: "kg_sec_t", children: ["已归属负责人", h("small", { key: "s", children: "点 chip 上的 × 可移除别名" })] }),
					members.length === 0
						? h("div", { key: "e", className: "kg_card_s", children: "还没有成员，先新增一个负责人" })
						: h("div", { key: "g", className: "kg_member_grid", children: members.map(function (member) {
							return h(MemberCard, {
								key: member.name, member: member, busy: busy,
								onAddAlias: addAlias, onRemoveAlias: removeAlias, onRemoveMember: removeMember,
							});
						}) }),
					h("div", { key: "add", className: "kg_member_in", style: { marginTop: "10px" }, children: [
						h("input", {
							key: "i", className: "kg_input kg_input_sm", value: newName, placeholder: "新增负责人姓名",
							onChange: function (event) { setNewName(event.target.value); },
							onKeyDown: function (event) { if (event.key === "Enter") addMember(); },
						}),
						h("button", { key: "b", type: "button", className: "kg_btn", disabled: busy || newName.trim() === "", onClick: addMember, children: "新增成员" }),
					] }),
				] }),
				h("div", { key: "pend", className: "kg_sec", children: [
					h("div", { key: "h", className: "kg_sec_t", children: ["待归属的提交人", h("small", { key: "s", children: "来自三仓库的 git 作者，尚未对应到负责人" })] }),
					pending.length === 0
						? h("div", { key: "e", className: "kg_card_s", children: "出现过的提交人都已归属" })
						: h("div", { key: "l", children: pending.map(function (author) {
							return h(PendingAuthor, { key: author.name, author: author, members: members, busy: busy, onAssign: assign });
						}) }),
				] }),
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
			var editPair = react.useState(false);
			var editing = editPair[0];
			var setEditing = editPair[1];
			var project = view.project || {};
			// 说明随来源变化：用户要知道这些阶段现在归谁管，否则会以为还得去改外部 md
			var sourceLabel = project.stageSource === "自定义"
				? "插件内定义，按绑定的 TODOLIST 阶段自动推进"
				: project.stageSource === "由 TODOLIST 生成"
					? "按 TODOLIST 分组自动生成，尚未自定义"
					: project.stageSource === "外部阶段文档"
						? "来自外部阶段文档（可在插件内改为自定义）"
						: "未配置";
			return h("div", { children: [
				h("div", { key: "c", className: "kg_sec", children: h(MetricCards, { metrics: view.metrics, reconcile: view.reconcile }) }),
				(view.warnings && view.warnings.length) ? h("div", { key: "w", className: "kg_sec", children: h("div", { className: "kg_list", children: view.warnings.map(function (text, index) {
					return h("div", { key: index, className: "kg_alert", children: ["⚠ ", text] });
				}) }) }) : null,
				h("div", { key: "st", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: [
						"项目分期",
						h("small", { key: "s", children: sourceLabel }),
						h("button", {
							key: "e", type: "button", className: "kg_btn kg_btn_ghost", style: { marginLeft: "auto" },
							onClick: function () { setEditing(!editing); },
							children: editing ? "收起" : "编辑分期",
						}),
					] }),
					editing
						? h(StageEditor, {
							key: "ed", stages: project.stages || [], titles: project.todolistTitles || [],
							onSaved: function () { setEditing(false); if (typeof p.onSaved === "function") p.onSaved(); },
							onCancel: function () { setEditing(false); },
						})
						: h(StageBand, { key: "b", stages: project.stages }),
				] }),
				h("div", { key: "rp", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["仓库", h("small", { key: "s", children: "只读镜像，不改工作副本" })] }),
					h("div", { key: "g", className: "kg_grid3", children: view.repos.map(function (repo) {
						return h(RepoCard, { key: repo.key, repo: repo, members: view.members });
					}) }),
				] }),
				h("div", { key: "td", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["TODOLIST", h("small", { key: "s", children: view.project.todolist.path })] }),
					h(TodoBar, { key: "b", project: view.project }),
				] }),
				h("div", { key: "lg", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["对账提示", h("small", { key: "s", children: "未开始但有代码提交，建议核对后更新 TODOLIST" })] }),
					h(LaggingList, { key: "b", reconcile: view.reconcile, members: view.members }),
				] }),
				h("div", { key: "ac", className: "kg_sec", children: [
					h("div", { key: "t", className: "kg_sec_t", children: ["最近活动", h("small", { key: "s", children: "三仓库近期提交" })] }),
					h(ActivityList, { key: "b", activity: view.activity, members: view.members }),
				] }),
			] });
		}

		function PanelBody(p) {
			var tab = p.tab;
			if (tab === "board") {
				return h(BoardView, { view: p.view, onOpenTask: p.onOpenTask });
			}
			if (tab === "timeline") {
				return h(TimelineView, { view: p.view, onOpenTask: p.onOpenTask });
			}
			if (tab === "members") {
				return h(MembersView, { view: p.view, onSaved: p.onSaved });
			}
			if (tab === "gantt") {
				return h(Placeholder, { title: "甘特图（P2）", desc: "按任务实际区间画条、完成日期画里程碑；计划日期需 TODOLIST 增列后再做计划 vs 实际。" });
			}
			return h(Overview, { view: p.view, onSaved: p.onSaved });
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
			var themePair = react.useState(loadTheme());
			var theme = themePair[0];
			var setTheme = themePair[1];
			// 头部徽标是用户自己填的文字：点开就地编辑，回车保存、Esc 取消
			var badgeEditPair = react.useState(false);
			var badgeEditing = badgeEditPair[0];
			var setBadgeEditing = badgeEditPair[1];
			var badgeDraftPair = react.useState("");
			var badgeDraft = badgeDraftPair[0];
			var setBadgeDraft = badgeDraftPair[1];
			var badgeEditingRef = react.useRef(false);
			var badgeBusy = react.useRef(false);
			var mounted = react.useRef(true);

			function startBadgeEdit(initial) {
				badgeEditingRef.current = true;
				setBadgeDraft(initial || "");
				setBadgeEditing(true);
			}

			function stopBadgeEdit() {
				badgeEditingRef.current = false;
				setBadgeEditing(false);
			}

			/**
			 * 保存徽标文字。
			 *
			 * 只提交 badgeText 一个字段：/config 是部分更新，其它配置原样保留。
			 * 留空表示「不显示徽标」，与「没设置过」等价，都走同一个空值分支。
			 */
			function saveBadge(text) {
				if (badgeBusy.current) return;
				stopBadgeEdit();
				var next = String(text || "").trim();
				var current = (view && view.project && view.project.badgeText) || "";
				if (next === current) return;
				badgeBusy.current = true;
				fetchJson(API + "/config", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ config: { badgeText: next } }),
				}).then(function () {
					load(true);
				}).catch(function (error) {
					setErr(String(error && error.message ? error.message : error));
				}).finally(function () { badgeBusy.current = false; });
			}

			/** 切换主题并记住选择；只在用户主动点击时写入存储。 */
			function cycleTheme() {
				var next = nextTheme(theme);
				setTheme(next);
				saveTheme(next);
			}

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
					if (event.key !== "Escape") return;
					// 正在编辑徽标时，Esc 交给输入框自己取消，不要顺手把面板关掉
					if (badgeEditingRef.current) return;
					p.onClose();
				}
				document.addEventListener("keydown", onKey);
				return function () { document.removeEventListener("keydown", onKey); };
			}, []);

			var badgeText = (view && view.project && view.project.badgeText) || "";
			// 徽标完全由用户自定义：有文字就显示可点击的文本，没文字只留一个淡色入口
			var badgeNode;
			if (badgeEditing) {
				badgeNode = h("input", {
					key: "s", className: "kg_input kg_badge_input", value: badgeDraft, autoFocus: true,
					placeholder: "输入分期文字，留空则不显示",
					onChange: function (event) { setBadgeDraft(event.target.value); },
					onKeyDown: function (event) {
						if (event.key === "Enter") {
							event.preventDefault();
							event.stopPropagation();
							saveBadge(badgeDraft);
						} else if (event.key === "Escape") {
							event.preventDefault();
							event.stopPropagation();
							stopBadgeEdit();
						}
					},
					onBlur: function () {
						if (!badgeEditingRef.current) return;
						saveBadge(badgeDraft);
					},
				});
			} else if (badgeText) {
				badgeNode = h("span", {
					key: "s", className: "kg_stage kg_stage_btn", title: "点击编辑分期文字",
					onClick: function () { startBadgeEdit(badgeText); },
					children: badgeText,
				});
			} else {
				badgeNode = h("button", {
					key: "s", type: "button", className: "kg_stage kg_stage_add", title: "设置面板头部的分期文字",
					onClick: function () { startBadgeEdit(""); },
					children: "+ 分期文字",
				});
			}
			var title = h("div", { key: "t", className: "kg_head", children: [
				h("div", { key: "l", children: [
					h("div", { key: "a", className: "kg_title", children: "Gogs 项目进度" }),
					h("div", { key: "b", className: "kg_proj", children: (view && view.project && view.project.name) || "示例项目" }),
				] }),
				badgeNode,
				h("div", { key: "sp", className: "kg_spacer" }),
				view && view.generatedAt ? h("span", { key: "g", className: "kg_proj", children: "更新于 " + fmtDate(view.generatedAt) }) : null,
				h("button", {
					key: "th", type: "button", className: "kg_btn kg_btn_icon",
					title: "主题：" + themeLabel(theme) + "（点击切换：跟随 DSH → 浅色 → 深色）",
					"aria-label": "切换面板主题，当前为" + themeLabel(theme),
					onClick: cycleTheme,
					children: themeIcon(theme),
				}),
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
				{ id: "members", label: "成员" },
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
			else body = h("div", { key: "b", className: "kg_body", children: h(PanelBody, { tab: tab, view: view, onOpenTask: setSelected, onSaved: function () { load(true); } }) });

			var panel = h("div", {
				className: "kg_panel", role: "dialog", "aria-modal": "true", "aria-label": "Gogs 项目进度",
				"data-kg-theme": theme,
				onClick: function (event) { event.stopPropagation(); },
				children: [title, tabs, h("div", { key: "main", className: "kg_main", children: [
					body,
					selected ? h(TaskDrawer, { key: "d", task: selected, members: view && view.members, onClose: function () { setSelected(null); }, onSaved: function () { load(true); } }) : null,
				] })],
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
		// 纯函数导出：仅供 tools/verify-client.mjs 断言排期算法，不参与渲染
		exports.schedule = { parseDay: parseDay, addDays: addDays, dayOffset: dayOffset, taskBar: taskBar, buildSchedule: buildSchedule };
		// 组件导出：仅供 tools/verify-client.mjs 断言「点卡片能打开详情」的链路，不参与渲染
		exports.PanelBody = PanelBody;
		exports.BoardView = BoardView;
		exports.groupDev = groupDev;
		exports.MasterCard = MasterCard;
		exports.TaskCard = TaskCard;
		exports.TaskDrawer = TaskDrawer;
		// 主题工具导出：仅供验证脚本断言循环顺序与默认值
		exports.theme = { THEMES: THEMES, loadTheme: loadTheme, nextTheme: nextTheme, themeLabel: themeLabel };
		// 成员相关导出：仅供验证脚本断言作者映射与成员页渲染
		exports.authorLabel = authorLabel;
		exports.MembersView = MembersView;
		exports.MemberCard = MemberCard;
		return module.exports;
	},
});
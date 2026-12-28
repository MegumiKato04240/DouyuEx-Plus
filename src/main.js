"use strict";
// ==UserScript==
// @name         DouyuEx-Plus - 斗鱼观赛增强版
// @namespace    https://github.com/MegumiKato04240/DouyuEx-Plus
// @icon         data:image/webp;base64,__DOUYUEX_ICON_WEBP__
// @version      2026.12.28.01
// @description  DouyuEx-Plus 斗鱼观赛增强脚本（基于 DouyuEx 衍生）：WebGL 实时超分与拖拽对比、6657 CS 赛事解说音效（直播/回放通用）、Arena 场馆零损提速、一键纯净观赛、卡顿自恢复、原画秒开、屏蔽广告与 P2P、同屏多开、自动更新等
// @author       MegumiKato04240 (based on DouyuEx by qianjiachun)
// @homepageURL  https://github.com/MegumiKato04240/DouyuEx-Plus
// @supportURL   https://github.com/MegumiKato04240/DouyuEx-Plus/issues
// @license      MIT
// @match			*://*.douyu.com/0*
// @match			*://*.douyu.com/1*
// @match			*://*.douyu.com/2*
// @match			*://*.douyu.com/3*
// @match			*://*.douyu.com/4*
// @match			*://*.douyu.com/5*
// @match			*://*.douyu.com/6*
// @match			*://*.douyu.com/7*
// @match			*://*.douyu.com/8*
// @match			*://*.douyu.com/9*
// @match			*://*.douyu.com/beta/*
// @match			*://*.douyu.com/topic/*
// @include      /^https?:\/\/www\.douyu\.com\/[a-zA-Z][a-zA-Z0-9_-]*\/?(?:[?#].*)?$/
// @match        *://www.douyu.com/member/cp/getFansBadgeList
// @match        *://passport.douyu.com/*
// @match        *://msg.douyu.com/*
// @match        *://yuba.douyu.com/*
// @match        *://v.douyu.com/*
// @match        *://cz.douyu.com/*
// @require      https://registry.npmmirror.com/flv.js/1.6.2/files/dist/flv.min.js
// @require      https://registry.npmmirror.com/gif.js/0.2.0/files/dist/gif.js
// @require      https://registry.npmmirror.com/three/0.80.0/files/build/three.min.js
// @resource     douyuExXlsx https://registry.npmmirror.com/xlsx/0.16.4/files/dist/xlsx.full.min.js#sha256=a4d5a51d41cb54f6dc1b5424882a80e3a562386a3ed54c8d4718ecb5b3726968
// @require      https://registry.npmmirror.com/dompurify/2.3.6/files/dist/purify.min.js
// @grant        GM_openInTab
// @grant        GM_getResourceText
// @grant        GM_xmlhttpRequest
// @grant        GM_setClipboard
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_cookie
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @run-at       document-start
// @connect      douyucdn.cn
// @connect      douyu.com
// @connect      qq.com
// @connect      douyuex.com
// @connect      bilibili.com
// @connect      huya.com
// @connect      shadiao.app
// @connect      fz996.com
// @connect      doseeing.com
// ==/UserScript==
function initPkg_Safe(name, fn) {
  try {
    if (typeof fn === "function") fn();
  } catch (e) {
    console.error("[DouyuEx] 初始化失败：" + name, e);
  }
}

function init() {
  initPkg_Safe("RepeatedDanmaku", startRepeatedDanmaku);
  initPkg_Safe("ShowDanmaku_ScriptHook", initPkg_ShowDanmaku_ScriptHook);
  initPkg_Safe("ScriptHook", initScriptHook);
  initPkg_Safe("Night_Set_Fast", initPkg_Night_Set_Fast);
  initPkg_Safe("ResponseHook", initResponseHook);
  initPkg_Safe("ShowDanmaku", initPkg_ShowDanmaku);
  initPkg_Safe("Update_checkVersion", Update_checkVersion);
  initPkg_Safe("KillP2P", initKillP2P);
  initPkg_Safe("HighestVideoQuality", initHighestVideoQuality);
  initPkg_Safe("NoLogin", initPkg_NoLogin);
  initPkg_Safe("RemoveAD", removeAD);
  initPkg_Safe("Console", initPkg_Console);
  initPkg_Safe("Menu", initPkg_Menu);
  initPkg_Safe("Reset", initPkg_Reset);
  initPkg_Safe("FollowList", initPkg_FollowList);
}
function initPkg() {
  if (typeof douyuExStartViewingTools === "function") douyuExStartViewingTools(Monitor_setVisible);
  initPkg_Safe("FullScreen", initFullScreen);
  initPkg_DanmakuTail();
  initPkg_Night();
  initPkg_ExIcon();
  initPkg_ExPanel();
  // initPkg_RealAudience();
  initPkg_CopyRealLive();
  initPkg_AudioLine();
  initPkg_RemoveAD();
  initPkg_Shield();
  initPkg_BagInfo();
  initPkg_Update();
  // initPkg_SyncJoy();
  Arena_addToolbarButton();
  // initPkg_MiniProgram();
  initPkg_PopupPlayer();
  initPkg_VideoTools();
  initPkg_ExpandTool();
  initPkg_Refresh();
  initPkg_BarrageLoop();
  initPkg_FansContinue();
  // initPkg_FishFood();
  initPkg_Sign();
  initPkg_BarragePanel();
  // initPkg_AdVideo();
  initPkg_AccountList();
  initPkg_ChatTools();
  initPkg_MonthCost();
  initPkg_RoomVip();
  // initPkg_WeeklyPanel();
  initPkg_DanmakuCollect();
  initPkg_RestoreYuba();
  initPkg_ChangeDanmakuLengthLimit();
  initPkg_CheckAnchorPocket();
  initPkg_LastLiveTime();
  initPkg_VolumeMouseScrolling();
  initPkg_Safe("StarPrompt", initPkg_StarPrompt);
}
function initPkg_Timer() {
  // initPkg_FishPond_Timer();
  initPkg_LevelTask_Timer();
  initPkg_Sign_OPFOY_Timer();
  initPkg_DisableCloseJump_Timer();
}
function initTimer() {
  initPkg_Timer();
}

function initStyles() {
  let host = document.head || document.documentElement;
  if (!host) {
    document.addEventListener("DOMContentLoaded", initStyles, { once: true });
    return;
  }
  let style = document.createElement("style");
  style.appendChild(
    document.createTextNode(`
		body{position:relative;}
		/*编译器标记 勿删*/
		`)
  );
  host.appendChild(style);
}

// 编译器标记 勿删

(async function () {
  if (!location.hostname.endsWith("douyu.com")) return;
  // Alias entry points can also name a non-room page.
  if (location.hostname === "www.douyu.com" && /^\/[a-z][\w-]*\/?$/i.test(location.pathname)) {
    const startAliasWatcher = () => {
      if (document.querySelector("#js-player-video-case,.layout-Player-videoEntity")) {
        initRouter(location.href);
        return;
      }
      const target = document.body || document.documentElement;
      if (!target) return;
      const observer = new MutationObserver(() => {
        if (!document.querySelector("#js-player-video-case,.layout-Player-videoEntity")) return;
        observer.disconnect();
        clearTimeout(timeout);
        initRouter(location.href);
      });
      observer.observe(target, {childList:true,subtree:true});
      const timeout = setTimeout(() => observer.disconnect(), 30000);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", startAliasWatcher, { once: true });
    } else {
      startAliasWatcher();
    }
    return;
  }
  initRouter(window.location.href);
})();

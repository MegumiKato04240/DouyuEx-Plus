const fs = require('node:fs');
const path = require('node:path');
const [input, output, requestedVersion] = process.argv.slice(2);
let code = fs.readFileSync(input, 'utf8').replace(/\r\n/g, '\n');
const previous = fs.readFileSync(path.join(__dirname, 'adapt.cjs'), 'utf8').replace(/\r\n/g, '\n');
const upstreamVersion = code.match(/^\/\/ @version\s+([^\s]+)/m)?.[1];
if (!upstreamVersion) throw Error('Could not read upstream userscript version');
const version = requestedVersion || upstreamVersion;

function edit(from, to, count = 1) {
  const actual = code.split(from).length - 1;
  if (actual !== count) throw Error(`Expected ${count}, found ${actual}: ${from.slice(0, 90)}`);
  code = code.replaceAll(from, () => to);
}
function between(start, end, body) {
  const a = code.indexOf(start), b = code.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw Error(`Missing range: ${start}`);
  edit(code.slice(a, b), body);
}
function previousHelpers(start, end) {
  const a = previous.indexOf(start), b = previous.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw Error(`Missing prior helpers: ${start}`);
  return previous.slice(a, b);
}

// Upstream releases may still include the standalone promotion.
if (code.includes('function initPkg_Fkbuff() {')) {
  edit('    initPkg_Fkbuff();\n', '');
  const start = code.indexOf('function initPkg_Fkbuff() {');
  const end = code.indexOf('\n}\n', code.indexOf('function initPkg_Fkbuff_Func() {', start));
  const block = code.slice(start, end + 3);
  const names = Array.from(block.matchAll(/^function (\w+)\(/gm), m => m[1]);
  if (names.join(',') !== 'initPkg_Fkbuff,initPkg_Fkbuff_Dom,Fkbuff_insertIcon,initPkg_Fkbuff_Func' || !block.includes('https://fkbuff.com/')) throw Error('Unexpected promotion module; inspect upstream changes');
  edit(block + '\n', '');
}
edit('"use strict";\n// ==UserScript==', '// ==UserScript==');
const githubOwner = process.env.DOUYUEX_GITHUB_OWNER || '';
if (githubOwner && !/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(githubOwner)) throw Error('Invalid GitHub owner');
const githubRepo = process.env.DOUYUEX_GITHUB_REPO || 'DouyuEx-Plus';
const releaseURL = githubOwner ? `https://github.com/${githubOwner}/${githubRepo}/releases/latest/download/douyuex.user.js` : 'none';
const releasePageURL = githubOwner ? `https://github.com/${githubOwner}/${githubRepo}/releases/latest` : '';
const releaseApiURL = githubOwner ? `https://api.github.com/repos/${githubOwner}/${githubRepo}/releases/latest` : '';
const fallbackVersionURL = githubOwner ? `https://raw.githubusercontent.com/${githubOwner}/${githubRepo}/adapted/dist/douyuex_version.txt` : '';
const extraConnect = githubOwner ? '// @connect      api.github.com\n// @connect      raw.githubusercontent.com\n' : '';
const seamlessQualityCode = fs.readFileSync(path.join(__dirname, 'seamless-quality.js'), 'utf8').replace(/\r\n/g, '\n');
const arenaPerfCode = fs.readFileSync(path.join(__dirname, 'arena-perf.js'), 'utf8').replace(/\r\n/g, '\n');
const csAudioCode = fs.readFileSync(path.join(__dirname, 'cs-audio.js'), 'utf8').replace(/\r\n/g, '\n');
const videoSRCode = fs.readFileSync(path.join(__dirname, 'video-sr.js'), 'utf8').replace(/\r\n/g, '\n');
edit('// ==/UserScript==', `${extraConnect}// @downloadURL  ${releaseURL}\n// @updateURL    ${releaseURL}\n// ==/UserScript==\n"use strict";\n${seamlessQualityCode}\n${arenaPerfCode}\n${csAudioCode}\n${videoSRCode}\ntry { globalThis.douyuExSeamlessQuality?.bootSeamlessQuality({ getValue: typeof GM_getValue === "function" ? GM_getValue : null, storage: localStorage, locationObj: location, doc: document }); } catch {}\n`);
edit(`// @version      ${upstreamVersion}`, `// @version      ${version}`);
edit(`var curVersion = "${upstreamVersion}";`, `var curVersion = "${version}";`);
const forkUpdateHelper = fs.readFileSync(path.join(__dirname, 'fork-update.js'), 'utf8').replace(/\r\n/g, '\n');
const updateConfigJson = JSON.stringify({
  owner: githubOwner,
  downloadURL: githubOwner ? releaseURL : '',
  releasePageURL,
  apiURL: releaseApiURL,
  fallbackVersionURL,
});
between('function checkUpdate_Src() {', '\nfunction Update_showTip(a) {', `${forkUpdateHelper}
const douyuExUpdateConfig = ${updateConfigJson};
let douyuExUpdateInFlight = null;

function douyuExRequestText(url, headers) {
    return new Promise(resolve => {
        try {
            GM_xmlhttpRequest({
                method: "GET",
                url,
                headers,
                responseType: "text",
                timeout: 8000,
                onload: function(response) {
                    resolve({
                        status: Number(response?.status || 0),
                        text: response?.responseText ?? response?.response ?? "",
                    });
                },
                onerror: function() { resolve({ status: 0, text: "", reason: "network-error" }); },
                ontimeout: function() { resolve({ status: 0, text: "", reason: "timeout" }); },
            });
        } catch {
            resolve({ status: 0, text: "", reason: "exception" });
        }
    });
}

function douyuExFetchLatestRelease() {
    if (!douyuExUpdateConfig.apiURL && !douyuExUpdateConfig.fallbackVersionURL) {
        return Promise.resolve({ ok: false, reason: "no-remote" });
    }
    if (douyuExUpdateInFlight) return douyuExUpdateInFlight;
    douyuExUpdateInFlight = (async () => {
        const helper = globalThis.douyuExForkUpdate;
        if (douyuExUpdateConfig.apiURL) {
            const primary = await douyuExRequestText(douyuExUpdateConfig.apiURL, { Accept: "application/vnd.github+json" });
            if (primary.status >= 200 && primary.status < 300) {
                const parsed = helper?.parseLatestRelease(primary.text);
                if (parsed) return { ok: true, version: parsed.version, tagName: parsed.tagName, source: "api" };
            }
        }
        if (douyuExUpdateConfig.fallbackVersionURL) {
            const sep = douyuExUpdateConfig.fallbackVersionURL.includes("?") ? "&" : "?";
            const fallback = await douyuExRequestText(douyuExUpdateConfig.fallbackVersionURL + sep + "t=" + Date.now(), { Accept: "text/plain" });
            if (fallback.status >= 200 && fallback.status < 300) {
                const parsed = helper?.parseVersionText(fallback.text);
                if (parsed) return { ok: true, version: parsed.version, tagName: parsed.tagName, source: "raw" };
            }
        }
        return { ok: false, reason: "all-sources-failed" };
    })().finally(() => {
        douyuExUpdateInFlight = null;
    });
    return douyuExUpdateInFlight;
}

async function Update_checkVersion(isShowNotUpdate = false, openIfAvailable = false) {
    const helper = globalThis.douyuExForkUpdate;
    if (!douyuExUpdateConfig.owner || !helper) {
        if (isShowNotUpdate || openIfAvailable) {
            showMessage("【版本更新】当前版本 " + curVersion + "（本地适配版，未配置远端更新源）", "info");
        }
        return false;
    }
    const force = Boolean(isShowNotUpdate || openIfAvailable);
    const now = Date.now();
    if (!force) {
        let cached = null;
        try { cached = helper.readFreshCache(GM_getValue("Ex_ForkUpdateCache", null), now); } catch {}
        if (cached) {
            const need = helper.compareVersions(cached.latestVersion, curVersion) > 0;
            isNeedUpdate = need;
            lastestVersion = cached.latestVersion;
            if (need) {
                Update_showMessage();
                Update_showTip(true);
            }
            return need;
        }
    }
    const res = await douyuExFetchLatestRelease();
    if (!res.ok) {
        if (force) {
            showMessage(\`【版本更新】检查更新失败，可点击<a href="\${douyuExUpdateConfig.downloadURL}" target="_blank">直接安装最新脚本</a>或<a href="\${douyuExUpdateConfig.releasePageURL}" target="_blank">查看Release</a>\`, "warning", { timeout: 80 });
        }
        return false;
    }
    try { GM_setValue("Ex_ForkUpdateCache", { checkedAt: now, latestVersion: res.version }); } catch {}
    const need = helper.compareVersions(res.version, curVersion) > 0;
    isNeedUpdate = need;
    lastestVersion = res.version;
    if (need) {
        Update_showTip(true);
        Update_showMessage();
        if (openIfAvailable) openPage(douyuExUpdateConfig.downloadURL, true);
        return true;
    }
    Update_showTip(false);
    if (force) {
        showMessage(\`【版本更新】当前版本 \${curVersion} 已为最新，<a href="\${douyuExUpdateConfig.releasePageURL}" target="_blank">查看Release</a> | <a href="\${douyuExUpdateConfig.downloadURL}" target="_blank">重新安装</a>\`, "success", { timeout: 80 });
    }
    return false;
}

function Update_openUpdatePage() {
    if (!douyuExUpdateConfig.owner) {
        showMessage("【版本更新】当前版本 " + curVersion + "（本地适配版，未配置远端更新源）", "info");
        return;
    }
    if (isNeedUpdate) {
        openPage(douyuExUpdateConfig.downloadURL, true);
        return;
    }
    Update_checkVersion(true, true);
}
`);
between('function Update_showMessage() {', '\n}\n', `function Update_showMessage() {
    if (!douyuExUpdateConfig.owner) return;
    let msg = \`【版本更新】发现新版本 \${lastestVersion}，点击<a href="\${douyuExUpdateConfig.downloadURL}" target="_blank">直接更新</a>或<a href="\${douyuExUpdateConfig.releasePageURL}" target="_blank">查看Release说明</a>\`;
    showMessage(msg, "error", {
        timeout: 100
    });`);

const roomHelpers = previousHelpers('function douyuExRoomId(value)', '\nvar B=douyuExCurrentRoomId()')
  .replace('document.documentElement.innerHTML', '(document.documentElement?.innerHTML || "")')
  .replace('const hide=!GM_getValue(setting,true);', 'if (douyuExViewingTools) { douyuExViewingTools.toggleSidebar(); return; } const hide=!GM_getValue(setting,true);')
  .replace(/\bU\(style\)/g, 'StyleHook_remove(style)').replace(/\btl\(style/g, 'StyleHook_set(style').replace(/\bT\(hide/g, 'showMessage(hide');
between('var url = document.getElementsByTagName("html")[0].innerHTML;', 'var my_uid =', `${roomHelpers}\nvar rid = douyuExCurrentRoomId();\n\n`);
edit('if (!dom2 || !dom1 && !dom3) return;', `if (!dom2 || (!dom1 && !dom3) || !document.querySelector(".layout-Player-chat")) return;
        rid = douyuExRoomId(unsafeWindow.room_id) || rid || douyuExCurrentRoomId();
        if (!rid) return;`);
edit('function initPkg() {\n', 'function initPkg() {\n    douyuExSetupSidebarAds();\n    douyuExStartViewingTools();\n');
edit('function initPkg_DanmakuTail() {\n', 'function initPkg_DanmakuTail() {\n    if (!document.querySelector(".ChatToolBar__left") || !document.querySelector(".layout-Player-chat")) return;\n');
edit('b = document.querySelector(".ToolbarGiftArea-container");', 'b = document.querySelector(".ToolbarGiftArea-container") || document.querySelector("#js-backpack-enter")?.parentElement || document.querySelector("#js-player-toolbar, .PlayerToolbar, .layout-Player-chat");');
edit(`if (b && b.childNodes.length > 1) b.insertBefore(a, b.childNodes[1]); else {
        b = getValidDom([ ".subTitleContainer__-vzhr" ]);
        b.appendChild(a);
    }`, 'douyuExMountTitleControl(a, b);', 2);
for (const id of ['copy-real-live', 'ex-audio-line']) edit(`document.getElementById("${id}").addEventListener`, `document.getElementById("${id}")?.addEventListener`);
edit('let dom_barrage = document.getElementById("js-barrage-list").parentNode;\n    dom_barrage.id = "js-barrage-list-parent";', 'const dom_barrage = document.getElementById("js-barrage-list")?.parentElement;\n    if (dom_barrage) dom_barrage.id = "js-barrage-list-parent";');
between('function getUserName() {', '\n}\n', `async function getUserName() {
    if (!my_uid) return "";
    try {
        const response = await fetch("https://www.douyu.com/member/cp", {credentials: "include"});
        if (!response.ok) return "";
        return new DOMParser().parseFromString(await response.text(), "text/html").querySelector(".uname_con")?.title || "";
    } catch { return ""; }`);
between('async function setFansBadgeList() {', '\n}\n', `async function setFansBadgeList() {
    if (!my_uid) return;
    try {
        const response = await fetch("https://www.douyu.com/member/cp/getFansBadgeList", {credentials: "include"});
        if (!response.ok) return;
        const page = new DOMParser().parseFromString(await response.text(), "text/html");
        myFansBadgeList = Array.from(page.querySelectorAll(".fans-badge-list [data-fans-room]"), node => node.getAttribute("data-fans-room"));
    } catch (error) { console.debug("[DouyuEx] 粉丝牌列表暂不可用", error); }`);
edit('    checkLevelTask();\n    setInterval(checkLevelTask, 35 * 1e3);', '    if (!my_uid || !rid) return;\n    const run = () => checkLevelTask().catch(error => console.debug("[DouyuEx] 等级任务暂不可用", error));\n    run();\n    setInterval(run, 35 * 1e3);');
edit('let tasks = await getLevelTasks(ids);', 'let tasks = ids ? await getLevelTasks(ids) : [];');
edit('let ids = ret.data.taskIds.join(",");', 'let ids = Array.isArray(ret?.data?.taskIds) ? ret.data.taskIds.join(",") : "";');
const taskListStart = code.indexOf('function getLevelTasks(ids) {');
const taskListEnd = code.indexOf('\n}\n', taskListStart);
const taskList = code.slice(taskListStart, taskListEnd);
if (!taskList.includes('resolve(ret.data.list);')) throw Error('Missing level task response');
edit(taskList, taskList.replace('resolve(ret.data.list);', 'resolve(Array.isArray(ret?.data?.list) ? ret.data.list : []);'));

edit('document.getElementById("__video2") || document.querySelector(".layout-Player-videoEntity video")', 'douyuExMainVideo()');
edit('document.getElementById("__video2")', 'douyuExMainVideo()', 11);
edit('document.querySelector(".layout-Player-videoEntity video")', 'douyuExMainVideo()', 2);
edit('const videoDom = document.querySelector("video");', 'const videoDom = douyuExMainVideo();\n            if (!videoDom) return;\n            liveVideoNode = videoDom;');
edit('if (controlbar) {\n            clearInterval(timer);\n            initPkg_Refresh_Video_Dom();', 'if (controlbar && document.querySelector(".menu-da2a9e")) {\n            clearInterval(timer);\n            initPkg_Refresh_Video_Dom();');
const legacyAutoHide = code.includes('function VideoTools_bindControlbarAutoHide()')
  ? '\n            VideoTools_bindControlbarAutoHide();' : '';
edit(`if (controlbar) {\n            clearInterval(timer);${legacyAutoHide}\n            liveVideoNode = douyuExMainVideo();`,
  `if (controlbar && document.querySelector(".menu-da2a9e")) {\n            clearInterval(timer);${legacyAutoHide.replace('VideoTools_bind', 'if (!douyuExUsesNextGiftLayout()) VideoTools_bind')}\n            liveVideoNode = douyuExMainVideo();`);
for (const id of ['js-player-toolbar', 'js-player-asideMain']) edit(`document.getElementById("${id}").addEventListener("mouseover", hideFilterOnLeave)`, `document.getElementById("${id}")?.addEventListener("mouseover", hideFilterOnLeave)`);
edit('getValidDom([ ".inputView-2a65aa", ".inputView-620ab7" ]).addEventListener(', 'getValidDom([ ".inputView-2a65aa", ".inputView-620ab7", "#js-player-video-first [class^=inputView-]", ".ChatSend-txt" ])?.addEventListener(', 2);

const giftHelpers = previousHelpers('const douyuExNextGiftStyle=', "}`);\nreplace(`function Dt") + '}';
const readableGiftHelpers = giftHelpers.replace(/\bfn\(/g, 'refresh_Video_getStatus(')
  .replace(/\bFt\(/g, 'ExPanel_onGiftBarHide(').replace(/\bHt\(/g, 'ExPanel_onGiftBarShow(')
  .replace(/\bzt\(/g, 'refresh_Video_setStyle(').replace(/\btl\(/g, 'StyleHook_set(').replace(/\bU\(/g, 'StyleHook_remove(');
edit('let video_num = 0;', `${readableGiftHelpers.split('function refresh_Video_getStatus()')[0]}let video_num = 0;`);
between('function refresh_Video_getStatus() {\n    let dom_toolbar', '\nfunction initPkg_Refresh_Video_Set()', readableGiftHelpers.slice(readableGiftHelpers.indexOf('function refresh_Video_getStatus()')) + '\n');
between('function ExPanel_isGiftBarHidden() {', '\n}\n', 'function ExPanel_isGiftBarHidden() {\n    return refresh_Video_getStatus();');
edit('const playerToolbar = document.getElementById("js-player-toolbar");', 'const playerToolbar = document.getElementById(douyuExUsesNextGiftLayout() ? "js-player-controlbar" : "js-player-toolbar");');
between('function initPkg_Refresh_Video_Func() {', '    function changeToolBarZIndex() {', `function initPkg_Refresh_Video_Func() {
    if (douyuExUsesNextGiftLayout()) {
        StyleHook_set("Ex_Style_NextControls", douyuExNextControls + ":not(:has(> #js-player-controlbar [class^=ControlBar-].is-hidden)){bottom:0!important}");
    } else {
        new DomHook(".right-e7ea5d", true, changeToolBarZIndex);
        new DomHook(".right-17e251", true, changeToolBarZIndex);
    }
`);
edit('function changeToolBarZIndex() {', 'function changeToolBarZIndex() {\n        if (douyuExUsesNextGiftLayout()) return;');
edit('if (!dom_toolbar || !dom_video || !dom_refresh) return;', 'if ((!dom_toolbar && !douyuExUsesNextGiftLayout()) || !dom_video || !dom_refresh) return;');
edit(`if ("hidden" == dom_toolbar.style.visibility) {
            dom_toolbar.style.visibility = "visible";
            if ("function" === typeof ExPanel_onGiftBarShow) ExPanel_onGiftBarShow();
            dom_video.style = "";`, 'if (refresh_Video_getStatus()) {\n            douyuExSetGiftLayout(false, dom_toolbar, dom_video);');
edit(`dom_toolbar.style.visibility = "hidden";
            if ("function" === typeof ExPanel_onGiftBarHide) ExPanel_onGiftBarHide();
            dom_video.style = "bottom:0;z-index:25";`, 'douyuExSetGiftLayout(true, dom_toolbar, dom_video);');
between('            dom_toolbar.style.visibility = "hidden";\n            dom_video.style', '            if (dom_refresh3) {', `            if ((!dom_toolbar && !douyuExUsesNextGiftLayout()) || !dom_video || !dom_refresh) return;
            douyuExSetGiftLayout(true, dom_toolbar, dom_video);
            if (!douyuExUsesNextGiftLayout() && dom_player_toolbar) {
                const full = JSON.parse(localStorage.getItem("ExSave_FullScreen"))?.isFullScreen;
                dom_player_toolbar.style.setProperty("z-index", full ? "20" : "30");
            }
`);

// Local tools own the viewing preferences; legacy controls use the same save hooks.
edit('    initPkg_Safe("HighestVideoQuality", initHighestVideoQuality);', '    // Highest quality is handled early by seamless-quality and room-aware viewing tools.');
edit('localStorage.setItem("ExSave_Refresh", JSON.stringify(data));', 'douyuExPersistRefreshSettings(data);');
edit('localStorage.setItem("ExSave_HighestVideoQuality", JSON.stringify(data));', 'douyuExPersistHighestQuality(data.isHighestVideoQuality);');
edit('    function selectHighestQuality() {', '    function selectHighestQuality() {\n        if (douyuExViewingTools && !douyuExViewingTools.store.getSettings().highestQuality) { clearInterval(timer); return; }');
edit('    VideoRecall_keydownHandler = e => {', '    VideoRecall_keydownHandler = e => {\n        if (document.querySelector("#ex-viewing-dialog[open]")) return;');
for (const file of ['viewing-settings.js','viewing-recovery.js','viewing-performance.js','viewing-tools.js']) {
  code += '\n' + fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
}
if (/fkbuff|CS饰品议价交流工具/i.test(code)) throw Error('Unexpected promotional content in userscript');
if (/hm\.baidu\.com|initPkg_Statistics/i.test(code)) throw Error('Unexpected analytics tracking code in userscript');
fs.writeFileSync(output, code);

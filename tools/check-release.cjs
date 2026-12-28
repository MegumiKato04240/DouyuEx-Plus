const assert = require("node:assert/strict");
const fs = require("node:fs");

const scriptPath = process.argv[2];
if (!scriptPath) throw Error("Pass the built userscript path");

const script = fs.readFileSync(scriptPath, "utf8");
const sourceVersion = fs.readFileSync("src/packages/Update/Update.js", "utf8")
  .match(/var curVersion = "([^"]+)"/)?.[1];
const metadata = key => script.match(new RegExp(`^// @${key}\\s+(.+)$`, "m"))?.[1].trim();

assert.ok(sourceVersion, "source version exists");
assert.equal(metadata("version"), sourceVersion, "userscript version matches source");
assert.equal(script.match(/var curVersion = "([^"]+)"/)?.[1], sourceVersion);
assert.equal(metadata("name"), "DouyuEx-Plus - 斗鱼观赛增强版");
assert.equal(metadata("namespace"), "https://github.com/MegumiKato04240/DouyuEx-Plus");
assert.match(metadata("author") || "", /MegumiKato04240.*qianjiachun/);
assert.equal(metadata("homepageURL"), "https://github.com/MegumiKato04240/DouyuEx-Plus");
assert.equal(metadata("supportURL"), "https://github.com/MegumiKato04240/DouyuEx-Plus/issues");
assert.equal(metadata("license"), "MIT");
const icon = "data:image/webp;base64," + fs.readFileSync("assets/icon.webp", "base64");
assert.ok(metadata("icon") === icon && script.includes('const ExIcon_url = "' + icon + '";'), "manager and toolbar share the bundled icon");
assert.doesNotMatch(script, /__DOUYUEX_ICON_WEBP__|PokeballIcon_svg/);
assert.equal(metadata("downloadURL"), metadata("updateURL"));
assert.match(metadata("updateURL"), /^(none|https:\/\/github\.com\/[\w.-]+\/DouyuEx-Plus\/releases\/latest\/download\/douyuex\.user\.js)$/);
assert.equal(metadata("run-at"), "document-start", "runs at document-start for early hooks");
assert.doesNotMatch(script, /^\/\/ @require\s+.*xlsx/im, "Excel library must not execute on startup");
assert.match(script, /^\/\/ @resource\s+douyuExXlsx\s+https:\/\/registry\.npmmirror\.com\/xlsx\/[\d.]+\/files\/dist\/xlsx\.full\.min\.js#sha256=[a-f\d]{64}$/m, "pinned Excel resource");
assert.match(script, /^\/\/ @grant\s+GM_getResourceText$/m);
assert.doesNotMatch(script, /fkbuff|CS饰品议价交流工具/i);
assert.doesNotMatch(script, /hm\.baidu\.com|initPkg_Statistics/i);
assert.doesNotMatch(script, /function initPkg_WeeklyPanel\(/, "weekly star popup disabled");
assert.doesNotMatch(script, /^\/\/ @antifeature\b/m);
assert.doesNotMatch(script, /^\/\/ @connect\s+(122\.51\.5\.63|bojianger\.com|greasyfork\.org|shadiao\.pro|toubang\.tv)\b/m);
assert.doesNotMatch(script, /^url\s*=/m, "no undeclared top-level url assignment from UglifyJS merge_vars");
assert.match(script, /^var gifworkerStr\s*=/m, "gifworkerStr preserves its own var declaration");
assert.doesNotMatch(script, /https:\/\/html\.douyuex\.com\/install\/web\.html/);
assert.doesNotMatch(script, /https:\/\/src\.douyuex\.com\/src\/douyuex_version\.txt/);
assert.doesNotMatch(script, /src\.douyuex\.com\/src\/joysound\.user\.js|hasInstalledJoysound/);
const ownerMatch = metadata("updateURL").match(/^https:\/\/github\.com\/([\w.-]+)\/DouyuEx-Plus\//);
if (ownerMatch) {
  assert.match(script, /^\/\/ @connect\s+api\.github\.com$/m, "GitHub API @connect exists");
  assert.match(script, /^\/\/ @connect\s+raw\.githubusercontent\.com$/m, "GitHub raw fallback @connect exists");
  assert.ok(script.includes(`https://api.github.com/repos/${ownerMatch[1]}/DouyuEx-Plus/releases/latest`), "Release API URL exists");
  assert.ok(script.includes(`https://raw.githubusercontent.com/${ownerMatch[1]}/DouyuEx-Plus/adapted/dist/douyuex_version.txt`), "Fallback version URL exists");
}
assert.ok(script.includes("douyuExSeamlessQuality"), "seamless quality module included");
assert.ok(script.includes("douyuExArenaPerf"), "arena perf module included");
assert.ok(script.includes("douyuExCsAudio"), "cs audio module included");
assert.ok(script.includes("douyuExVideoSR"), "video SR module included");
assert.doesNotMatch(script, /画面滤镜/, "video filter menu entry removed");
assert.doesNotMatch(script, /initPkg_VideoTools_Filter\(/, "video filter module removed");
assert.ok(script.includes("ex-star-prompt"), "star prompt dialog included");
assert.ok(script.includes("ex-star-prompt__sticker"), "star prompt sticker included");
assert.ok(script.includes("exStarOpen"), "support project buttons included");
assert.ok(script.includes("GracefulP2PBlocker"), "graceful P2P blocker included");
assert.ok(script.includes("ex-viewing-dialog"));
assert.doesNotMatch(script, /initPkg_(?:LiveTool|Lottery)|livetool-icon|ex-lottery|exlottery|lottery__wrap|lottery[/]getHallList|全站抽奖信息/i, "retired toolbar modules stay out of the build");
for (const marker of ["Monitor_setVisible", "ex-viewing-showMonitor", "Sign_runBadgeTasks", "initPkg_PopupPlayer", "initPkg_BarrageLoop", "class Ex_WebSocket_UnLogin"]) {
  assert.ok(script.includes(marker), marker + " retained");
}
assert.match(script, /function Arena_enter\(/);

console.log(`Release checks passed for DouyuEx ${sourceVersion}`);

// 用途：验证 StarPrompt 的「首次使用 + 每 7 天」提示判定与状态读写逻辑。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("../src/packages/StarPrompt/StarPrompt.js"), "utf8");
const DAY = 24 * 60 * 60 * 1000;
const NOW = 1700000000000;

function load(extra = {}) {
  const context = vm.createContext({ console: { warn() {} }, setTimeout: () => 0, ...extra });
  vm.runInContext(source, context);
  return context;
}
// vm 上下文里的对象原型与宿主不同，deepStrictEqual 会因原型不一致失败，这里按字段断言
function assertState(value, expectedLastShownAt) {
  assert.equal(typeof value, "object");
  assert.notEqual(value, null);
  assert.deepEqual(Object.keys(value), ["lastShownAt"]);
  assert.equal(value.lastShownAt, expectedLastShownAt);
}

test("提示周期为 7 天，且只指向 DouyuEx-Plus 自身仓库", () => {
  const ctx = load();
  assert.equal(vm.runInContext("STAR_PROMPT_INTERVAL_MS", ctx), 7 * DAY);
  assert.equal(vm.runInContext("STAR_PROMPT_REPO_URL", ctx), "https://github.com/MegumiKato04240/DouyuEx-Plus");
});

test("首次使用弹出、7 天内不重复、满 7 天再次弹出", () => {
  const ctx = load();
  const should = (state, now) => vm.runInContext(`starPrompt_shouldShow(${state}, ${now})`, ctx);
  assert.equal(should("null", NOW), true, "无记录视为首次使用");
  assert.equal(should("{}", NOW), true);
  assert.equal(should(`{lastShownAt: ${NOW - 1}}`, NOW), false);
  assert.equal(should(`{lastShownAt: ${NOW - 6 * DAY - 1}}`, NOW), false, "差 1 毫秒不满 7 天不弹");
  assert.equal(should(`{lastShownAt: ${NOW - 7 * DAY}}`, NOW), true, "满 7 天弹出");
  assert.equal(should(`{lastShownAt: ${NOW - 8 * DAY}}`, NOW), true);
});

test("脏数据按首次使用处理，时钟回拨不刷屏", () => {
  const ctx = load();
  const should = (state, now) => vm.runInContext(`starPrompt_shouldShow(${state}, ${now})`, ctx);
  assert.equal(should(`{lastShownAt: "bad"}`, NOW), true);
  assert.equal(should(`{lastShownAt: -5}`, NOW), true);
  assert.equal(should(`{lastShownAt: NaN}`, NOW), true);
  assert.equal(should(`{lastShownAt: ${NOW + DAY}}`, NOW), false, "记录时间大于当前时间时按刚提示过处理");
});

test("nextState 只记录展示时间戳", () => {
  const ctx = load();
  assertState(vm.runInContext(`starPrompt_nextState(${NOW})`, ctx), NOW);
});

test("优先使用 GM 存储读写状态", () => {
  const gm = new Map();
  const ctx = load({
    GM_getValue: (k, d) => (gm.has(k) ? gm.get(k) : d),
    GM_setValue: (k, v) => gm.set(k, v),
    localStorage: { getItem: () => null, setItem: () => { throw new Error("should not write localStorage when GM works"); } },
  });
  assert.equal(vm.runInContext("starPrompt_readState()", ctx), null);
  assert.equal(vm.runInContext(`starPrompt_writeState(starPrompt_nextState(${NOW}))`, ctx), true);
  assertState(gm.get("Ex_StarPromptState"), NOW);
  assertState(vm.runInContext("starPrompt_readState()", ctx), NOW);
  assert.equal(vm.runInContext(`starPrompt_shouldShow(starPrompt_readState(), ${NOW})`, ctx), false);
  assert.equal(vm.runInContext(`starPrompt_shouldShow(starPrompt_readState(), ${NOW + 7 * DAY})`, ctx), true);
});

test("无 GM 时回退 localStorage，损坏的 JSON 不抛错", () => {
  const ls = new Map();
  const ctx = load({
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, v) },
  });
  vm.runInContext(`starPrompt_writeState(starPrompt_nextState(${NOW}))`, ctx);
  assert.deepEqual(JSON.parse(ls.get("Ex_StarPromptState")), { lastShownAt: NOW });
  assertState(vm.runInContext("starPrompt_readState()", ctx), NOW);
  ls.set("Ex_StarPromptState", "{oops");
  assert.equal(vm.runInContext("starPrompt_readState()", ctx), null);
});

test("手动打开与「支持项目」按钮挂载函数保留在产物中", () => {
  const ctx = load();
  assert.equal(vm.runInContext("typeof starPrompt_open", ctx), "function");
  assert.equal(vm.runInContext("typeof starPrompt_mountButtons", ctx), "function");
  assert.equal(vm.runInContext("typeof starPrompt_mount", ctx), "function");
  assert.equal(vm.runInContext("typeof STAR_PROMPT_ICON", ctx), "string");
  assert.ok(vm.runInContext("STAR_PROMPT_ICON.startsWith('data:image/webp;base64,')", ctx));
});

test("勾选「不再提醒」后自动提示永久关闭，取消勾选后恢复", () => {
  const ctx = load();
  const should = (state, now) => vm.runInContext(`starPrompt_shouldShow(${state}, ${now})`, ctx);
  assert.equal(should(`{muted: true}`, NOW), false, "不再提醒时即使没有记录也不弹");
  assert.equal(should(`{muted: true, lastShownAt: ${NOW - 30 * DAY}}`, NOW), false, "不再提醒时超过 7 天也不弹");
  assert.equal(should(`{muted: false, lastShownAt: ${NOW - 30 * DAY}}`, NOW), true, "取消勾选后按时间恢复");

  const kept = vm.runInContext(`starPrompt_applyMuted({lastShownAt: ${NOW}}, true)`, ctx);
  assert.equal(kept.lastShownAt, NOW);
  assert.equal(kept.muted, true);
  const fresh = vm.runInContext("starPrompt_applyMuted(null, false)", ctx);
  assert.equal(fresh.muted, false);
  assert.deepEqual(Object.keys(fresh), ["muted"]);
});

function promptPage(hidden = false) {
  let timeout, visible;
  const mounts = [];
  const document = {
    hidden,
    querySelector: () => null,
    addEventListener(type, fn, options) {
      assert.equal(type, "visibilitychange");
      assert.equal(options.once, true);
      visible = fn;
    },
  };
  const ctx = load({ document, setTimeout(fn) { timeout = fn; } });
  ctx.starPrompt_mount = record => { mounts.push(record); return true; };
  ctx.initPkg_StarPrompt();
  return { ctx, document, mounts, tick: () => timeout(), foreground() { document.hidden = false; visible(); } };
}

test("后台不展示或消耗提示，回到前台时重新检查其他标签页的记录", () => {
  const first = promptPage(true);
  first.tick();
  assert.deepEqual(first.mounts, []);
  first.foreground();
  assert.deepEqual(first.mounts, [true]);
  const other = promptPage(true);
  other.tick();
  other.ctx.GM_getValue = () => ({ lastShownAt: Date.now() });
  other.foreground();
  assert.deepEqual(other.mounts, []);
});

test("初始化延时内手动打开后不再自动重复弹出，手动入口仍然可用", () => {
  const page = promptPage();
  assert.equal(page.ctx.starPrompt_open(), true);
  page.tick();
  assert.deepEqual(page.mounts, [false]);
  assert.equal(page.ctx.starPrompt_open(), true);
  assert.deepEqual(page.mounts, [false, false]);
});

test("自动提示不盖住已经打开的对话框，也不写入展示时间", () => {
  const page = promptPage();
  page.document.querySelector = sel => sel === "dialog[open]" ? {} : null;
  page.tick();
  assert.deepEqual(page.mounts, []);
});

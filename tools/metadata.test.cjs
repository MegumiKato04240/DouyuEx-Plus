// 直接加载用户脚本源码，使用本地 FLV 字节、可控取址回调和真正的 ReadableStream。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../src/packages/VideoTools/MetaData/MetaData.js"), "utf8");
const url = "https://stream.invalid/live/test.flv";
const flush = () => new Promise(resolve => setImmediate(resolve));

// 只模拟菜单所需的 DOM，不允许借助 HTML 字符串或媒体元素渲染。
class Element {
  constructor(tag) {
    this.tag = tag;
    this.childNodes = [];
    this.listeners = {};
  }
  get isConnected() { return this.tag === "root" || !!this.parentNode?.isConnected; }
  get textContent() { return this.childNodes.map(n => n.textContent ?? n).join(""); }
  set textContent(text) { this.childNodes = [text]; }
  set innerHTML(_) { throw Error("unexpected HTML"); }
  setAttribute(key, value) { this[key] = value; }
  addEventListener(name, fn) { (this.listeners[name] ??= []).push(fn); }
  fire(name, data = {}) {
    for (const fn of this.listeners[name] || []) {
      fn({ isTrusted: true, preventDefault() {}, stopPropagation() {}, ...data });
    }
  }
  remove() {
    if (this.parentNode) this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
    this.parentNode = null;
  }
  insertBefore(node, next) {
    node.remove();
    node.parentNode = this;
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node);
  }
  appendChild(node) { this.insertBefore(node, null); }
  append(...nodes) { this.childNodes.push(...nodes); }
  querySelector(selector) { return this.childNodes.find(node => "#" + node.id === selector); }
}

function setup(withMenu = true) {
  const root = new Element("root"), document = new Element("document"), window = new Element("window");
  const created = [], frames = [], requests = [], fetches = [], timers = new Set();
  const observed = new Set();
  let notify;
  document.createElement = tag => { created.push(tag); return new Element(tag); };
  document.querySelector = selector => selector === ".menu-da2a9e" ? root.childNodes[0] : null;
  const ctx = vm.createContext({
    document, window, rid: "6657", URL, TextDecoder, AbortController,
    MutationObserver: class {
      constructor(fn) { notify = fn; }
      observe(node, options) { assert.ok(options.childList && !options.subtree); observed.add(node); }
      disconnect() { observed.clear(); }
    },
    requestAnimationFrame(fn) { frames.push(fn); },
    setTimeout(fn, ms) { assert.ok(ms > 0 && ms <= 15000); timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
    getRealLive_Douyu(room, video, https, quality, done) { requests.push({ room, video, https, quality, done }); },
    fetch(address, options) { fetches.push({ address, signal: options.signal }); return ctx.response; }
  });
  vm.runInContext(source, ctx);
  function replaceMenu(menu = new Element("ul")) {
    root.childNodes[0]?.remove();
    if (menu) root.appendChild(menu);
    if (observed.has(root)) notify();
    return menu;
  }
  if (withMenu) replaceMenu();
  ctx.initPkg_VideoTools_MetaData();
  return {
    ctx, created, requests, fetches, timers, replaceMenu, document, window,
    get menu() { return root.childNodes[0]; },
    get entry() { return this.menu?.querySelector("#ex-metadata"); },
    frame() { frames.splice(0).forEach(fn => fn()); },
    expire() { assert.equal(timers.size, 1); [...timers][0](); },
    async probe(response, address = url) {
      ctx.response = response;
      this.entry.fire("click");
      requests.at(-1).done(address);
      await flush();
    }
  };
}

const bytes = (...parts) => Buffer.concat(parts.map(p => Buffer.from(p)));
const size = (n, length) => { const b = Buffer.alloc(length); b.writeUIntBE(n, 0, length); return b; };
const key = s => bytes(size(Buffer.byteLength(s), 2), s);
const string = s => bytes([2], key(s));
const object = fields => bytes([3], ...Object.entries(fields).map(([k, v]) => bytes(key(k), v)), [0, 0, 9]);
const tag = (type, data) => bytes([type], size(data.length, 3), Buffer.alloc(7), data, size(data.length + 11, 4));
const header = bytes("FLV", [1, 5, 0, 0, 0, 9, 0, 0, 0, 0]);
const flv = text => bytes(header, tag(18, bytes(string("onMetaData"), object({ dy_cpu_model: string(text) }))));
function live(...chunks) {
  const response = { ok: true, cancelled: 0 };
  response.body = new ReadableStream({
    start(controller) { for (const chunk of chunks) controller.enqueue(chunk); },
    cancel() { response.cancelled++; }
  });
  return response;
}
function assertStopped(h, response) {
  assert.equal(h.timers.size, 0);
  assert.equal(h.fetches.at(-1).signal.aborted, true);
  assert.equal(response.body.locked, false);
  assert.equal(response.cancelled, 1);
}

test("初始化、重入、右键、悬停和焦点只提供入口，菜单延迟创建或替换后仅挂一份", () => {
  const h = setup(false);
  h.ctx.initPkg_VideoTools_MetaData();
  assert.equal(h.document.listeners.contextmenu.length, 1);
  h.document.fire("contextmenu");
  h.replaceMenu();
  h.frame();
  assert.match(h.entry.textContent, /主播配置信息.*点击查询/);
  for (const name of ["mouseenter", "mouseover", "focus"]) h.entry.fire(name);
  h.entry.fire("keydown", { key: "ArrowRight" });
  h.entry.fire("click", { isTrusted: false });
  const clone = new Element("ul");
  clone.appendChild(Object.assign(new Element("li"), { id: "ex-metadata" }));
  h.replaceMenu(clone);
  h.ctx.initPkg_VideoTools_MetaData();
  assert.equal(h.menu.childNodes.length, 1);
  assert.equal(h.entry.listeners.click.length, 1);
  assert.deepEqual(h.created, ["li"]);
  assert.equal(h.timers.size + h.requests.length + h.fetches.length, 0);
  assert.doesNotMatch(source, /\bflvjs\b|\bsetInterval\b|\.innerHTML\b|exVideoDivFake/);
});

test("只取一次低码流；跨分块跳过无关标签，安全展示五个顶层字段，立刻停流并缓存", async () => {
  const h = setup();
  const html = '\"><img src=x onerror="alert(1)">';
  const info = object({
    width: bytes([0], Buffer.alloc(8)), stereo: [1, 1],
    data: bytes([10], size(1, 4), object({ dy_cpu_model: string("嵌套值") })),
    dy_cpu_model: string(html), dy_device_model: string("  手机  "), dy_os_version: string("OS"),
    dy_gpu_model: bytes([12], size(3, 4), "GPU"), z_canvas_code: bytes([0], Buffer.alloc(8)),
    extra: string("不展示")
  });
  const script = bytes(string("@setDataFrame"), string("onMetaData"), [8], size(9, 4), info.subarray(1));
  const data = bytes(header, tag(9, [0, 0]), tag(18, string("onCuePoint")), tag(18, script));
  const response = live(...Array.from(data, n => Uint8Array.of(n)));
  h.ctx.response = response;
  h.entry.fire("keydown", { key: "Enter" });
  h.entry.fire("click");
  h.replaceMenu();
  h.entry.fire("click");
  assert.match(h.entry.textContent, /查询中/);
  assert.equal(h.requests.length, 1);
  const { done, ...params } = h.requests[0];
  assert.deepEqual(params, { room: "6657", video: true, https: true, quality: "1" });
  done(url.replace("https:", "http:"));
  done("None");
  await flush();
  assert.equal(h.fetches.length, 1);
  assert.equal(h.fetches[0].address, url);
  assertStopped(h, response);
  assert.deepEqual(h.entry.childNodes[1].childNodes.map(row => row.title), [html, "GPU", "手机", "OS", "0"]);
  assert.ok(h.entry.textContent.includes(html));
  assert.ok(h.created.every(tag => ["li", "ul", "br"].includes(tag)));
  h.replaceMenu();
  h.entry.fire("click");
  assert.ok(h.entry.textContent.includes(html));
  assert.equal(h.requests.length, 1);
});

test("同步回调后抛错或重复回调不影响首个结果；完成时菜单不存在也能保留缓存", async () => {
  const h = setup();
  h.ctx.getRealLive_Douyu = (...args) => { args[4](url); args[4](url); throw Error("late"); };
  const response = h.ctx.response = live(flv("同步"));
  h.entry.fire("keydown", { key: " " });
  h.replaceMenu(null);
  await flush();
  assertStopped(h, response);
  h.replaceMenu();
  assert.match(h.entry.textContent, /同步/);
  assert.equal(h.fetches.length, 1);
});

test("无地址、异常、离线和非 HTTP 地址不发起读流；超时重试后旧回调不能抢占或清除新请求", async () => {
  const h = setup();
  for (const address of ["", null, "None", "javascript:void(0)", "https://user@stream.invalid/live"]) {
    await h.probe(null, address);
    assert.match(h.entry.textContent, /点击重试/);
    assert.equal(h.timers.size, 0);
  }
  const resolve = h.ctx.getRealLive_Douyu;
  h.ctx.getRealLive_Douyu = () => { throw Error("offline"); };
  h.entry.fire("click");
  await flush();
  assert.equal(h.timers.size, 0);
  h.ctx.getRealLive_Douyu = resolve;
  h.entry.fire("click");
  const old = h.requests.at(-1);
  h.expire();
  assert.match(h.entry.textContent, /点击重试/);
  h.entry.fire("click");
  old.done(url);
  await flush();
  assert.match(h.entry.textContent, /查询中/);
  assert.equal(h.fetches.length, 0);
  h.ctx.response = live(flv("重试成功"));
  h.requests.at(-1).done(url);
  await flush();
  assert.match(h.entry.textContent, /重试成功/);
  assertStopped(h, h.ctx.response);
});

test("有效的 onMetaData 未提供主播配置时说明原因，缓存空结果，不重复取流", async () => {
  const info = object({ width: bytes([0], Buffer.alloc(8)), stereo: [1, 1] });
  for (const response of [live(bytes(header, tag(18, bytes(string("onMetaData"), info)))), live(flv("   "))]) {
    const h = setup();
    await h.probe(response);
    assertStopped(h, response);
    assert.match(h.entry.textContent, /当前直播流未提供配置/);
    assert.equal(h.entry["aria-busy"], "false");
    h.replaceMenu();
    h.entry.fire("click");
    assert.equal(h.requests.length, 1);
    assert.equal(h.entry.childNodes.length, 1);
    h.ctx.rid = "2";
    h.replaceMenu();
    await h.probe(live(flv("换房后有数据")));
    assert.match(h.entry.textContent, /换房后有数据/);
  }
});

test("HTTP 错误、非法/截断/超限数据可重试，不等待直播流结束", async () => {
  const h = setup();
  for (const response of [
    Object.assign(live(), { ok: false }), live(Buffer.alloc(9)),
    live(bytes(header, tag(18, bytes(string("onMetaData"), [5])))),
    live(bytes(header, tag(18, bytes(string("onMetaData"), [3, 0, 18, 1])))),
    live(bytes(header, [18, 4, 0, 0], Buffer.alloc(7)))
  ]) {
    await h.probe(response);
    assert.match(h.entry.textContent, /点击重试/);
    assertStopped(h, response);
  }
  await h.probe(new Response(header));
  assert.match(h.entry.textContent, /点击重试/);
  await h.probe(Promise.reject(Error("offline")));
  assert.equal(h.timers.size, 0);
  await h.probe(live(flv("恢复")));
  assert.match(h.entry.textContent, /恢复/);
});

test("取流响应迟到时不覆盖新结果；读取卡住或离开页面时取消 reader、解锁并允许再次查询", async () => {
  const h = setup();
  let resolve;
  await h.probe(new Promise(done => { resolve = done; }));
  h.expire();
  assert.equal(h.fetches[0].signal.aborted, true);
  const stalled = live(header);
  await h.probe(stalled);
  assert.equal(stalled.body.locked, true);
  h.entry.fire("click");
  assert.equal(h.requests.length, 2);
  h.expire();
  assertStopped(h, stalled);
  const hidden = live(header);
  await h.probe(hidden);
  h.window.fire("pagehide");
  assertStopped(h, hidden);
  await h.probe(live(flv("新结果")));
  const late = live(flv("旧结果"));
  resolve(late);
  await flush();
  assert.equal(late.cancelled, 1);
  assert.match(h.entry.textContent, /新结果/);
});

test("房间变化既清缓存也中止在途请求，旧房间数据不会复用", async () => {
  const h = setup();
  await h.probe(live(flv("房间一")));
  h.ctx.rid = "2";
  h.replaceMenu();
  assert.match(h.entry.textContent, /点击查询/);
  const stalled = live(header);
  await h.probe(stalled);
  h.ctx.rid = "3";
  h.ctx.initPkg_VideoTools_MetaData();
  assertStopped(h, stalled);
  await h.probe(live(flv("房间三")));
  assert.equal(h.requests.at(-1).room, "3");
  assert.match(h.entry.textContent, /房间三/);
});

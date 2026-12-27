// 用途：验证 CS 音效预设、压限、持久化及直播/回放面板与播放器生命周期。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const csAudio = require("./cs-audio.js");

test("cs-audio 预设定义完整且所有滤波器参数处于 Web Audio 安全区间", () => {
  assert.deepEqual(csAudio.PRESET_ORDER, [
    "machine-caster",
    "machine-night",
    "cs-tactical",
    "cs-arena",
    "off",
  ]);
  for (const id of csAudio.PRESET_ORDER) {
    const p = csAudio.PRESETS[id];
    assert.ok(p, `missing preset ${id}`);
    assert.equal(p.filters.length, 4, `${id} should define 4 fixed filter slots`);
    assert.ok(p.hpf.frequency >= 20 && p.hpf.frequency <= 200);
    assert.ok(p.compressor.threshold <= 0 && p.compressor.threshold >= -60);
    assert.ok(p.compressor.ratio >= 1 && p.compressor.ratio <= 20);
    assert.ok(p.limiter.threshold <= 0 && p.limiter.ratio >= 1 && p.limiter.ratio <= 20);
    assert.ok(p.ceiling > 0.7 && p.ceiling <= 1);
  }
  // 校验玩机器 6657 实测核心特征校准点：高通切 80Hz 轰鸣、550Hz 去桶味、2.8kHz 补清晰度
  const caster = csAudio.PRESETS["machine-caster"];
  assert.ok(caster.hpf.frequency >= 105 && caster.hpf.frequency <= 125);
  assert.equal(caster.filters[0].frequency, 550);
  assert.ok(caster.filters[0].gain < -2.5);
  assert.equal(caster.filters[1].frequency, 2800);
  assert.ok(caster.filters[1].gain > 2.5);
});

test("buildSoftLimiterCurve 在正常电平线性直通、极端峰值严格限制在天花板以内", () => {
  const curve = csAudio.buildSoftLimiterCurve(0.89, 0.7, 2048);
  assert.equal(curve.length, 2049);
  const mid = (curve.length - 1) / 2;
  // 零点无直流偏移
  assert.ok(Math.abs(curve[mid]) < 1e-6);
  // 中等电平（x = 0.5 <= 0.7）严格线性不失真
  const idxHalf = Math.round(mid + mid * 0.5);
  assert.ok(Math.abs(curve[idxHalf] - 0.5) < 0.002);
  // 极端输入（x = ±1.0）必须被严格压在 ceiling(0.89) 以内，且奇对称单调递增
  assert.ok(curve[curve.length - 1] <= 0.89 && curve[curve.length - 1] > 0.85);
  assert.ok(curve[0] >= -0.89 && curve[0] < -0.85);
  assert.ok(Math.abs(curve[0] + curve[curve.length - 1]) < 1e-6);
  for (let i = 1; i < curve.length; i++) {
    assert.ok(curve[i] >= curve[i - 1], "limiter curve must be monotonic");
  }
});

test("normalizeConfig / toggleConfig / selectPreset 正确钳位并记忆上次预设", () => {
  const fallback = csAudio.normalizeConfig({ preset: "unknown", gainPercent: 999, limiter: "bad" });
  assert.deepEqual(fallback, {
    preset: "off",
    lastPreset: "machine-caster",
    limiter: true,
    gainPercent: 140,
  });

  const on1 = csAudio.toggleConfig(csAudio.DEFAULT_CONFIG);
  assert.equal(on1.preset, "machine-caster");

  const night = csAudio.selectPreset(on1, "machine-night");
  assert.equal(night.preset, "machine-night");
  assert.equal(night.lastPreset, "machine-night");

  const off = csAudio.toggleConfig(night);
  assert.equal(off.preset, "off");
  assert.equal(off.lastPreset, "machine-night");

  const restored = csAudio.toggleConfig(off);
  assert.equal(restored.preset, "machine-night");
});

test("computeGraphParams 正确输出旁路、响度补偿与限幅开关参数", () => {
  const offGraph = csAudio.computeGraphParams({ preset: "off", gainPercent: 130, limiter: true });
  assert.equal(offGraph.bypass, true);
  assert.equal(offGraph.bypassGain, 1);
  assert.equal(offGraph.wetGain, 0);
  assert.equal(offGraph.makeupGain, 1);
  assert.equal(offGraph.limiterActive, false);
  assert.equal(offGraph.limiter.ratio, 1);

  const casterOn = csAudio.computeGraphParams({ preset: "machine-caster", gainPercent: 100, limiter: true });
  assert.equal(casterOn.bypass, false);
  assert.equal(casterOn.bypassGain, 0);
  assert.equal(casterOn.wetGain, 1);
  assert.ok(casterOn.makeupGain > 0.7 && casterOn.makeupGain < 0.85);
  assert.equal(casterOn.limiterActive, true);
  assert.equal(casterOn.limiter.ratio, 20);
  assert.equal(casterOn.ceiling, 0.89);

  const casterNoLimiter = csAudio.computeGraphParams({ preset: "machine-caster", gainPercent: 120, limiter: false });
  assert.equal(casterNoLimiter.limiterActive, false);
  assert.equal(casterNoLimiter.limiter.ratio, 1);
  assert.equal(casterNoLimiter.ceiling, 1);
  assert.ok(casterNoLimiter.makeupGain > casterOn.makeupGain);
});

test("readConfig / writeConfig 兼容异常 JSON 与缺失 storage", () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };

  assert.deepEqual(csAudio.readConfig(mockStorage), csAudio.DEFAULT_CONFIG);
  csAudio.writeConfig(mockStorage, { preset: "cs-tactical", limiter: false, gainPercent: 85 });
  assert.deepEqual(csAudio.readConfig(mockStorage), {
    preset: "cs-tactical",
    lastPreset: "cs-tactical",
    limiter: false,
    gainPercent: 85,
  });

  mockStorage.setItem(csAudio.STORAGE_KEY, "{broken-json");
  assert.deepEqual(csAudio.readConfig(mockStorage), csAudio.DEFAULT_CONFIG);
});

const source = fs.readFileSync(require.resolve("../src/packages/VideoTools/CsAudio/CsAudio.js"), "utf8");

// 从实际模板提取控件，保留宿主/面板的包含关系和同一事件的所有监听器。
function element(id) {
  const listeners = {}, classes = new Set();
  return {
    id, children: [],
    classList: {
      contains: name => classes.has(name),
      toggle(name, on = !classes.has(name)) { if (on) classes.add(name); else classes.delete(name); },
    },
    setAttribute(name, value) { this[name] = value; },
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    fire(type, target = this) {
      assert.equal(listeners[type]?.length, 1, `${this.id} 的 ${type} 只能绑定一次`);
      let stopped = false;
      listeners[type][0]({ target, stopPropagation() { stopped = true; } });
      assert.ok(stopped, `${this.id} 的 ${type} 不应冒泡到菜单`);
    },
    appendChild(child) { this.children.push(child); return child; },
    set innerHTML(html) {
      this.children = [];
      let parent = this;
      for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
        const child = parent.appendChild(element(id));
        if (id === "ex-csaudio-panel") parent = child;
      }
      parent.presets = Array.from(html.matchAll(/data-preset="([^"]+)"/g), ([, preset]) => ({
        ...element(preset), dataset: { preset }, closest() { return this; },
      }));
    },
    querySelector(selector) {
      for (const child of this.children) {
        if (`#${child.id}` === selector) return child;
        const nested = child.querySelector(selector);
        if (nested) return nested;
      }
      return null;
    },
    querySelectorAll(selector) { assert.equal(selector, ".csaudio__preset"); return this.presets; },
  };
}

function audioPage(saved) {
  const body = element("body"), get = id => body.querySelector(`#${id}`);
  const timers = new Set(), observers = new Set(), writes = [], sources = [], gains = [];
  const page = { body, get, timers, observers, writes, sources, gains, scans: 0, video: null };
  const document = {
    body, getElementById: get, createElement: element, addEventListener() {},
    querySelector(selector) { page.scans++; return selector === "demand-video" ? page.player : page.video; },
    querySelectorAll() { page.scans++; return []; },
  };
  function node() {
    const result = { connect() {}, disconnect() {} };
    for (const key of ["gain", "frequency", "Q", "threshold", "knee", "ratio", "attack", "release"]) {
      result[key] = { setTargetAtTime(value) { this.value = value; } };
    }
    return result;
  }
  const audio = page.audio = {
    state: "running", createBiquadFilter: node, createDynamicsCompressor: node, createWaveShaper: node,
    createGain() { const gain = node(); gains.push(gain); return gain; },
    createMediaElementSource(video) { sources.push(video); return node(); },
  };
  const ctx = page.ctx = vm.createContext({
    douyuExCsAudio: csAudio, document, window: { AudioContext: function () { return audio; } },
    VideoToolbarMenu_getAudioHost: () => get("ex-vtoolbar-audio-host"),
    localStorage: { getItem: () => JSON.stringify(saved), setItem(key, data) { writes.push(JSON.parse(data)); } },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe() { observers.add(this.fn); }
      disconnect() { observers.delete(this.fn); }
    },
    setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout(fn) { timers.delete(fn); },
    setInterval() { assert.fail("不应常驻轮询"); },
  });
  vm.runInContext(source, ctx);
  page.tick = () => {
    assert.equal(timers.size, 1);
    const [fn] = timers;
    timers.delete(fn);
    fn();
  };
  page.choose = id => {
    const panel = get("ex-csaudio-panel");
    panel.fire("click", panel.presets.find(btn => btn.dataset.preset === id));
  };
  return page;
}

test("直播快捷开关不创建面板；首次展开同步恢复状态，重复展开及宿主重建不重复绑定", () => {
  const p = audioPage({ preset: "off", lastPreset: "machine-night", gainPercent: 85, limiter: false });
  const { ctx, body, get, writes } = p;
  const toggle = body.appendChild(element("vtoolbar-csaudio-switch"));
  const badge = body.appendChild(element("vtoolbar-csaudio-badge"));
  const host = body.appendChild(element("ex-vtoolbar-audio-host"));
  ctx.initPkg_VideoTools_CsAudio();
  ctx.initPkg_VideoTools_CsAudio();
  assert.equal(get("ex-csaudio-panel"), null);
  assert.equal(p.scans, 0);
  p.video = { isConnected: true };
  toggle.fire("click");
  assert.equal(get("ex-csaudio-panel"), null);
  assert.equal(toggle["aria-checked"], "true");
  assert.equal(badge.textContent, csAudio.PRESETS["machine-night"].shortName);
  assert.deepEqual(p.sources, [p.video]);
  assert.equal(ctx.CsAudio_ensurePanel(), true);
  const panel = get("ex-csaudio-panel");
  assert.equal(ctx.CsAudio_ensurePanel(), true);
  assert.equal(get("ex-csaudio-panel"), panel);
  assert.equal(panel.presets.find(btn => btn.classList.contains("is-selected")).id, "machine-night");
  assert.equal(get("ex-csaudio-limiter").checked, false);
  assert.equal(get("ex-csaudio-gain").value, "85");
  p.choose("cs-tactical");
  const gain = get("ex-csaudio-gain");
  gain.value = "115";
  gain.fire("input");
  body.children = body.children.filter(child => child !== host);
  assert.equal(ctx.CsAudio_ensurePanel(), false, "缺少宿主时不应展开空菜单");
  body.appendChild(element("ex-vtoolbar-audio-host"));
  assert.equal(ctx.CsAudio_ensurePanel(), true);
  assert.notEqual(get("ex-csaudio-panel"), panel);
  assert.equal(get("ex-csaudio-gain-val").textContent, "115%");
  const limiter = get("ex-csaudio-limiter");
  limiter.checked = true;
  limiter.fire("change");
  assert.deepEqual(writes.at(-1), { preset: "cs-tactical", lastPreset: "cs-tactical", gainPercent: 115, limiter: true });
  toggle.fire("click");
  assert.equal(toggle["aria-checked"], "false");
  get("ex-csaudio-reset").fire("click");
  assert.deepEqual(writes.at(-1), csAudio.DEFAULT_CONFIG);
});

test("回放 off 只挂入口，展开和重建不扫描视频；早于 ShadowRoot 启用后自动绑定，关闭取消排队检查", () => {
  const p = audioPage();
  const { ctx, get, timers, observers } = p;
  ctx.initPkg_CsAudio_VideoPage();
  const btn = get("ex-csaudio-vod-btn"), host = get("ex-csaudio-vod-popover");
  assert.equal(get("ex-csaudio-panel"), null);
  btn.fire("click");
  const panel = get("ex-csaudio-panel");
  assert.ok(panel && host.classList.contains("is-open"));
  btn.fire("click");
  host.innerHTML = "";
  btn.fire("click");
  assert.notEqual(get("ex-csaudio-panel"), panel);
  assert.equal(ctx.douyuExCsAudioRuntime.getState().ctxState, "uninitialized");
  assert.equal(p.scans + timers.size + observers.size, 0);
  p.choose("cs-arena");
  p.tick();
  const video = { isConnected: true };
  p.player = { shadowRoot: { querySelector: () => video } };
  p.tick();
  assert.deepEqual(p.sources, [video]);
  assert.equal(p.gains[1].gain.value, 1);
  assert.equal(get("ex-csaudio-vod-badge").textContent, csAudio.PRESETS["cs-arena"].shortName);
  assert.equal(timers.size, 0);
  assert.equal(observers.size, 1);
  const [notify] = observers;
  notify();
  const [queued] = timers;
  const scans = p.scans;
  p.choose("off");
  assert.equal(p.gains[0].gain.value, 1);
  assert.equal(p.gains[1].gain.value, 0);
  notify();
  queued();
  assert.equal(p.scans, scans);
  assert.equal(timers.size + observers.size, 0);
});

test("回放从 GM 恢复已启用预设，无需展开即可处理视频和换源", () => {
  const p = audioPage();
  p.ctx.GM_getValue = () => ({ preset: "cs-tactical", gainPercent: 110 });
  const first = p.video = { isConnected: true };
  p.ctx.initPkg_CsAudio_VideoPage();
  assert.deepEqual(p.sources, [first]);
  p.video = { isConnected: true };
  const [notify] = p.observers;
  notify();
  p.tick();
  assert.deepEqual(p.sources, [first, p.video]);
  assert.equal(p.get("ex-csaudio-panel"), null);
  p.get("ex-csaudio-vod-btn").fire("click");
  assert.equal(p.get("ex-csaudio-gain-val").textContent, "110%");
  assert.equal(p.writes.length, 0);
});

test("直播等待视频可中途关闭，再开启只启动一轮有界重试，超时后仍响应 DOM 挂载", () => {
  const p = audioPage({ preset: "machine-night" });
  const toggle = p.body.appendChild(element("vtoolbar-csaudio-switch"));
  p.ctx.initPkg_VideoTools_CsAudio();
  const [stale] = p.timers;
  const scans = p.scans;
  toggle.fire("click");
  stale();
  assert.equal(p.scans, scans);
  assert.equal(p.timers.size + p.observers.size, 0);
  toggle.fire("click");
  for (let i = 0; i < 60; i++) p.tick();
  assert.equal(p.timers.size, 0);
  p.video = { isConnected: true };
  const [notify] = p.observers;
  notify();
  p.tick();
  assert.deepEqual(p.sources, [p.video]);
  assert.equal(p.get("ex-csaudio-panel"), null);
});

test("解锁 AudioContext 期间切回原声，旧的异步启用请求不再查找或接管视频", async () => {
  const p = audioPage({ preset: "cs-arena" });
  const toggle = p.body.appendChild(element("vtoolbar-csaudio-switch"));
  p.video = { isConnected: true };
  p.audio.state = "suspended";
  let resume;
  p.audio.resume = () => new Promise(resolve => { resume = resolve; });
  p.ctx.initPkg_VideoTools_CsAudio();
  toggle.fire("click");
  p.audio.state = "running";
  resume();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(p.scans + p.observers.size + p.sources.length, 0);
  assert.equal(p.ctx.douyuExCsAudioRuntime.getState().pendingGesture, false);
  assert.equal(p.gains[1].gain.value, 0);
});

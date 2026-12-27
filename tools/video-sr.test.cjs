// 用途：验证 tools/video-sr.js 中 AMD CAS/FSR 预设参数、contain 对齐矩形与状态持久化逻辑。
const test = require("node:test");
const assert = require("node:assert/strict");
const videoSR = require("./video-sr.js");
const fs = require("node:fs");
const vm = require("node:vm");

test("video-sr 预设模式、参数钳位与一键开关记忆逻辑", () => {
  assert.deepEqual(videoSR.MODE_ORDER, ["cs-6657", "cas", "fsr", "cs-clarity", "off"]);
  const clamped = videoSR.normalizeConfig({ mode: "invalid", sharpness: 999, splitCompare: 1, splitPos: 1.8 });
  assert.deepEqual(clamped, {
    mode: "off",
    lastMode: "cas",
    sharpness: 100,
    splitCompare: true,
    splitPos: 0.92,
  });
  assert.equal(videoSR.clampSplitPos(0.01), 0.08);
  assert.equal(videoSR.clampSplitPos("bad"), 0.5);

  const on1 = videoSR.toggleConfig(videoSR.DEFAULT_CONFIG);
  assert.equal(on1.mode, "cas");

  const fsr = videoSR.selectMode(on1, "fsr");
  assert.equal(fsr.mode, "fsr");
  assert.equal(fsr.lastMode, "fsr");

  const off = videoSR.toggleConfig(fsr);
  assert.equal(off.mode, "off");
  assert.equal(off.lastMode, "fsr");

  const restored = videoSR.toggleConfig(off);
  assert.equal(restored.mode, "fsr");
});

test("computeContainRect 精确匹配 object-fit: contain 上下/左右黑边对齐", () => {
  // 宽屏 16:9 视频装进更高容器 -> 上下留黑边
  const r1 = videoSR.computeContainRect({ containerWidth: 1000, containerHeight: 700, videoWidth: 1920, videoHeight: 1080 });
  assert.equal(r1.width, 1000);
  assert.equal(r1.height, 562.5);
  assert.equal(r1.left, 0);
  assert.equal(r1.top, 68.75);

  // 16:9 视频装进超宽容器 -> 左右留黑边
  const r2 = videoSR.computeContainRect({ containerWidth: 2560, containerHeight: 1080, videoWidth: 1920, videoHeight: 1080 });
  assert.equal(r2.width, 1920);
  assert.equal(r2.height, 1080);
  assert.equal(r2.left, 320);
  assert.equal(r2.top, 0);
});

test("computeShaderUniforms 与 readConfig/writeConfig 正常工作", () => {
  const uOff = videoSR.computeShaderUniforms({ mode: "off", sharpness: 80, splitCompare: true });
  assert.equal(uOff.active, false);
  assert.equal(uOff.shaderMode, 0);

  const uCs = videoSR.computeShaderUniforms({ mode: "cs-clarity", sharpness: 75, splitCompare: true, splitPos: 0.36 });
  assert.equal(uCs.active, true);
  assert.equal(uCs.shaderMode, 1);
  assert.equal(uCs.sharpness, 0.75);
  assert.ok(uCs.shadowLift > 0 && uCs.vibrance > 0);
  assert.equal(uCs.splitPos, 0.36);

  const u6657 = videoSR.computeShaderUniforms({ mode: "cs-6657", sharpness: 70, splitCompare: false });
  assert.equal(u6657.active, true);
  assert.equal(u6657.shaderMode, 3);
  assert.ok(u6657.denoise > 0 && u6657.localContrast > 0);
  assert.equal(u6657.splitPos, -1);
  assert.equal(uCs.denoise, 0);
  assert.equal(uCs.localContrast, 0);

  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
  videoSR.writeConfig(storage, { mode: "fsr", sharpness: 85, splitCompare: true, splitPos: 0.64 });
  assert.deepEqual(videoSR.readConfig(storage), {
    mode: "fsr",
    lastMode: "fsr",
    sharpness: 85,
    splitCompare: true,
    splitPos: 0.64,
  });
});

test("splitPos 可拖拽分屏位置钳位、关闭态隐藏与切换模式保持", () => {
  assert.equal(videoSR.clampSplitPos(-5), videoSR.MIN_SPLIT_POS);
  assert.equal(videoSR.clampSplitPos(5), videoSR.MAX_SPLIT_POS);
  assert.equal(videoSR.clampSplitPos(NaN), videoSR.DEFAULT_SPLIT_POS);
  assert.equal(videoSR.clampSplitPos(0.333333), 0.333);

  const uNoSplit = videoSR.computeShaderUniforms({ mode: "cas", sharpness: 65, splitCompare: false, splitPos: 0.3 });
  assert.equal(uNoSplit.splitPos, -1);

  const switched = videoSR.selectMode({ mode: "cas", sharpness: 65, splitCompare: true, splitPos: 0.28 }, "fsr");
  assert.equal(switched.splitPos, 0.28);
  assert.equal(switched.splitCompare, true);
});

test("超分跳过重复帧，布局读取改为脏标记 + 每秒兜底轮询，上传失败后停止调度", () => {
  const source = fs.readFileSync(require.resolve("../src/packages/VideoTools/VideoSR/VideoSR.js"), "utf8");
  let frame = 1;
  let draws = 0;
  let uploads = 0;
  let uniformCalculations = 0;
  let next = null;
  let clock = 1000;
  const reads = { clientWidth: 0, clientHeight: 0, offsetLeft: 0, offsetTop: 0 };
  const box = { clientWidth: 640, clientHeight: 360, offsetLeft: 0, offsetTop: 0 };
  const video = {
    readyState: 4, videoWidth: 1280, videoHeight: 720,
    closest: () => null,
    getVideoPlaybackQuality: () => ({ totalVideoFrames: frame }),
  };
  for (const prop of Object.keys(reads)) {
    Object.defineProperty(video, prop, {
      configurable: true,
      get() { reads[prop]++; return box[prop]; },
    });
  }
  const canvas = { style: {} };
  const gl = {
    viewport() {}, activeTexture() {}, bindTexture() {}, useProgram() {},
    uniform2f() {}, uniform1i() {}, uniform1f() {},
    texImage2D() { uploads++; }, drawArrays() { draws++; },
  };
  const context = vm.createContext({
    video, canvas, gl, window: { devicePixelRatio: 1 },
    douyuExVideoSR: { ...videoSR, computeShaderUniforms(config) {
      uniformCalculations++;
      return videoSR.computeShaderUniforms(config);
    } },
    document: { getElementById: () => null, querySelectorAll: () => [] },
    performance: { now: () => clock },
    requestAnimationFrame(callback) { next = callback; return 1; },
    cancelAnimationFrame() { next = null; },
  });
  vm.runInContext(source, context);
  vm.runInContext("VideoSR_video = video; VideoSR_canvas = canvas; VideoSR_gl = gl; VideoSR_uniforms = {};", context);
  vm.runInContext("VideoSR_config = { mode: 'fsr' }; VideoSR_scheduleNext();", context);
  const tick = () => { const callback = next; next = null; if (callback) callback(); };

  // 首帧必须读一次布局
  tick();
  assert.equal(uploads, 1);
  assert.equal(canvas.width, 640);
  assert.equal(reads.clientWidth, 1);

  // 同一视频帧重复回调：不重传、不重绘、不读布局
  tick();
  assert.equal(uploads, 1);
  assert.equal(draws, 1);
  assert.equal(reads.clientWidth, 1);

  // 30 帧常规播放：不再每帧读 DOM 布局属性
  for (let i = 0; i < 30; i++) { frame++; tick(); }
  assert.equal(reads.clientWidth, 1, "常规帧不应再读 clientWidth");
  assert.equal(reads.clientHeight, 1);
  assert.equal(reads.offsetLeft, 1);
  assert.equal(reads.offsetTop, 1);
  assert.equal(uploads, 31);
  assert.equal(draws, 31);
  assert.equal(uniformCalculations, 1, "连续播放且尺寸与配置不变，只计算首帧参数");

  // 脏标记（ResizeObserver / 窗口缩放 / 全屏 / 视频尺寸事件）立即生效
  box.clientWidth = 320;
  box.clientHeight = 180;
  vm.runInContext("VideoSR_layoutDirty = true; VideoSR_needsDraw = true;", context);
  frame++;
  tick();
  assert.equal(canvas.width, 320);
  assert.equal(reads.clientWidth, 2);

  // 未标脏的尺寸变化：1 秒内不重复读取，兜底轮询到期后生效
  box.clientWidth = 480;
  box.clientHeight = 270;
  for (let i = 0; i < 5; i++) { frame++; tick(); }
  assert.equal(canvas.width, 320);
  assert.equal(reads.clientWidth, 2);
  clock += 1100;
  frame++;
  tick();
  assert.equal(canvas.width, 480);
  assert.equal(reads.clientWidth, 3);

  // 分屏配置变化只重绘、不重传纹理
  const uploadsBefore = uploads;
  const drawsBefore = draws;
  vm.runInContext("VideoSR_config = { ...VideoSR_config, splitCompare: true, splitPos: 0.35 };", context);
  tick();
  assert.equal(uploads, uploadsBefore, "配置变化不应重传纹理");
  assert.equal(draws, drawsBefore + 1);
  assert.equal(uniformCalculations, 4, "两次尺寸变化和分屏调节各刷新一次参数");

  // 上传失败后停止调度并回退原画
  gl.texImage2D = () => { throw Error("upload failed"); };
  frame++;
  tick();
  assert.equal(next, null);
  assert.equal(canvas.style.display, "none");
  assert.equal(vm.runInContext("VideoSR_failedReason", context), "upload failed");
});

test("场馆切换与页面可见性共同控制超分，暂停时也能隐藏、恢复并释放监听", () => {
  const source = fs.readFileSync(require.resolve("../src/packages/VideoTools/VideoSR/VideoSR.js"), "utf8");
  const stage = {};
  const player = { parentElement: stage };
  let inArena = false;
  const video = { paused: true, closest: sel => sel === "[data-ex-arena-stage]" ? (inArena ? stage : null) : player };
  const watched = new Map();
  const listeners = {};
  const canvas = { style: { display: "block" } };
  const split = { style: { display: "block" } };
  let notify, draws = 0;
  const document = {
    hidden: false, querySelector: () => video, getElementById: () => null,
    addEventListener(type, handler) { listeners[type] = handler; },
  };
  const context = vm.createContext({
    canvas, video, split, document, douyuExVideoSR: videoSR,
    setTimeout() { assert.fail("不应轮询休眠状态"); },
    MutationObserver: class {
      constructor(handler) { notify = handler; }
      observe(target, options) { watched.set(target, options); }
      disconnect() { watched.clear(); }
    },
  });
  vm.runInContext(source, context);
  vm.runInContext(`VideoSR_config = {mode:'cas', splitCompare:true}; VideoSR_video = video;
    VideoSR_canvas = canvas; VideoSR_splitOverlay = split;
    VideoSR_bindDocumentEvents(); VideoSR_watchVideoLifecycle();`, context);
  context.VideoSR_renderOneFrame = () => { draws++; canvas.style.display = split.style.display = "block"; };
  const changeStage = value => {
    assert.ok(watched.get(stage)?.attributeFilter.includes("data-ex-arena-stage"));
    inArena = value;
    notify([{ type: "attributes", attributeName: "data-ex-arena-stage", target: stage }]);
  };
  changeStage(true);
  assert.equal(canvas.style.display, "none");
  assert.equal(split.style.display, "none");
  document.hidden = true;
  listeners.visibilitychange();
  changeStage(false);
  assert.equal(draws, 0);
  document.hidden = false;
  listeners.visibilitychange();
  assert.equal(draws, 1);
  assert.equal(context.VideoSR_getRuntimeState().loopActive, false);
  changeStage(true);
  changeStage(false);
  assert.equal(draws, 2);
  vm.runInContext("VideoSR_config = {mode:'off'}; VideoSR_stop();", context);
  assert.equal(watched.size, 0);
  assert.equal(canvas.style.display, "none");
});

test("保存的超分先恢复，播放器变化和快捷开关不创建面板，首次展开绑定一次并能重建", () => {
  const source = ["VideoSR/VideoSR.js", "VideoToolbarMenu/VideoToolbarMenu.js"]
    .map(name => fs.readFileSync(require.resolve("../src/packages/VideoTools/" + name), "utf8")).join("\n");
  let mode = "fsr", mounts = 0, bindings = 0, notify, check, toggle, applied = 0;
  const player = {}, video = { closest: () => player };
  const elements = {
    "vtoolbar-videosr-switch": {
      dataset: {}, classList: { toggle() {} }, setAttribute(key, value) { this[key] = value; },
      addEventListener(type, fn) { assert.equal(toggle, undefined); toggle = fn; },
    },
    "ex-vtoolbar-sr-host": {
      classList: { add() {}, remove() {} },
      set innerHTML(html) {
        assert.match(html, /id="ex-videosr-panel"/);
        mounts++;
        elements["ex-videosr-panel"] = { dataset: {}, querySelectorAll: () => [], addEventListener() { bindings++; } };
        elements["ex-videosr-sharp-val"] = {};
      },
    },
  };
  const ctx = vm.createContext({
    document: { getElementById: id => elements[id], querySelector: () => video },
    douyuExVideoSR: videoSR,
    localStorage: { getItem: () => JSON.stringify({ mode, sharpness: 85 }), setItem: (_, json) => { mode = JSON.parse(json).mode; } },
    MutationObserver: class { constructor(fn) { notify = fn; } observe() {} },
    setTimeout(fn) { check = fn; return 1; }, showMessage() {},
  });
  vm.runInContext(source, ctx);
  ctx.VideoSR_apply = () => { applied++; ctx.VideoSR_updateUI(); return true; };
  ctx.initPkg_VideoTools_VideoSR();
  assert.equal(applied, 1);
  assert.equal(elements["vtoolbar-videosr-switch"]["aria-checked"], "true");
  ctx.VideoSR_watchVideoLifecycle();
  notify([{ type: "childList" }]);
  check();
  toggle({ stopPropagation() {} });
  assert.equal(mode, "off");
  assert.equal(mounts, 0);
  ctx.VideoToolbarMenu_toggleSRPanel();
  assert.equal(elements["ex-videosr-sharp-val"].textContent, "85%");
  ctx.VideoToolbarMenu_hideSRPanel();
  ctx.VideoToolbarMenu_showSRPanel();
  assert.equal(mounts, 1);
  assert.equal(bindings, 1);
  delete elements["ex-videosr-panel"];
  ctx.VideoToolbarMenu_showSRPanel();
  assert.equal(mounts, 2);
  assert.equal(bindings, 2);
});

test("锐化滑块同一帧输入多次只重绘一次，保留最终值", () => {
  const source = fs.readFileSync(require.resolve("../src/packages/VideoTools/VideoSR/VideoSR.js"), "utf8");
  const input = { addEventListener(type, fn) { this[type] = fn; } };
  const panel = { dataset: {}, addEventListener() {} };
  const elements = { "ex-videosr-panel": panel, "ex-videosr-sharp": input };
  let raf, draws = 0, stored;
  const context = vm.createContext({
    document: { getElementById: id => elements[id] }, douyuExVideoSR: videoSR,
    localStorage: { setItem(key, value) { stored = JSON.parse(value); } },
    requestAnimationFrame(fn) { assert.equal(raf, undefined); raf = fn; return 1; },
    setTimeout: () => 1, clearTimeout() {},
  });
  vm.runInContext(source, context);
  vm.runInContext("VideoSR_config = {mode:'cs-6657', sharpness:70}; VideoSR_bindEvents();", context);
  context.VideoSR_renderOneFrame = () => { draws++; };
  for (const value of [75, 80, 85, 90]) {
    input.value = String(value);
    input.input({ stopPropagation() {} });
  }
  assert.equal(draws, 0);
  assert.equal(stored, undefined);
  input.change();
  raf();
  assert.equal(draws, 1);
  assert.equal(stored.sharpness, 90);
  assert.equal(context.VideoSR_getRuntimeState().config.sharpness, 90);
});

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

test("超分回退渲染跳过重复帧，尺寸和分屏变化强制刷新，上传失败后停止调度", () => {
  const source = fs.readFileSync(require.resolve("../src/packages/VideoTools/VideoSR/VideoSR.js"), "utf8");
  let frame = 1;
  let draws = 0;
  let uploads = 0;
  let next;
  const video = {
    readyState: 4, clientWidth: 640, clientHeight: 360, videoWidth: 1280, videoHeight: 720,
    closest: () => null, getVideoPlaybackQuality: () => ({ totalVideoFrames: frame }),
  };
  const canvas = { style: {} };
  const gl = {
    viewport() {}, activeTexture() {}, bindTexture() {}, useProgram() {},
    uniform2f() {}, uniform1i() {}, uniform1f() {},
    texImage2D() { uploads++; }, drawArrays() { draws++; },
  };
  const context = vm.createContext({
    video, canvas, gl, douyuExVideoSR: videoSR, window: { devicePixelRatio: 1 },
    document: { getElementById: () => null, querySelectorAll: () => [] },
    performance: { now: () => 10 },
    requestAnimationFrame(callback) { next = callback; return 1; },
    cancelAnimationFrame() { next = null; },
  });
  vm.runInContext(source, context);
  vm.runInContext("VideoSR_video = video; VideoSR_canvas = canvas; VideoSR_gl = gl; VideoSR_uniforms = {};", context);
  vm.runInContext("VideoSR_config = { mode: 'fsr' }; VideoSR_scheduleNext();", context);
  function tick() {
    const callback = next;
    next = null;
    callback();
  }
  tick();
  tick();
  assert.equal(uploads, 1);
  video.clientWidth = 320;
  tick();
  assert.equal(canvas.width, 320);
  vm.runInContext("VideoSR_config = { ...VideoSR_config, splitCompare: true, splitPos: 0.35 };", context);
  tick();
  frame++;
  tick();
  assert.equal(draws, 4);
  gl.texImage2D = () => { throw Error("upload failed"); };
  frame++;
  tick();
  assert.equal(next, null);
  assert.equal(canvas.style.display, "none");
  assert.equal(vm.runInContext("VideoSR_failedReason", context), "upload failed");
});

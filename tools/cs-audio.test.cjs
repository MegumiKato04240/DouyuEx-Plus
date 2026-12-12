// 用途：验证 tools/cs-audio.js 中玩机器 6657 校准预设、动态压限、软限幅曲线、状态切换与持久化逻辑。
const test = require("node:test");
const assert = require("node:assert/strict");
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

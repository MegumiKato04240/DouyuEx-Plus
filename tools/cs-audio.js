// 用途：CS 赛事解说音效（基于玩机器丶Machine 6657 回放实测校准）纯逻辑模块，负责预设频段/动态压限参数、软限幅曲线与配置持久化。
(function (root) {
    "use strict";

    const STORAGE_KEY = "Ex_CsAudioConfig";
    const MIN_GAIN_PERCENT = 70;
    const MAX_GAIN_PERCENT = 140;

    // 基于 2026-12-11 / 2026-12-04 两场玩机器丶Machine（6657）回放 48 kHz 850 帧实测频谱 + Chromium 实测 A/B 校准：
    // 1) 60-95Hz（80Hz 达 +8.87 dB/1kHz）低频轰鸣突出 -> 前置双级联 24dB/oct 高通彻底清掉喷麦与低频泵浦；
    // 2) 500-630Hz 存在 +4.0~4.7 dB 桶味共鸣峰 -> 精准在 550Hz 衰减去闷；
    // 3) 2.0-4.0kHz 急剧凹陷（-6.1~-12.0 dB）-> 2.8kHz/4.2kHz 补齐解说咬字与脚步细节；
    // 4) 8kHz 以上受斗鱼 AAC 编码滚降（-24~-36 dB）-> 8.5kHz 轻补空气感；
    // 5) 计入 Chromium DynamicsCompressorNode 内置自动增益补偿，并用末级软限幅天花板将原声 +0.36 dBFS 爆麦锁死在 -1.0 dBFS 以内（0 削波）。
    const PRESETS = Object.freeze({
        off: Object.freeze({
            id: "off",
            name: "关闭（原声）",
            shortName: "关闭",
            desc: "无损直通原声，零处理介入",
            hpf: { frequency: 20, Q: 0.707 },
            filters: [
                { type: "peaking", frequency: 550, Q: 1.0, gain: 0 },
                { type: "peaking", frequency: 2800, Q: 1.0, gain: 0 },
                { type: "peaking", frequency: 4200, Q: 1.0, gain: 0 },
                { type: "highshelf", frequency: 8500, Q: 0.7, gain: 0 },
            ],
            compressor: { threshold: 0, knee: 0, ratio: 1, attack: 0.006, release: 0.15 },
            makeupDb: 0,
            limiter: { threshold: 0, knee: 0, ratio: 1, attack: 0.001, release: 0.05 },
            ceiling: 0.99,
        }),
        "machine-caster": Object.freeze({
            id: "machine-caster",
            name: "6657 解说专调",
            shortName: "解说专调",
            desc: "去80Hz轰鸣与550Hz闷感，提亮解说防爆麦",
            hpf: { frequency: 115, Q: 0.707 },
            filters: [
                { type: "peaking", frequency: 550, Q: 1.25, gain: -3.2 },
                { type: "peaking", frequency: 2800, Q: 0.9, gain: 3.6 },
                { type: "peaking", frequency: 4200, Q: 1.35, gain: 1.6 },
                { type: "highshelf", frequency: 8500, Q: 0.7, gain: 1.5 },
            ],
            compressor: { threshold: -24, knee: 14, ratio: 3.5, attack: 0.005, release: 0.18 },
            makeupDb: -2.2,
            limiter: { threshold: -2.0, knee: 2.0, ratio: 20, attack: 0.001, release: 0.06 },
            ceiling: 0.89,
        }),
        "machine-night": Object.freeze({
            id: "machine-night",
            name: "深夜防爆麦护耳",
            shortName: "深夜护耳",
            desc: "强压喊麦大狙与闪光尖刺，小音量清晰",
            hpf: { frequency: 130, Q: 0.707 },
            filters: [
                { type: "peaking", frequency: 550, Q: 1.2, gain: -3.5 },
                { type: "peaking", frequency: 2900, Q: 0.95, gain: 3.4 },
                { type: "peaking", frequency: 5800, Q: 1.5, gain: -2.4 },
                { type: "highshelf", frequency: 9000, Q: 0.7, gain: 0 },
            ],
            compressor: { threshold: -30, knee: 16, ratio: 6.0, attack: 0.003, release: 0.22 },
            makeupDb: -3.8,
            limiter: { threshold: -3.0, knee: 2.0, ratio: 20, attack: 0.001, release: 0.05 },
            ceiling: 0.82,
        }),
        "cs-tactical": Object.freeze({
            id: "cs-tactical",
            name: "枪声脚步细节",
            shortName: "枪声脚步",
            desc: "抬升2.3k/4.2k脚步拆包，保留枪声打击感",
            hpf: { frequency: 85, Q: 0.707 },
            filters: [
                { type: "peaking", frequency: 550, Q: 1.3, gain: -2.6 },
                { type: "peaking", frequency: 2300, Q: 1.0, gain: 2.6 },
                { type: "peaking", frequency: 4200, Q: 1.1, gain: 4.2 },
                { type: "highshelf", frequency: 8500, Q: 0.7, gain: 1.8 },
            ],
            compressor: { threshold: -22, knee: 12, ratio: 2.6, attack: 0.01, release: 0.15 },
            makeupDb: -1.6,
            limiter: { threshold: -2.0, knee: 2.0, ratio: 20, attack: 0.001, release: 0.06 },
            ceiling: 0.89,
        }),
        "cs-arena": Object.freeze({
            id: "cs-arena",
            name: "赛事现场氛围",
            shortName: "现场氛围",
            desc: "增强场馆低频气势与空气感，解说不糊",
            hpf: { frequency: 65, Q: 0.707 },
            filters: [
                { type: "lowshelf", frequency: 135, Q: 0.7, gain: 1.4 },
                { type: "peaking", frequency: 550, Q: 1.2, gain: -2.8 },
                { type: "peaking", frequency: 2900, Q: 0.95, gain: 2.8 },
                { type: "highshelf", frequency: 8500, Q: 0.7, gain: 2.4 },
            ],
            compressor: { threshold: -21, knee: 14, ratio: 2.5, attack: 0.008, release: 0.18 },
            makeupDb: -1.6,
            limiter: { threshold: -2.0, knee: 2.0, ratio: 20, attack: 0.001, release: 0.06 },
            ceiling: 0.89,
        }),
    });

    const PRESET_ORDER = Object.freeze([
        "machine-caster",
        "machine-night",
        "cs-tactical",
        "cs-arena",
        "off",
    ]);

    const DEFAULT_CONFIG = Object.freeze({
        preset: "off",
        lastPreset: "machine-caster",
        limiter: true,
        gainPercent: 100,
    });

    function clampGainPercent(value) {
        const num = Number(value);
        if (!Number.isFinite(num)) return DEFAULT_CONFIG.gainPercent;
        return Math.min(MAX_GAIN_PERCENT, Math.max(MIN_GAIN_PERCENT, Math.round(num)));
    }

    function normalizeConfig(raw) {
        const src = raw && typeof raw === "object" ? raw : {};
        const preset = typeof src.preset === "string" && Object.prototype.hasOwnProperty.call(PRESETS, src.preset)
            ? src.preset
            : DEFAULT_CONFIG.preset;
        const lastPreset = typeof src.lastPreset === "string" && src.lastPreset !== "off" && Object.prototype.hasOwnProperty.call(PRESETS, src.lastPreset)
            ? src.lastPreset
            : (preset !== "off" ? preset : DEFAULT_CONFIG.lastPreset);
        const limiter = typeof src.limiter === "boolean" ? src.limiter : DEFAULT_CONFIG.limiter;
        const gainPercent = clampGainPercent(src.gainPercent);
        return { preset, lastPreset, limiter, gainPercent };
    }

    function selectPreset(cfg, presetId) {
        const cur = normalizeConfig(cfg);
        if (!Object.prototype.hasOwnProperty.call(PRESETS, presetId)) return cur;
        return {
            preset: presetId,
            lastPreset: presetId !== "off" ? presetId : cur.lastPreset,
            limiter: cur.limiter,
            gainPercent: cur.gainPercent,
        };
    }

    function toggleConfig(cfg) {
        const cur = normalizeConfig(cfg);
        if (cur.preset === "off") {
            return {
                preset: cur.lastPreset || DEFAULT_CONFIG.lastPreset,
                lastPreset: cur.lastPreset || DEFAULT_CONFIG.lastPreset,
                limiter: cur.limiter,
                gainPercent: cur.gainPercent,
            };
        }
        return {
            preset: "off",
            lastPreset: cur.preset,
            limiter: cur.limiter,
            gainPercent: cur.gainPercent,
        };
    }

    function dbToGain(db) {
        const num = Number(db);
        if (!Number.isFinite(num)) return 1;
        return Math.pow(10, num / 20);
    }

    // 生成线性区无失真、高电平平滑软饱和的防破音曲线（WaveShaperNode）
    function buildSoftLimiterCurve(ceiling = 0.89, knee = 0.7, size = 2048) {
        const safeCeiling = Math.min(0.98, Math.max(0.5, Number(ceiling) || 0.89));
        const safeKnee = Math.min(safeCeiling - 0.05, Math.max(0.3, Number(knee) || 0.7));
        const headroom = safeCeiling - safeKnee;
        const n = Math.max(257, (Math.floor(size / 2) * 2) + 1);
        const curve = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const x = (i / (n - 1)) * 2 - 1;
            const ax = Math.abs(x);
            if (ax <= safeKnee) {
                curve[i] = x;
            } else {
                const excess = (ax - safeKnee) / headroom;
                const shaped = safeKnee + headroom * Math.tanh(excess);
                curve[i] = x < 0 ? -shaped : shaped;
            }
        }
        return curve;
    }

    function computeGraphParams(cfg) {
        const normalized = normalizeConfig(cfg);
        const preset = PRESETS[normalized.preset];
        const bypass = normalized.preset === "off";
        const userScale = normalized.gainPercent / 100;
        const makeupGain = bypass ? 1 : Number((dbToGain(preset.makeupDb) * userScale).toFixed(4));
        const limiterActive = !bypass && normalized.limiter;
        const limiter = limiterActive
            ? { ...preset.limiter }
            : { threshold: 0, knee: 0, ratio: 1, attack: 0.001, release: 0.05 };

        return {
            presetId: normalized.preset,
            bypass,
            bypassGain: bypass ? 1 : 0,
            wetGain: bypass ? 0 : 1,
            hpf: { ...preset.hpf },
            filters: preset.filters.map((f) => ({ ...f })),
            compressor: { ...preset.compressor },
            makeupGain,
            limiterActive,
            limiter,
            ceiling: limiterActive ? preset.ceiling : 1,
        };
    }

    function readConfig(storage) {
        if (!storage || typeof storage.getItem !== "function") {
            return { ...DEFAULT_CONFIG };
        }
        try {
            const raw = storage.getItem(STORAGE_KEY);
            if (!raw) return { ...DEFAULT_CONFIG };
            return normalizeConfig(JSON.parse(raw));
        } catch {
            return { ...DEFAULT_CONFIG };
        }
    }

    function writeConfig(storage, cfg) {
        const normalized = normalizeConfig(cfg);
        if (storage && typeof storage.setItem === "function") {
            try {
                storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
            } catch {}
        }
        return normalized;
    }

    const api = {
        STORAGE_KEY,
        MIN_GAIN_PERCENT,
        MAX_GAIN_PERCENT,
        PRESETS,
        PRESET_ORDER,
        DEFAULT_CONFIG,
        clampGainPercent,
        normalizeConfig,
        selectPreset,
        toggleConfig,
        dbToGain,
        buildSoftLimiterCurve,
        computeGraphParams,
        readConfig,
        writeConfig,
    };

    if (typeof module === "object" && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.douyuExCsAudio = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : window);

// 用途：WebGL 实时视频超分与锐化（AMD FidelityFX CAS / FSR 边缘重建 / CS2 通透）纯逻辑模块，负责预设参数、比例对齐与持久化。
(function (root) {
    "use strict";

    const STORAGE_KEY = "Ex_VideoSRConfig";
    const MIN_SHARPNESS = 10;
    const MAX_SHARPNESS = 100;
    const MIN_SPLIT_POS = 0.08;
    const MAX_SPLIT_POS = 0.92;
    const DEFAULT_SPLIT_POS = 0.5;

    const MODES = Object.freeze({
        off: Object.freeze({
            id: "off",
            name: "关闭（原画）",
            shortName: "关闭",
            desc: "零 GPU 开销，浏览器原生直出",
            shaderMode: 0,
            defaultSharpness: 65,
            shadowLift: 0,
            vibrance: 0,
        }),
        cas: Object.freeze({
            id: "cas",
            name: "CAS 清晰锐化",
            shortName: "CAS 锐化",
            desc: "AMD 对比度自适应锐化，去码率发糊无白边（1080p/2K 推荐）",
            shaderMode: 1,
            defaultSharpness: 65,
            shadowLift: 0,
            vibrance: 0,
        }),
        fsr: Object.freeze({
            id: "fsr",
            name: "FSR 边缘超分",
            shortName: "FSR 超分",
            desc: "边缘自适应重建 + RCAS 锐化，低清/蓝光拉大屏更清晰",
            shaderMode: 2,
            defaultSharpness: 70,
            shadowLift: 0,
            vibrance: 0,
        }),
        "cs-6657": Object.freeze({
            id: "cs-6657",
            name: "6657 竞技增强",
            shortName: "6657竞技",
            desc: "斜线抗锯齿 + 暗部降噪 + 远点微对比，CS2 枪线与人物更立体（核心推荐）",
            shaderMode: 3,
            defaultSharpness: 70,
            shadowLift: 0.05,
            vibrance: 0.14,
            denoise: 0.68,
            localContrast: 0.32,
        }),
        "cs-clarity": Object.freeze({
            id: "cs-clarity",
            name: "CS2 通透增强",
            shortName: "CS2 通透",
            desc: "AMD CAS 锐化 + 暗部轻提亮 + 自然鲜艳度，远点架枪更清",
            shaderMode: 1,
            defaultSharpness: 72,
            shadowLift: 0.08,
            vibrance: 0.16,
        }),
    });

    const MODE_ORDER = Object.freeze(["cs-6657", "cas", "fsr", "cs-clarity", "off"]);

    const DEFAULT_CONFIG = Object.freeze({
        mode: "off",
        lastMode: "cas",
        sharpness: 65,
        splitCompare: false,
        splitPos: DEFAULT_SPLIT_POS,
    });

    function clampSharpness(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return DEFAULT_CONFIG.sharpness;
        return Math.min(MAX_SHARPNESS, Math.max(MIN_SHARPNESS, Math.round(n)));
    }

    function clampSplitPos(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return DEFAULT_SPLIT_POS;
        return Math.round(Math.min(MAX_SPLIT_POS, Math.max(MIN_SPLIT_POS, n)) * 1000) / 1000;
    }

    function normalizeConfig(raw) {
        const src = raw && typeof raw === "object" ? raw : {};
        const mode = typeof src.mode === "string" && Object.prototype.hasOwnProperty.call(MODES, src.mode)
            ? src.mode
            : DEFAULT_CONFIG.mode;
        const lastMode = typeof src.lastMode === "string" && src.lastMode !== "off" && Object.prototype.hasOwnProperty.call(MODES, src.lastMode)
            ? src.lastMode
            : (mode !== "off" ? mode : DEFAULT_CONFIG.lastMode);
        const sharpness = clampSharpness(src.sharpness);
        const splitCompare = Boolean(src.splitCompare);
        const splitPos = clampSplitPos(src.splitPos);
        return { mode, lastMode, sharpness, splitCompare, splitPos };
    }

    function selectMode(cfg, modeId) {
        const cur = normalizeConfig(cfg);
        if (!Object.prototype.hasOwnProperty.call(MODES, modeId)) return cur;
        return {
            mode: modeId,
            lastMode: modeId !== "off" ? modeId : cur.lastMode,
            sharpness: modeId !== "off" && cur.mode === "off" ? MODES[modeId].defaultSharpness : cur.sharpness,
            splitCompare: cur.splitCompare,
            splitPos: cur.splitPos,
        };
    }

    function toggleConfig(cfg) {
        const cur = normalizeConfig(cfg);
        if (cur.mode === "off") {
            const target = cur.lastMode || DEFAULT_CONFIG.lastMode;
            return {
                mode: target,
                lastMode: target,
                sharpness: cur.sharpness,
                splitCompare: cur.splitCompare,
                splitPos: cur.splitPos,
            };
        }
        return {
            mode: "off",
            lastMode: cur.mode,
            sharpness: cur.sharpness,
            splitCompare: cur.splitCompare,
            splitPos: cur.splitPos,
        };
    }

    /**
     * 按 object-fit: contain 精确计算视频画面在容器内的像素边界，确保超分 Canvas 与原视频 1:1 严丝合缝对齐。
     */
    function computeContainRect({ containerWidth, containerHeight, videoWidth, videoHeight }) {
        const cw = Math.max(0, Number(containerWidth) || 0);
        const ch = Math.max(0, Number(containerHeight) || 0);
        const vw = Math.max(0, Number(videoWidth) || 0);
        const vh = Math.max(0, Number(videoHeight) || 0);
        if (!cw || !ch) return { left: 0, top: 0, width: 0, height: 0 };
        if (!vw || !vh) return { left: 0, top: 0, width: cw, height: ch };
        const containerAspect = cw / ch;
        const videoAspect = vw / vh;
        let width, height;
        if (videoAspect > containerAspect) {
            width = cw;
            height = cw / videoAspect;
        } else {
            height = ch;
            width = ch * videoAspect;
        }
        return {
            left: Math.round((cw - width) * 50) / 100,
            top: Math.round((ch - height) * 50) / 100,
            width: Math.round(width * 100) / 100,
            height: Math.round(height * 100) / 100,
        };
    }

    function computeShaderUniforms(cfg) {
        const normalized = normalizeConfig(cfg);
        const spec = MODES[normalized.mode];
        return {
            active: normalized.mode !== "off",
            shaderMode: spec.shaderMode,
            sharpness: Number((normalized.sharpness / 100).toFixed(3)),
            shadowLift: spec.shadowLift,
            vibrance: spec.vibrance,
            denoise: spec.denoise || 0,
            localContrast: spec.localContrast || 0,
            splitPos: normalized.splitCompare ? normalized.splitPos : -1.0,
        };
    }

    function readConfig(storage) {
        if (!storage || typeof storage.getItem !== "function") return { ...DEFAULT_CONFIG };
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
            try { storage.setItem(STORAGE_KEY, JSON.stringify(normalized)); } catch {}
        }
        return normalized;
    }

    const api = {
        STORAGE_KEY,
        MIN_SHARPNESS,
        MAX_SHARPNESS,
        MIN_SPLIT_POS,
        MAX_SPLIT_POS,
        DEFAULT_SPLIT_POS,
        MODES,
        MODE_ORDER,
        DEFAULT_CONFIG,
        clampSharpness,
        clampSplitPos,
        normalizeConfig,
        selectMode,
        toggleConfig,
        computeContainRect,
        computeShaderUniforms,
        readConfig,
        writeConfig,
    };

    if (typeof module === "object" && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.douyuExVideoSR = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : window);

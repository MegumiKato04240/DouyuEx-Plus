// 用途：内置 CS 赛事解说音效（6657 玩机器实测校准）原生 Web Audio 引擎与精灵球侧边控制面板，替代旧版外部 Joysound 入口。
let CsAudio_config = null;
let CsAudio_ctx = null;
let CsAudio_graph = null;
let CsAudio_sourceMap = typeof WeakMap === "function" ? new WeakMap() : null;
let CsAudio_boundVideo = null;
let CsAudio_boundSource = null;
let CsAudio_videoObserver = null;
let CsAudio_pendingGesture = false;
let CsAudio_gestureListenersBound = false;

function CsAudio_helper() {
    return globalThis.douyuExCsAudio || null;
}

function CsAudio_findVideo() {
    if (typeof douyuExMainVideo === "function") {
        const mainVideo = douyuExMainVideo();
        if (mainVideo) return mainVideo;
    }
    if (typeof liveVideoNode !== "undefined" && liveVideoNode && liveVideoNode.isConnected) {
        return liveVideoNode;
    }
    const direct = document.querySelector("video");
    if (direct) return direct;
    // 兼容 ShadowRoot 播放器（如 v.douyu.com 回放或后续新版播放器）
    const stack = [document];
    while (stack.length) {
        const root = stack.pop();
        if (!root || !root.querySelectorAll) continue;
        const found = root.querySelector("video");
        if (found) return found;
        const hosts = root.querySelectorAll("*");
        for (let i = 0; i < hosts.length; i++) {
            if (hosts[i].shadowRoot) stack.push(hosts[i].shadowRoot);
        }
    }
    return null;
}

function CsAudio_ensureGraph() {
    if (CsAudio_graph && CsAudio_ctx) return CsAudio_graph;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!CsAudio_ctx) {
        CsAudio_ctx = new AudioCtx();
    }
    const ctx = CsAudio_ctx;
    const bypassGain = ctx.createGain();
    const wetGain = ctx.createGain();
    // 24dB/oct 双级联高通（精准削平玩机器 60-95Hz +8.9dB 喷麦/低频轰鸣）
    const hpf1 = ctx.createBiquadFilter();
    const hpf2 = ctx.createBiquadFilter();
    hpf1.type = "highpass";
    hpf2.type = "highpass";
    const filters = [
        ctx.createBiquadFilter(),
        ctx.createBiquadFilter(),
        ctx.createBiquadFilter(),
        ctx.createBiquadFilter(),
    ];
    const compressor = ctx.createDynamicsCompressor();
    const makeupGain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    const shaper = ctx.createWaveShaper();
    shaper.oversample = "2x";

    // 旁路直通与湿声处理并行，切换时 25ms 平滑淡入淡出无爆音
    bypassGain.gain.value = 1;
    wetGain.gain.value = 0;
    bypassGain.connect(ctx.destination);

    wetGain.connect(hpf1);
    hpf1.connect(hpf2);
    hpf2.connect(filters[0]);
    filters[0].connect(filters[1]);
    filters[1].connect(filters[2]);
    filters[2].connect(filters[3]);
    filters[3].connect(compressor);
    compressor.connect(makeupGain);
    makeupGain.connect(limiter);
    limiter.connect(shaper);
    shaper.connect(ctx.destination);

    CsAudio_graph = {
        ctx,
        bypassGain,
        wetGain,
        hpf1,
        hpf2,
        filters,
        compressor,
        makeupGain,
        limiter,
        shaper,
        lastCeiling: null,
    };
    return CsAudio_graph;
}

function CsAudio_attachVideo(video) {
    if (!video || !CsAudio_graph || !CsAudio_ctx) return false;
    if (CsAudio_boundVideo === video && CsAudio_boundSource) return true;
    try {
        if (CsAudio_boundSource) {
            try { CsAudio_boundSource.disconnect(); } catch {}
        }
        let source = CsAudio_sourceMap ? CsAudio_sourceMap.get(video) : null;
        if (!source) {
            source = CsAudio_ctx.createMediaElementSource(video);
            if (CsAudio_sourceMap) CsAudio_sourceMap.set(video, source);
        }
        source.connect(CsAudio_graph.bypassGain);
        source.connect(CsAudio_graph.wetGain);
        CsAudio_boundVideo = video;
        CsAudio_boundSource = source;
        return true;
    } catch (err) {
        console.warn("[DouyuEx][CsAudio] 绑定播放器音频失败，保持原声播放:", err);
        return false;
    }
}

function CsAudio_applyNodeParams(params) {
    if (!CsAudio_graph || !CsAudio_ctx) return;
    const now = CsAudio_ctx.currentTime;
    const tc = 0.025;
    const g = CsAudio_graph;

    g.bypassGain.gain.setTargetAtTime(params.bypassGain, now, tc);
    g.wetGain.gain.setTargetAtTime(params.wetGain, now, tc);

    g.hpf1.type = "highpass";
    g.hpf2.type = "highpass";
    g.hpf1.frequency.setTargetAtTime(params.hpf.frequency, now, tc);
    g.hpf1.Q.setTargetAtTime(params.hpf.Q, now, tc);
    g.hpf2.frequency.setTargetAtTime(params.hpf.frequency, now, tc);
    g.hpf2.Q.setTargetAtTime(params.hpf.Q, now, tc);

    for (let i = 0; i < g.filters.length; i++) {
        const node = g.filters[i];
        const spec = params.filters[i];
        if (!spec) continue;
        if (node.type !== spec.type) node.type = spec.type;
        node.frequency.setTargetAtTime(spec.frequency, now, tc);
        node.Q.setTargetAtTime(spec.Q, now, tc);
        node.gain.setTargetAtTime(spec.gain, now, tc);
    }

    g.compressor.threshold.setTargetAtTime(params.compressor.threshold, now, tc);
    g.compressor.knee.setTargetAtTime(params.compressor.knee, now, tc);
    g.compressor.ratio.setTargetAtTime(params.compressor.ratio, now, tc);
    g.compressor.attack.setTargetAtTime(params.compressor.attack, now, tc);
    g.compressor.release.setTargetAtTime(params.compressor.release, now, tc);

    g.makeupGain.gain.setTargetAtTime(params.makeupGain, now, tc);

    g.limiter.threshold.setTargetAtTime(params.limiter.threshold, now, tc);
    g.limiter.knee.setTargetAtTime(params.limiter.knee, now, tc);
    g.limiter.ratio.setTargetAtTime(params.limiter.ratio, now, tc);
    g.limiter.attack.setTargetAtTime(params.limiter.attack, now, tc);
    g.limiter.release.setTargetAtTime(params.limiter.release, now, tc);

    const targetCeiling = params.limiterActive ? params.ceiling : null;
    if (g.lastCeiling !== targetCeiling) {
        g.lastCeiling = targetCeiling;
        const helper = CsAudio_helper();
        g.shaper.curve = targetCeiling && helper?.buildSoftLimiterCurve
            ? helper.buildSoftLimiterCurve(targetCeiling, Math.max(0.55, targetCeiling - 0.18), 2048)
            : null;
    }
}

function CsAudio_bindGestureUnlock() {
    if (CsAudio_gestureListenersBound) return;
    CsAudio_gestureListenersBound = true;
    const unlock = () => {
        if (!CsAudio_pendingGesture) return;
        CsAudio_pendingGesture = false;
        void CsAudio_apply(true);
    };
    window.addEventListener("pointerdown", unlock, { capture: true, passive: true });
    window.addEventListener("keydown", unlock, { capture: true, passive: true });
}

function CsAudio_watchVideoLifecycle() {
    if (CsAudio_videoObserver) return;
    const videoEl = CsAudio_findVideo();
    const target = videoEl?.closest?.("#js-player-video-first, #js-player-video, .layout-Player-videoEntity")
        || document.getElementById("js-player-video-first")
        || document.getElementById("js-player-video")
        || document.body;
    if (!target || typeof MutationObserver !== "function") return;
    let timer = null;
    CsAudio_videoObserver = new MutationObserver(() => {
        if (!CsAudio_config || CsAudio_config.preset === "off") return;
        if (timer) return;
        timer = setTimeout(() => {
            timer = null;
            const current = CsAudio_findVideo();
            if (current && current !== CsAudio_boundVideo) {
                void CsAudio_apply(false);
            }
        }, 250);
    });
    CsAudio_videoObserver.observe(target, { childList: true, subtree: true });
}

async function CsAudio_apply(fromUserGesture = false) {
    const helper = CsAudio_helper();
    if (!helper || !CsAudio_config) return false;
    const params = helper.computeGraphParams(CsAudio_config);

    // 未开启状态：若尚未初始化音频图，完全不触碰 <video>；已初始化则平滑切回旁路直通
    if (params.bypass) {
        CsAudio_pendingGesture = false;
        if (CsAudio_graph) {
            CsAudio_applyNodeParams(params);
        }
        CsAudio_updateUI();
        return true;
    }

    const graph = CsAudio_ensureGraph();
    if (!graph || !CsAudio_ctx) {
        CsAudio_updateUI();
        return false;
    }

    // 自动播放防静音保护：仅在 AudioContext 成功进入 running 后才接管 <video>
    if (CsAudio_ctx.state === "suspended") {
        try {
            await Promise.race([
                CsAudio_ctx.resume(),
                new Promise((resolve) => setTimeout(resolve, fromUserGesture ? 800 : 250)),
            ]);
        } catch {}
    }

    if (CsAudio_ctx.state !== "running") {
        CsAudio_pendingGesture = true;
        CsAudio_bindGestureUnlock();
        CsAudio_updateUI();
        return false;
    }

    CsAudio_pendingGesture = false;
    const video = CsAudio_findVideo();
    if (!video) {
        CsAudio_updateUI();
        return false;
    }
    if (!CsAudio_attachVideo(video)) {
        CsAudio_updateUI();
        return false;
    }
    CsAudio_applyNodeParams(params);
    CsAudio_watchVideoLifecycle();
    CsAudio_updateUI();
    return true;
}

function CsAudio_storage() {
    return {
        getItem: (key) => {
            try {
                const localVal = localStorage.getItem(key);
                if (localVal) return localVal;
            } catch {}
            try {
                if (typeof GM_getValue === "function") {
                    const gmVal = GM_getValue(key, "");
                    if (gmVal) return typeof gmVal === "string" ? gmVal : JSON.stringify(gmVal);
                }
            } catch {}
            return null;
        },
        setItem: (key, value) => {
            try { localStorage.setItem(key, value); } catch {}
            try {
                if (typeof GM_setValue === "function") GM_setValue(key, value);
            } catch {}
        },
    };
}

function CsAudio_saveAndApply(nextConfig, fromUserGesture = true, toastText = "") {
    const helper = CsAudio_helper();
    if (!helper) return;
    CsAudio_config = helper.writeConfig(CsAudio_storage(), nextConfig);
    void CsAudio_apply(fromUserGesture);
    CsAudio_updateUI();
    if (toastText && typeof showMessage === "function") {
        showMessage(toastText, "info");
    }
}

function CsAudio_getPanelHtml() {
    const helper = CsAudio_helper();
    const activePresets = helper.PRESET_ORDER.filter((id) => id !== "off");
    const gridButtons = activePresets.map((id) => {
        const p = helper.PRESETS[id];
        return `
            <button type="button" class="csaudio__preset" data-preset="${p.id}" title="${p.desc}">
                <span class="csaudio__preset-head">
                    <span class="csaudio__preset-name">${p.name}</span>
                    ${p.id === "machine-caster" ? '<span class="csaudio__preset-tag">推荐</span>' : ""}
                </span>
                <span class="csaudio__preset-desc">${p.desc}</span>
            </button>
        `;
    }).join("");
    const offPreset = helper.PRESETS.off;

    return `
        <div class="csaudio__panel" id="ex-csaudio-panel" role="region" aria-label="CS 赛事音效设置">
            <div class="csaudio__header">
                <span class="csaudio__title">CS 赛事解说音效</span>
                <span class="csaudio__subtitle">6657 玩机器实测校准</span>
            </div>
            <div class="csaudio__presets">
                ${gridButtons}
            </div>
            <button type="button" class="csaudio__preset csaudio__preset--off" data-preset="off">
                <span class="csaudio__preset-name">${offPreset.name}</span>
                <span class="csaudio__preset-desc">${offPreset.desc}</span>
            </button>
            <div class="csaudio__controls">
                <label class="csaudio__toggle-row">
                    <span class="csaudio__toggle-text">
                        <strong>防爆麦限幅保护</strong>
                        <small>硬顶 -1dB，消除喊麦/大狙破音</small>
                    </span>
                    <input type="checkbox" id="ex-csaudio-limiter" class="csaudio__checkbox" />
                </label>
                <div class="csaudio__slider-row">
                    <div class="csaudio__slider-head">
                        <span>输出响度补偿</span>
                        <span id="ex-csaudio-gain-val">100%</span>
                    </div>
                    <input type="range" id="ex-csaudio-gain" class="csaudio__range" min="${helper.MIN_GAIN_PERCENT}" max="${helper.MAX_GAIN_PERCENT}" step="5" value="100" />
                </div>
                <div class="csaudio__footer">
                    <span class="csaudio__status" id="ex-csaudio-status">原声直通</span>
                    <button type="button" class="csaudio__reset" id="ex-csaudio-reset">恢复默认</button>
                </div>
            </div>
        </div>
    `;
}

function CsAudio_insertPanel() {
    const host = typeof VideoToolbarMenu_getAudioHost === "function"
        ? VideoToolbarMenu_getAudioHost()
        : null;
    if (!host || document.getElementById("ex-csaudio-panel")) return;
    host.innerHTML = CsAudio_getPanelHtml();
}

function CsAudio_updateUI() {
    const helper = CsAudio_helper();
    if (!helper || !CsAudio_config) return;
    const preset = helper.PRESETS[CsAudio_config.preset] || helper.PRESETS.off;
    const isEnabled = CsAudio_config.preset !== "off";

    const switchEl = document.getElementById("vtoolbar-csaudio-switch");
    const iconEl = document.getElementById("vtoolbar-csaudio-icon");
    const badgeEl = document.getElementById("vtoolbar-csaudio-badge");
    if (switchEl) {
        switchEl.classList.toggle("is-on", isEnabled);
        switchEl.setAttribute("aria-checked", isEnabled ? "true" : "false");
    }
    if (iconEl) {
        iconEl.classList.toggle("is-on", isEnabled);
    }
    if (badgeEl) {
        badgeEl.textContent = isEnabled ? preset.shortName : "";
        badgeEl.classList.toggle("is-visible", isEnabled);
    }

    const vodBtn = document.getElementById("ex-csaudio-vod-btn");
    const vodBadge = document.getElementById("ex-csaudio-vod-badge");
    if (vodBtn) {
        vodBtn.classList.toggle("is-on", isEnabled);
    }
    if (vodBadge) {
        vodBadge.textContent = isEnabled ? preset.shortName : "原声";
    }

    const panel = document.getElementById("ex-csaudio-panel");
    if (!panel) return;
    panel.querySelectorAll(".csaudio__preset").forEach((btn) => {
        btn.classList.toggle("is-selected", btn.dataset.preset === CsAudio_config.preset);
    });
    const limiterInput = document.getElementById("ex-csaudio-limiter");
    if (limiterInput) limiterInput.checked = Boolean(CsAudio_config.limiter);
    const gainInput = document.getElementById("ex-csaudio-gain");
    const gainVal = document.getElementById("ex-csaudio-gain-val");
    if (gainInput) gainInput.value = String(CsAudio_config.gainPercent);
    if (gainVal) gainVal.textContent = `${CsAudio_config.gainPercent}%`;
    const statusEl = document.getElementById("ex-csaudio-status");
    if (statusEl) {
        if (!isEnabled) {
            statusEl.textContent = "原声直通（零性能开销）";
        } else if (CsAudio_pendingGesture) {
            statusEl.textContent = `${preset.shortName}（点击画面后自动激活）`;
        } else {
            statusEl.textContent = `已启用：${preset.shortName}`;
        }
    }
}

function CsAudio_bindEvents() {
    const helper = CsAudio_helper();
    const switchEl = document.getElementById("vtoolbar-csaudio-switch");
    if (switchEl && helper) {
        switchEl.addEventListener("click", (e) => {
            e.stopPropagation();
            const next = helper.toggleConfig(CsAudio_config);
            const label = helper.PRESETS[next.preset]?.name || next.preset;
            CsAudio_saveAndApply(next, true, next.preset === "off"
                ? "【CS 音效】已切回原声直通"
                : `【CS 音效】已开启：${label}`);
        });
    }

    const panel = document.getElementById("ex-csaudio-panel");
    if (!panel || !helper) return;

    panel.addEventListener("click", (e) => {
        e.stopPropagation();
        const presetBtn = e.target.closest(".csaudio__preset");
        if (presetBtn && presetBtn.dataset.preset) {
            const next = helper.selectPreset(CsAudio_config, presetBtn.dataset.preset);
            const label = helper.PRESETS[next.preset]?.name || next.preset;
            CsAudio_saveAndApply(next, true, next.preset === "off"
                ? "【CS 音效】已切回原声直通"
                : `【CS 音效】已切换：${label}`);
        }
    });

    const limiterInput = document.getElementById("ex-csaudio-limiter");
    if (limiterInput) {
        limiterInput.addEventListener("change", (e) => {
            e.stopPropagation();
            CsAudio_saveAndApply({ ...CsAudio_config, limiter: Boolean(limiterInput.checked) }, true);
        });
    }

    const gainInput = document.getElementById("ex-csaudio-gain");
    if (gainInput) {
        gainInput.addEventListener("input", (e) => {
            e.stopPropagation();
            CsAudio_saveAndApply({ ...CsAudio_config, gainPercent: Number(gainInput.value) }, true);
        });
    }

    const resetBtn = document.getElementById("ex-csaudio-reset");
    if (resetBtn) {
        resetBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            CsAudio_saveAndApply({ ...helper.DEFAULT_CONFIG }, true, "【CS 音效】已恢复默认原声设置");
        });
    }
}

function CsAudio_getRuntimeState() {
    const helper = CsAudio_helper();
    return {
        config: CsAudio_config ? { ...CsAudio_config } : null,
        params: helper && CsAudio_config ? helper.computeGraphParams(CsAudio_config) : null,
        ctxState: CsAudio_ctx ? CsAudio_ctx.state : "uninitialized",
        sampleRate: CsAudio_ctx ? CsAudio_ctx.sampleRate : 0,
        hasBoundVideo: Boolean(CsAudio_boundVideo && CsAudio_boundVideo.isConnected),
        pendingGesture: CsAudio_pendingGesture,
    };
}

function initPkg_VideoTools_CsAudio() {
    const helper = CsAudio_helper();
    if (!helper) return;
    CsAudio_config = helper.readConfig(CsAudio_storage());
    CsAudio_insertPanel();
    CsAudio_bindEvents();
    CsAudio_updateUI();
    globalThis.douyuExCsAudioRuntime = {
        getState: CsAudio_getRuntimeState,
    };
    if (CsAudio_config.preset !== "off") {
        void CsAudio_apply(false);
    }
}

// 录播/回放页（v.douyu.com/show/*）轻量悬浮入口，复用同一套 6657 实测 DSP 引擎与跨子域偏好
function initPkg_CsAudio_VideoPage() {
    const helper = CsAudio_helper();
    if (!helper || document.getElementById("ex-csaudio-vod-fab")) return;
    if (!document.body) {
        document.addEventListener("DOMContentLoaded", initPkg_CsAudio_VideoPage, { once: true });
        return;
    }

    CsAudio_config = helper.readConfig(CsAudio_storage());
    const fab = document.createElement("div");
    fab.id = "ex-csaudio-vod-fab";
    fab.className = "csaudio-vod-fab";
    fab.innerHTML = `
        <div class="csaudio-vod-popover" id="ex-csaudio-vod-popover">
            ${CsAudio_getPanelHtml()}
        </div>
        <button type="button" class="csaudio-vod-btn" id="ex-csaudio-vod-btn" title="CS 赛事解说音效（6657 玩机器实测校准）">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6"></path>
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"></path>
                <path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path>
            </svg>
            <span class="csaudio-vod-label">CS 音效</span>
            <span class="csaudio-vod-badge" id="ex-csaudio-vod-badge">原声</span>
        </button>
    `;
    document.body.appendChild(fab);

    const btn = fab.querySelector("#ex-csaudio-vod-btn");
    const popover = fab.querySelector("#ex-csaudio-vod-popover");
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        popover.classList.toggle("is-open");
    });
    document.addEventListener("click", (e) => {
        if (!fab.contains(e.target)) {
            popover.classList.remove("is-open");
        }
    });

    CsAudio_bindEvents();
    CsAudio_updateUI();
    globalThis.douyuExCsAudioRuntime = {
        getState: CsAudio_getRuntimeState,
    };

    // 有界等待回放 ShadowRoot <video> 挂载（最多 30 秒，0 僵尸轮询）
    let attempts = 0;
    const waitTimer = setInterval(() => {
        attempts++;
        const v = CsAudio_findVideo();
        if (v || attempts >= 60) {
            clearInterval(waitTimer);
            if (v && CsAudio_config && CsAudio_config.preset !== "off") {
                void CsAudio_apply(false);
            }
        }
    }, 500);
}

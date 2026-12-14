// 用途：WebGL 实时视频超分与锐化引擎（AMD FidelityFX CAS / FSR 边缘重建 / CS2 通透）、可拖拽分屏对比及精灵球侧边控制面板。
let VideoSR_config = null;
let VideoSR_canvas = null;
let VideoSR_splitOverlay = null;
let VideoSR_splitDragging = false;
let VideoSR_gl = null;
let VideoSR_prog = null;
let VideoSR_tex = null;
let VideoSR_uniforms = null;
let VideoSR_video = null;
let VideoSR_vfcId = 0;
let VideoSR_rafId = 0;
let VideoSR_observer = null;
let VideoSR_resizeObserver = null;
let VideoSR_lastDrawMs = 0;
let VideoSR_avgDrawMs = 0;
let VideoSR_frameCount = 0;
let VideoSR_lastStatusAt = 0;
let VideoSR_failedReason = "";

function VideoSR_helper() {
    return globalThis.douyuExVideoSR || null;
}

function VideoSR_findVideo() {
    if (typeof douyuExMainVideo === "function") {
        const v = douyuExMainVideo();
        if (v) return v;
    }
    if (typeof liveVideoNode !== "undefined" && liveVideoNode && liveVideoNode.isConnected) {
        return liveVideoNode;
    }
    return document.querySelector("video");
}

const VideoSR_VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// AMD FidelityFX CAS + 双尺度视频去糊（适配斗鱼 2K/1080p 压缩流）+ FSR 边缘重建着色器
const VideoSR_FRAG_SRC = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uSrcSize;
uniform vec2 uOutSize;
uniform vec2 uTexel;
uniform int uMode;
uniform float uSharpness;
uniform float uShadowLift;
uniform float uVibrance;
uniform float uSplitPos;
varying vec2 vUv;

float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

// 针对压缩视频流优化的双尺度 AMD CAS（1x 显示像素细节锐化 + 1.8x 去压缩发糊微对比度，带软包络防白边）
vec3 applyCAS(vec2 uv, float sharp) {
    vec2 effSize = min(uSrcSize, max(uOutSize, vec2(1.0)));
    vec2 st = 1.0 / effSize;

    vec3 a = texture2D(uTex, uv + vec2(-st.x, -st.y)).rgb;
    vec3 b = texture2D(uTex, uv + vec2(0.0, -st.y)).rgb;
    vec3 c = texture2D(uTex, uv + vec2(st.x, -st.y)).rgb;
    vec3 d = texture2D(uTex, uv + vec2(-st.x, 0.0)).rgb;
    vec3 e = texture2D(uTex, uv).rgb;
    vec3 f = texture2D(uTex, uv + vec2(st.x, 0.0)).rgb;
    vec3 g = texture2D(uTex, uv + vec2(-st.x, st.y)).rgb;
    vec3 h = texture2D(uTex, uv + vec2(0.0, st.y)).rgb;
    vec3 i = texture2D(uTex, uv + vec2(st.x, st.y)).rgb;

    // 1. 高频细节自适应锐化（强于原版游戏 CAS，专治 H.264 压缩软糊）
    vec3 mnRGB = min(min(min(d, e), min(f, b)), h);
    vec3 mxRGB = max(max(max(d, e), max(f, b)), h);
    vec3 mnAll = min(mnRGB, min(min(a, c), min(g, i)));
    vec3 mxAll = max(mxRGB, max(max(a, c), max(g, i)));

    // 软包络：高反差文字/准星边缘自动收敛，防过冲白边
    float rangeL = luma(mxAll - mnAll);
    float edgeGuard = 1.0 - smoothstep(0.32, 0.78, rangeL) * 0.55;
    float fineStrength = mix(0.28, 1.45, sharp) * edgeGuard;

    vec3 blur1 = (b + d + f + h) * 0.175 + (a + c + g + i) * 0.075;
    vec3 detail1 = e - blur1;

    // 2. 中尺度去雾/去压缩模糊（1.85px 半径，把发虚的人物轮廓和地面纹理拉通透）
    vec2 st2 = st * 1.85;
    vec3 b2 = texture2D(uTex, uv + vec2(0.0, -st2.y)).rgb;
    vec3 d2 = texture2D(uTex, uv + vec2(-st2.x, 0.0)).rgb;
    vec3 f2 = texture2D(uTex, uv + vec2(st2.x, 0.0)).rgb;
    vec3 h2 = texture2D(uTex, uv + vec2(0.0, st2.y)).rgb;
    vec3 blur2 = (b2 + d2 + f2 + h2) * 0.25;
    vec3 detail2 = e - blur2;

    // 噪点抑制：过滤极微弱码率颗粒，只放大人眼可见纹理与轮廓
    float detailMag = abs(luma(detail1));
    float denoise = smoothstep(0.006, 0.028, detailMag);
    vec3 sharpened = e + detail1 * (fineStrength * denoise) + detail2 * (fineStrength * 0.34);

    // 温和防振铃钳位（允许适度锐化超出邻域 12%，既显清晰又绝不炸白边）
    vec3 pad = (mxAll - mnAll) * 0.14 + vec3(0.012);
    return clamp(sharpened, max(vec3(0.0), mnAll - pad), min(vec3(1.0), mxAll + pad));
}

// 边缘自适应抗振铃 12-tap Lanczos2 重建 + RCAS 鲁棒自适应锐化（FSR 1.0 风格）
float lanczos2(float x) {
    float ax = abs(x);
    if (ax < 1e-4) return 1.0;
    if (ax >= 2.0) return 0.0;
    float pix = 3.14159265 * ax;
    return (sin(pix) / pix) * (sin(pix * 0.5) / (pix * 0.5));
}

vec3 sampleEASU(vec2 uv) {
    vec2 pos = uv * uSrcSize - 0.5;
    vec2 fp = fract(pos);
    vec2 tc = (floor(pos) + 0.5) * uTexel;

    // 4 个最近源像素用于严格防振铃钳位
    vec3 p00 = texture2D(uTex, tc).rgb;
    vec3 p10 = texture2D(uTex, tc + vec2(uTexel.x, 0.0)).rgb;
    vec3 p01 = texture2D(uTex, tc + vec2(0.0, uTexel.y)).rgb;
    vec3 p11 = texture2D(uTex, tc + vec2(uTexel.x, uTexel.y)).rgb;
    vec3 mn4 = min(min(p00, p10), min(p01, p11));
    vec3 mx4 = max(max(p00, p10), max(p01, p11));

    // 外围 8 个十字扩展采样构建 12-tap 圆形核
    vec3 p_10 = texture2D(uTex, tc + vec2(-uTexel.x, 0.0)).rgb;
    vec3 p20  = texture2D(uTex, tc + vec2(2.0 * uTexel.x, 0.0)).rgb;
    vec3 p_11 = texture2D(uTex, tc + vec2(-uTexel.x, uTexel.y)).rgb;
    vec3 p21  = texture2D(uTex, tc + vec2(2.0 * uTexel.x, uTexel.y)).rgb;
    vec3 p0_1 = texture2D(uTex, tc + vec2(0.0, -uTexel.y)).rgb;
    vec3 p1_1 = texture2D(uTex, tc + vec2(uTexel.x, -uTexel.y)).rgb;
    vec3 p02  = texture2D(uTex, tc + vec2(0.0, 2.0 * uTexel.y)).rgb;
    vec3 p12  = texture2D(uTex, tc + vec2(uTexel.x, 2.0 * uTexel.y)).rgb;

    // 估算局部边缘方向并各向异性微调采样权重（沿边缘更平滑、跨边缘更锐利）
    float gx = abs(luma(p10) - luma(p00)) + abs(luma(p11) - luma(p01));
    float gy = abs(luma(p01) - luma(p00)) + abs(luma(p11) - luma(p10));
    float aniso = clamp(abs(gx - gy) / max(gx + gy, 1e-4), 0.0, 0.65);
    float sx = gx > gy ? (1.0 + aniso * 0.45) : (1.0 - aniso * 0.25);
    float sy = gy > gx ? (1.0 + aniso * 0.45) : (1.0 - aniso * 0.25);

    vec3 acc = vec3(0.0);
    float wSum = 0.0;

    float w;
    w = lanczos2(length(vec2((0.0 - fp.x) * sx, (0.0 - fp.y) * sy))); acc += p00 * w; wSum += w;
    w = lanczos2(length(vec2((1.0 - fp.x) * sx, (0.0 - fp.y) * sy))); acc += p10 * w; wSum += w;
    w = lanczos2(length(vec2((0.0 - fp.x) * sx, (1.0 - fp.y) * sy))); acc += p01 * w; wSum += w;
    w = lanczos2(length(vec2((1.0 - fp.x) * sx, (1.0 - fp.y) * sy))); acc += p11 * w; wSum += w;

    w = lanczos2(length(vec2((-1.0 - fp.x) * sx, (0.0 - fp.y) * sy))); acc += p_10 * w; wSum += w;
    w = lanczos2(length(vec2((2.0 - fp.x) * sx,  (0.0 - fp.y) * sy))); acc += p20  * w; wSum += w;
    w = lanczos2(length(vec2((-1.0 - fp.x) * sx, (1.0 - fp.y) * sy))); acc += p_11 * w; wSum += w;
    w = lanczos2(length(vec2((2.0 - fp.x) * sx,  (1.0 - fp.y) * sy))); acc += p21  * w; wSum += w;
    w = lanczos2(length(vec2((0.0 - fp.x) * sx, (-1.0 - fp.y) * sy))); acc += p0_1 * w; wSum += w;
    w = lanczos2(length(vec2((1.0 - fp.x) * sx, (-1.0 - fp.y) * sy))); acc += p1_1 * w; wSum += w;
    w = lanczos2(length(vec2((0.0 - fp.x) * sx, (2.0 - fp.y) * sy)));  acc += p02  * w; wSum += w;
    w = lanczos2(length(vec2((1.0 - fp.x) * sx, (2.0 - fp.y) * sy)));  acc += p12  * w; wSum += w;

    return clamp(acc / max(wSum, 1e-5), mn4, mx4);
}

vec3 applyFSR(vec2 uv, float sharp) {
    vec2 effSize = min(uSrcSize, max(uOutSize, vec2(1.0)));
    vec2 st = 1.0 / effSize;
    vec3 e = sampleEASU(uv);
    vec3 b = texture2D(uTex, uv + vec2(0.0, -st.y)).rgb;
    vec3 d = texture2D(uTex, uv + vec2(-st.x, 0.0)).rgb;
    vec3 f = texture2D(uTex, uv + vec2(st.x, 0.0)).rgb;
    vec3 h = texture2D(uTex, uv + vec2(0.0, st.y)).rgb;

    vec3 mnRGB = min(min(min(d, f), min(b, h)), e);
    vec3 mxRGB = max(max(max(d, f), max(b, h)), e);
    float rangeL = luma(mxRGB - mnRGB);
    float edgeGuard = 1.0 - smoothstep(0.35, 0.80, rangeL) * 0.5;
    vec3 avg4 = (b + d + f + h) * 0.25;
    vec3 diff = e - avg4;
    float denoise = smoothstep(0.005, 0.025, abs(luma(diff)));
    vec3 outCol = e + diff * (mix(0.35, 1.65, sharp) * edgeGuard * denoise);
    vec3 pad = (mxRGB - mnRGB) * 0.16 + vec3(0.012);
    return clamp(outCol, max(vec3(0.0), mnRGB - pad), min(vec3(1.0), mxRGB + pad));
}

vec3 applyClarityTone(vec3 col, float shadowLift, float vibrance) {
    if (shadowLift > 0.001) {
        float y = luma(col);
        float toe = (1.0 - smoothstep(0.0, 0.42, y)) * shadowLift;
        col = clamp(col + vec3(toe) * (0.45 + 0.55 * col), 0.0, 1.0);
    }
    if (vibrance > 0.001) {
        float avg = (col.r + col.g + col.b) * 0.333333;
        float mx = max(col.r, max(col.g, col.b));
        float sat = mx - min(col.r, min(col.g, col.b));
        float amt = vibrance * (1.0 - sat);
        col = clamp(mix(vec3(avg), col, 1.0 + amt), 0.0, 1.0);
    }
    return col;
}

void main() {
    if (uSplitPos > 0.0) {
        if (abs(vUv.x - uSplitPos) < 0.0014) {
            gl_FragColor = vec4(0.58, 0.85, 1.0, 1.0);
            return;
        }
        if (vUv.x > uSplitPos) {
            gl_FragColor = vec4(texture2D(uTex, vUv).rgb, 1.0);
            return;
        }
    }
    vec3 col;
    if (uMode == 2) {
        col = applyFSR(vUv, uSharpness);
    } else if (uMode == 1) {
        col = applyCAS(vUv, uSharpness);
    } else {
        col = texture2D(uTex, vUv).rgb;
    }
    col = applyClarityTone(col, uShadowLift, uVibrance);
    gl_FragColor = vec4(col, 1.0);
}
`;

function VideoSR_compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh) || "shader compile error";
        gl.deleteShader(sh);
        throw new Error(log);
    }
    return sh;
}

function VideoSR_initGL(canvas) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" })
        || canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("浏览器未启用 WebGL");

    const vs = VideoSR_compileShader(gl, gl.VERTEX_SHADER, VideoSR_VERT_SRC);
    const fs = VideoSR_compileShader(gl, gl.FRAGMENT_SHADER, VideoSR_FRAG_SRC);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || "program link error");
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    VideoSR_gl = gl;
    VideoSR_prog = prog;
    VideoSR_tex = tex;
    VideoSR_uniforms = {
        uTex: gl.getUniformLocation(prog, "uTex"),
        uSrcSize: gl.getUniformLocation(prog, "uSrcSize"),
        uOutSize: gl.getUniformLocation(prog, "uOutSize"),
        uTexel: gl.getUniformLocation(prog, "uTexel"),
        uMode: gl.getUniformLocation(prog, "uMode"),
        uSharpness: gl.getUniformLocation(prog, "uSharpness"),
        uShadowLift: gl.getUniformLocation(prog, "uShadowLift"),
        uVibrance: gl.getUniformLocation(prog, "uVibrance"),
        uSplitPos: gl.getUniformLocation(prog, "uSplitPos"),
    };
    gl.uniform1i(VideoSR_uniforms.uTex, 0);
}

function VideoSR_syncLayout() {
    const helper = VideoSR_helper();
    if (!helper || !VideoSR_canvas || !VideoSR_video) return;
    const cw = VideoSR_video.clientWidth || VideoSR_video.parentElement?.clientWidth || 0;
    const ch = VideoSR_video.clientHeight || VideoSR_video.parentElement?.clientHeight || 0;
    const vw = VideoSR_video.videoWidth || 0;
    const vh = VideoSR_video.videoHeight || 0;
    if (!cw || !ch) return;

    const rect = helper.computeContainRect({
        containerWidth: cw,
        containerHeight: ch,
        videoWidth: vw,
        videoHeight: vh,
    });
    const baseLeft = VideoSR_video.offsetLeft || 0;
    const baseTop = VideoSR_video.offsetTop || 0;
    VideoSR_canvas.style.left = `${baseLeft + rect.left}px`;
    VideoSR_canvas.style.top = `${baseTop + rect.top}px`;
    VideoSR_canvas.style.width = `${rect.width}px`;
    VideoSR_canvas.style.height = `${rect.height}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(2, Math.round(rect.width * dpr));
    const ph = Math.max(2, Math.round(rect.height * dpr));
    if (VideoSR_canvas.width !== pw || VideoSR_canvas.height !== ph) {
        VideoSR_canvas.width = pw;
        VideoSR_canvas.height = ph;
        if (VideoSR_gl) VideoSR_gl.viewport(0, 0, pw, ph);
    }
    VideoSR_syncSplitOverlay();
}

function VideoSR_ensureSplitOverlay(video) {
    if (!video) return null;
    const host = video.closest?.("#js-player-video-case, .layout-Player-videoEntity, .layout-Player-video")
        || video.parentElement;
    if (!host) return null;
    if (!VideoSR_splitOverlay) {
        const wrap = document.createElement("div");
        wrap.id = "ex-videosr-split-overlay";
        wrap.className = "ex-videosr-split-overlay";
        wrap.innerHTML = `
            <span class="ex-videosr-split-tag ex-videosr-split-tag--left" id="ex-videosr-tag-left">超分</span>
            <span class="ex-videosr-split-tag ex-videosr-split-tag--right" id="ex-videosr-tag-right">原画</span>
            <div class="ex-videosr-split-handle" id="ex-videosr-split-handle" role="slider" aria-label="拖动调节超分对比分割线" aria-valuemin="8" aria-valuemax="92" aria-valuenow="50" title="拖动对比（双击居中）">
                <div class="ex-videosr-split-knob">⇆</div>
            </div>
        `;
        const handle = wrap.querySelector("#ex-videosr-split-handle");
        const updateFromClientX = (clientX) => {
            const helper = VideoSR_helper();
            if (!helper || !VideoSR_config || !VideoSR_splitOverlay) return;
            const rect = VideoSR_splitOverlay.getBoundingClientRect();
            if (!rect.width) return;
            const ratio = (clientX - rect.left) / rect.width;
            VideoSR_config = { ...VideoSR_config, splitPos: helper.clampSplitPos(ratio) };
            VideoSR_syncSplitOverlay();
            VideoSR_renderOneFrame();
        };
        handle.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            VideoSR_splitDragging = true;
            wrap.classList.add("is-dragging");
            try { handle.setPointerCapture(e.pointerId); } catch {}
            updateFromClientX(e.clientX);
        });
        handle.addEventListener("pointermove", (e) => {
            if (!VideoSR_splitDragging) return;
            e.preventDefault();
            e.stopPropagation();
            updateFromClientX(e.clientX);
        });
        const endDrag = (e) => {
            if (!VideoSR_splitDragging) return;
            VideoSR_splitDragging = false;
            wrap.classList.remove("is-dragging");
            try { handle.releasePointerCapture(e.pointerId); } catch {}
            const helper = VideoSR_helper();
            if (helper && VideoSR_config) {
                VideoSR_config = helper.writeConfig(localStorage, VideoSR_config);
            }
        };
        handle.addEventListener("pointerup", endDrag);
        handle.addEventListener("pointercancel", endDrag);
        handle.addEventListener("click", (e) => e.stopPropagation());
        handle.addEventListener("dblclick", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const helper = VideoSR_helper();
            if (!helper || !VideoSR_config) return;
            VideoSR_saveAndApply({ ...VideoSR_config, splitPos: helper.DEFAULT_SPLIT_POS });
        });
        VideoSR_splitOverlay = wrap;
    }
    if (VideoSR_splitOverlay.parentNode !== host) {
        try {
            if (getComputedStyle(host).position === "static") {
                host.style.position = "relative";
            }
        } catch {}
        host.appendChild(VideoSR_splitOverlay);
    }
    return VideoSR_splitOverlay;
}

function VideoSR_syncSplitOverlay() {
    if (!VideoSR_splitOverlay) return;
    const helper = VideoSR_helper();
    const shouldShow = Boolean(
        helper
        && VideoSR_config
        && VideoSR_config.mode !== "off"
        && VideoSR_config.splitCompare
        && VideoSR_canvas
        && VideoSR_canvas.style.display !== "none"
        && !document.hidden
        && !document.querySelector("[data-ex-arena-stage]")
    );
    if (!shouldShow) {
        VideoSR_splitOverlay.style.display = "none";
        return;
    }
    const host = VideoSR_splitOverlay.parentElement;
    if (!host) return;
    const hostRect = host.getBoundingClientRect();
    const canvasRect = VideoSR_canvas.getBoundingClientRect();
    if (!canvasRect.width || !canvasRect.height) {
        VideoSR_splitOverlay.style.display = "none";
        return;
    }
    VideoSR_splitOverlay.style.display = "block";
    VideoSR_splitOverlay.style.left = `${canvasRect.left - hostRect.left}px`;
    VideoSR_splitOverlay.style.top = `${canvasRect.top - hostRect.top}px`;
    VideoSR_splitOverlay.style.width = `${canvasRect.width}px`;
    VideoSR_splitOverlay.style.height = `${canvasRect.height}px`;

    const splitPos = helper.clampSplitPos(VideoSR_config.splitPos);
    const pct = (splitPos * 100).toFixed(2);
    const handle = VideoSR_splitOverlay.querySelector("#ex-videosr-split-handle");
    if (handle) {
        handle.style.left = `${pct}%`;
        handle.setAttribute("aria-valuenow", String(Math.round(splitPos * 100)));
    }
    const leftTag = VideoSR_splitOverlay.querySelector("#ex-videosr-tag-left");
    if (leftTag) {
        const spec = helper.MODES[VideoSR_config.mode] || helper.MODES.cas;
        leftTag.textContent = spec.shortName;
        leftTag.style.opacity = splitPos < 0.16 ? "0" : "1";
    }
    const rightTag = VideoSR_splitOverlay.querySelector("#ex-videosr-tag-right");
    if (rightTag) {
        rightTag.style.opacity = splitPos > 0.84 ? "0" : "1";
    }
}

function VideoSR_mountCanvas(video) {
    if (!video || !video.parentNode) return false;
    if (!VideoSR_canvas) {
        const c = document.createElement("canvas");
        c.id = "ex-videosr-canvas";
        c.className = "ex-videosr-canvas";
        VideoSR_canvas = c;
        try {
            VideoSR_initGL(c);
            VideoSR_failedReason = "";
        } catch (err) {
            VideoSR_failedReason = err?.message || "WebGL 初始化失败";
            console.warn("[DouyuEx][VideoSR] WebGL 初始化失败:", err);
            VideoSR_canvas = null;
            return false;
        }
    }
    if (VideoSR_canvas.parentNode !== video.parentNode || VideoSR_canvas.previousSibling !== video) {
        const parent = video.parentNode;
        try {
            if (getComputedStyle(parent).position === "static") {
                parent.style.position = "relative";
            }
        } catch {}
        parent.insertBefore(VideoSR_canvas, video.nextSibling);
    }
    VideoSR_video = video;
    VideoSR_ensureSplitOverlay(video);
    VideoSR_syncLayout();
    if (!VideoSR_resizeObserver && typeof ResizeObserver === "function") {
        VideoSR_resizeObserver = new ResizeObserver(() => VideoSR_syncLayout());
    }
    if (VideoSR_resizeObserver) {
        VideoSR_resizeObserver.disconnect();
        VideoSR_resizeObserver.observe(video);
        if (video.parentElement) VideoSR_resizeObserver.observe(video.parentElement);
    }
    return true;
}

function VideoSR_cancelLoop() {
    if (VideoSR_vfcId && VideoSR_video && typeof VideoSR_video.cancelVideoFrameCallback === "function") {
        try { VideoSR_video.cancelVideoFrameCallback(VideoSR_vfcId); } catch {}
    }
    VideoSR_vfcId = 0;
    if (VideoSR_rafId) {
        cancelAnimationFrame(VideoSR_rafId);
        VideoSR_rafId = 0;
    }
}

function VideoSR_renderOneFrame() {
    const helper = VideoSR_helper();
    if (!helper || !VideoSR_config || VideoSR_config.mode === "off") return;
    if (!VideoSR_gl || !VideoSR_canvas || !VideoSR_video) return;

    // 场馆模式开启或页面后台时自动休眠零开销
    if (document.hidden || document.querySelector("[data-ex-arena-stage]")) {
        VideoSR_canvas.style.display = "none";
        if (VideoSR_splitOverlay) VideoSR_splitOverlay.style.display = "none";
        return;
    }
    if (VideoSR_video.readyState < 2 || !VideoSR_video.videoWidth || !VideoSR_video.videoHeight) {
        return;
    }

    VideoSR_canvas.style.display = "block";
    VideoSR_syncLayout();
    const u = helper.computeShaderUniforms(VideoSR_config);
    const gl = VideoSR_gl;
    const t0 = performance.now();

    try {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, VideoSR_tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, VideoSR_video);

        gl.useProgram(VideoSR_prog);
        gl.uniform2f(VideoSR_uniforms.uSrcSize, VideoSR_video.videoWidth, VideoSR_video.videoHeight);
        gl.uniform2f(VideoSR_uniforms.uOutSize, VideoSR_canvas.width, VideoSR_canvas.height);
        gl.uniform2f(VideoSR_uniforms.uTexel, 1 / VideoSR_video.videoWidth, 1 / VideoSR_video.videoHeight);
        gl.uniform1i(VideoSR_uniforms.uMode, u.shaderMode);
        gl.uniform1f(VideoSR_uniforms.uSharpness, u.sharpness);
        gl.uniform1f(VideoSR_uniforms.uShadowLift, u.shadowLift);
        gl.uniform1f(VideoSR_uniforms.uVibrance, u.vibrance);
        gl.uniform1f(VideoSR_uniforms.uSplitPos, u.splitPos);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        const dt = performance.now() - t0;
        VideoSR_lastDrawMs = dt;
        VideoSR_avgDrawMs = VideoSR_frameCount === 0 ? dt : (VideoSR_avgDrawMs * 0.9 + dt * 0.1);
        VideoSR_frameCount++;
        const now = performance.now();
        if (now - VideoSR_lastStatusAt > 900) {
            VideoSR_lastStatusAt = now;
            VideoSR_updateStatusLine();
        }
    } catch (err) {
        VideoSR_failedReason = err?.message || "纹理采样受限";
        console.warn("[DouyuEx][VideoSR] 渲染失败已自动退回原画:", err);
        VideoSR_stop();
        VideoSR_updateUI();
    }
}

function VideoSR_scheduleNext() {
    if (!VideoSR_config || VideoSR_config.mode === "off" || !VideoSR_video) return;
    VideoSR_cancelLoop();
    if (typeof VideoSR_video.requestVideoFrameCallback === "function") {
        VideoSR_vfcId = VideoSR_video.requestVideoFrameCallback(() => {
            VideoSR_vfcId = 0;
            VideoSR_renderOneFrame();
            VideoSR_scheduleNext();
        });
    } else {
        VideoSR_rafId = requestAnimationFrame(() => {
            VideoSR_rafId = 0;
            VideoSR_renderOneFrame();
            VideoSR_scheduleNext();
        });
    }
}

function VideoSR_stop() {
    VideoSR_cancelLoop();
    if (VideoSR_canvas) {
        VideoSR_canvas.style.display = "none";
    }
    if (VideoSR_splitOverlay) {
        VideoSR_splitOverlay.style.display = "none";
    }
}

function VideoSR_watchVideoLifecycle() {
    if (VideoSR_observer || typeof MutationObserver !== "function") return;
    const videoEl = VideoSR_findVideo();
    const target = videoEl?.closest?.("#js-player-video-first, #js-player-video, .layout-Player-videoEntity")
        || document.getElementById("js-player-video-first")
        || document.getElementById("js-player-video")
        || document.body;
    if (!target) return;
    let timer = null;
    VideoSR_observer = new MutationObserver(() => {
        if (!VideoSR_config || VideoSR_config.mode === "off") return;
        if (timer) return;
        timer = setTimeout(() => {
            timer = null;
            const cur = VideoSR_findVideo();
            if (cur && cur !== VideoSR_video) {
                VideoSR_apply();
            }
        }, 250);
    });
    VideoSR_observer.observe(target, { childList: true, subtree: true });
}

function VideoSR_apply() {
    const helper = VideoSR_helper();
    if (!helper || !VideoSR_config) return false;
    if (VideoSR_config.mode === "off") {
        VideoSR_stop();
        VideoSR_updateUI();
        return true;
    }
    const video = VideoSR_findVideo();
    if (!video) {
        VideoSR_updateUI();
        return false;
    }
    if (!VideoSR_mountCanvas(video)) {
        VideoSR_updateUI();
        return false;
    }
    VideoSR_watchVideoLifecycle();
    VideoSR_renderOneFrame();
    VideoSR_scheduleNext();
    VideoSR_updateUI();
    return true;
}

function VideoSR_saveAndApply(nextConfig, toastText = "") {
    const helper = VideoSR_helper();
    if (!helper) return;
    VideoSR_config = helper.writeConfig(localStorage, nextConfig);
    VideoSR_apply();
    if (toastText && typeof showMessage === "function") {
        showMessage(toastText, "info");
    }
}

function VideoSR_getPanelHtml() {
    const helper = VideoSR_helper();
    const activeModes = helper.MODE_ORDER.filter((id) => id !== "off");
    const cards = activeModes.map((id) => {
        const m = helper.MODES[id];
        return `
            <button type="button" class="videosr__preset" data-mode="${m.id}" title="${m.desc}">
                <span class="videosr__preset-head">
                    <span class="videosr__preset-name">${m.name}</span>
                    ${m.id === "cas" ? '<span class="videosr__preset-tag">1080p推荐</span>' : ""}
                </span>
                <span class="videosr__preset-desc">${m.desc}</span>
            </button>
        `;
    }).join("");
    const offSpec = helper.MODES.off;

    return `
        <div class="videosr__panel" id="ex-videosr-panel" role="region" aria-label="超分清晰度增强设置">
            <div class="videosr__header">
                <span class="videosr__title">WebGL 实时超分</span>
                <span class="videosr__subtitle">AMD CAS / FSR · 不挡弹幕</span>
            </div>
            <div class="videosr__presets">
                ${cards}
            </div>
            <button type="button" class="videosr__preset videosr__preset--off" data-mode="off">
                <span class="videosr__preset-name">${offSpec.name}</span>
                <span class="videosr__preset-desc">${offSpec.desc}</span>
            </button>
            <div class="videosr__controls">
                <div class="videosr__slider-row">
                    <div class="videosr__slider-head">
                        <span>锐化 / 超分强度</span>
                        <span id="ex-videosr-sharp-val">65%</span>
                    </div>
                    <input type="range" id="ex-videosr-sharp" class="videosr__range" min="${helper.MIN_SHARPNESS}" max="${helper.MAX_SHARPNESS}" step="5" value="65" />
                </div>
                <label class="videosr__toggle-row">
                    <span class="videosr__toggle-text">
                        <strong>左右分屏实时对比</strong>
                        <small>左超分 · 右原画，可拖动画面分割线</small>
                    </span>
                    <input type="checkbox" id="ex-videosr-split" class="videosr__checkbox" />
                </label>
                <div class="videosr__footer">
                    <span class="videosr__status" id="ex-videosr-status">原画直出（零 GPU 占用）</span>
                    <button type="button" class="videosr__reset" id="ex-videosr-reset">恢复默认</button>
                </div>
            </div>
        </div>
    `;
}

function VideoSR_insertPanel() {
    const host = typeof VideoToolbarMenu_getSRHost === "function"
        ? VideoToolbarMenu_getSRHost()
        : null;
    if (!host || document.getElementById("ex-videosr-panel")) return;
    host.innerHTML = VideoSR_getPanelHtml();
}

function VideoSR_updateStatusLine() {
    const statusEl = document.getElementById("ex-videosr-status");
    const helper = VideoSR_helper();
    if (!statusEl || !helper || !VideoSR_config) return;
    if (VideoSR_failedReason) {
        statusEl.textContent = `不可用：${VideoSR_failedReason}`;
        return;
    }
    if (VideoSR_config.mode === "off") {
        statusEl.textContent = "原画直出（零 GPU 占用）";
        return;
    }
    const spec = helper.MODES[VideoSR_config.mode] || helper.MODES.cas;
    const vw = VideoSR_video?.videoWidth || 0;
    const vh = VideoSR_video?.videoHeight || 0;
    const cw = VideoSR_canvas?.width || 0;
    const ch = VideoSR_canvas?.height || 0;
    const ms = VideoSR_avgDrawMs > 0 ? ` · ${VideoSR_avgDrawMs.toFixed(2)}ms` : "";
    statusEl.textContent = vw && cw
        ? `${spec.shortName} · ${vw}×${vh}→${cw}×${ch}${ms}`
        : `已启用：${spec.shortName}`;
}

function VideoSR_updateUI() {
    const helper = VideoSR_helper();
    if (!helper || !VideoSR_config) return;
    const spec = helper.MODES[VideoSR_config.mode] || helper.MODES.off;
    const isEnabled = VideoSR_config.mode !== "off";

    const switchEl = document.getElementById("vtoolbar-videosr-switch");
    const iconEl = document.getElementById("vtoolbar-videosr-icon");
    const badgeEl = document.getElementById("vtoolbar-videosr-badge");
    if (switchEl) {
        switchEl.classList.toggle("is-on", isEnabled);
        switchEl.setAttribute("aria-checked", isEnabled ? "true" : "false");
    }
    if (iconEl) iconEl.classList.toggle("is-on", isEnabled);
    if (badgeEl) {
        badgeEl.textContent = isEnabled ? spec.shortName : "";
        badgeEl.classList.toggle("is-visible", isEnabled);
    }

    const panel = document.getElementById("ex-videosr-panel");
    if (!panel) return;
    panel.querySelectorAll(".videosr__preset").forEach((btn) => {
        btn.classList.toggle("is-selected", btn.dataset.mode === VideoSR_config.mode);
    });
    const sharpInput = document.getElementById("ex-videosr-sharp");
    const sharpVal = document.getElementById("ex-videosr-sharp-val");
    if (sharpInput) sharpInput.value = String(VideoSR_config.sharpness);
    if (sharpVal) sharpVal.textContent = `${VideoSR_config.sharpness}%`;
    const splitInput = document.getElementById("ex-videosr-split");
    if (splitInput) splitInput.checked = Boolean(VideoSR_config.splitCompare);
    VideoSR_updateStatusLine();
}

function VideoSR_bindEvents() {
    const helper = VideoSR_helper();
    const switchEl = document.getElementById("vtoolbar-videosr-switch");
    if (switchEl && helper) {
        switchEl.addEventListener("click", (e) => {
            e.stopPropagation();
            const next = helper.toggleConfig(VideoSR_config);
            const label = helper.MODES[next.mode]?.name || next.mode;
            VideoSR_saveAndApply(next, next.mode === "off"
                ? "【超分锐化】已切回原画直出"
                : `【超分锐化】已开启：${label}`);
        });
    }

    const panel = document.getElementById("ex-videosr-panel");
    if (!panel || !helper) return;

    panel.addEventListener("click", (e) => {
        e.stopPropagation();
        const btn = e.target.closest(".videosr__preset");
        if (btn && btn.dataset.mode) {
            const next = helper.selectMode(VideoSR_config, btn.dataset.mode);
            const label = helper.MODES[next.mode]?.name || next.mode;
            VideoSR_saveAndApply(next, next.mode === "off"
                ? "【超分锐化】已切回原画直出"
                : `【超分锐化】已切换：${label}`);
        }
    });

    const sharpInput = document.getElementById("ex-videosr-sharp");
    if (sharpInput) {
        sharpInput.addEventListener("input", (e) => {
            e.stopPropagation();
            VideoSR_saveAndApply({ ...VideoSR_config, sharpness: Number(sharpInput.value) });
        });
    }

    const splitInput = document.getElementById("ex-videosr-split");
    if (splitInput) {
        splitInput.addEventListener("change", (e) => {
            e.stopPropagation();
            VideoSR_saveAndApply({ ...VideoSR_config, splitCompare: Boolean(splitInput.checked) });
        });
    }

    const resetBtn = document.getElementById("ex-videosr-reset");
    if (resetBtn) {
        resetBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            VideoSR_saveAndApply({ ...helper.DEFAULT_CONFIG }, "【超分锐化】已恢复默认原画");
        });
    }
}

function VideoSR_getRuntimeState() {
    return {
        config: VideoSR_config ? { ...VideoSR_config } : null,
        hasCanvas: Boolean(VideoSR_canvas && VideoSR_canvas.isConnected),
        hasSplitOverlay: Boolean(VideoSR_splitOverlay && VideoSR_splitOverlay.isConnected && VideoSR_splitOverlay.style.display !== "none"),
        splitPos: VideoSR_config ? VideoSR_config.splitPos : 0.5,
        canvasDisplay: VideoSR_canvas ? VideoSR_canvas.style.display : "none",
        canvasSize: VideoSR_canvas ? [VideoSR_canvas.width, VideoSR_canvas.height] : [0, 0],
        videoSize: VideoSR_video ? [VideoSR_video.videoWidth, VideoSR_video.videoHeight] : [0, 0],
        framesRendered: VideoSR_frameCount,
        avgDrawMs: Number(VideoSR_avgDrawMs.toFixed(3)),
        failedReason: VideoSR_failedReason,
    };
}

function initPkg_VideoTools_VideoSR() {
    const helper = VideoSR_helper();
    if (!helper) return;
    VideoSR_config = helper.readConfig(localStorage);
    VideoSR_insertPanel();
    VideoSR_bindEvents();
    VideoSR_updateUI();
    globalThis.douyuExVideoSRRuntime = {
        getState: VideoSR_getRuntimeState,
        setSplitPos: (pos) => {
            if (!VideoSR_config) return;
            VideoSR_saveAndApply({ ...VideoSR_config, splitCompare: true, splitPos: helper.clampSplitPos(pos) });
        },
    };
    if (VideoSR_config.mode !== "off") {
        VideoSR_apply();
    }
}

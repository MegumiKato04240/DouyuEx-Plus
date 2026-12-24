// 用途：WebGL 实时视频超分与锐化引擎（6657 竞技增强 / AMD CAS / FSR / CS2 通透）、可拖拽分屏对比及精灵球侧边控制面板。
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
let VideoSR_layout = null;
let VideoSR_appliedConfig = null;
let VideoSR_lastFrame = null;
let VideoSR_lastDrawMs = 0;
let VideoSR_avgDrawMs = 0;
let VideoSR_frameCount = 0;
let VideoSR_lastStatusAt = 0;
let VideoSR_failedReason = "";
let VideoSR_textureReady = false;
let VideoSR_forceUpload = false;
let VideoSR_needsDraw = true;
let VideoSR_layoutDirty = true;
let VideoSR_viewportDirty = true;
let VideoSR_contextLost = false;
let VideoSR_uniformsKey = "";
let VideoSR_uploadCount = 0;
let VideoSR_splitRect = null;
let VideoSR_splitHandle = null;
let VideoSR_splitLeftTag = null;
let VideoSR_splitRightTag = null;
let VideoSR_overlayKey = "";
let VideoSR_drawRafId = 0;
let VideoSR_wakeTimer = null;
let VideoSR_observeTimer = null;
let VideoSR_persistTimer = null;
let VideoSR_boundVideo = null;
let VideoSR_videoHandlers = null;
let VideoSR_canvasEventsBound = false;
let VideoSR_docEventsBound = false;
let VideoSR_observedVideo = null;
let VideoSR_watchingTarget = null;
let VideoSR_inArenaLast = false;
let VideoSR_lastLayoutCheckAt = 0;
let VideoSR_arenaActive = false;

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
    return typeof document.querySelector === "function" ? document.querySelector("video") : null;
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
uniform float uDenoise;
uniform float uLocalContrast;
uniform float uSplitPos;
varying vec2 vUv;

float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

// 窗口小于片源时，在一个输出像素内做四象限预滤波，避免细线随采样相位闪烁。
vec3 sampleDisplay(vec2 uv) {
    vec2 scale = uSrcSize / uOutSize;
    if (max(scale.x, scale.y) <= 1.0) return texture2D(uTex, uv).rgb;
    vec2 offset = min(max(scale - 1.0, 0.0) * 0.5, scale * 0.25) * uTexel;
    vec2 other = vec2(offset.x, -offset.y);
    return (texture2D(uTex, uv - offset).rgb + texture2D(uTex, uv + offset).rgb
          + texture2D(uTex, uv - other).rgb + texture2D(uTex, uv + other).rgb) * 0.25;
}

// 只增强亮度细节，避免色度压缩噪声变成彩边。高反差处严格收紧过冲，暗部提高去噪门限。
vec3 sharpenLuma(vec3 center, vec3 detail, vec3 low, vec3 high, float sharp, float gain) {
    float y = luma(center);
    float contrast = luma(high - low);
    float edge = smoothstep(0.16, 0.65, contrast);
    float noise = mix(0.016, 0.006, smoothstep(0.03, 0.25, y));
    float delta = luma(detail);
    float weight = smoothstep(noise, noise * 2.8, abs(delta));
    float boost = delta * gain * sharp * weight * (1.0 - 0.68 * edge);
    float pad = min(0.025, contrast * 0.12) * (1.0 - edge);
    float limited = clamp(boost, luma(low) - y - pad, luma(high) - y + pad);
    return clamp(center + vec3(limited), 0.0, 1.0);
}

// 针对压缩视频流优化的双尺度 AMD CAS（1x 显示像素细节锐化 + 1.8x 去压缩发糊微对比度，带软包络防白边）
vec3 applyCAS(vec2 uv, float sharp) {
    vec2 effSize = min(uSrcSize, max(uOutSize, vec2(1.0)));
    vec2 st = 1.0 / effSize;

    vec3 a = texture2D(uTex, uv + vec2(-st.x, -st.y)).rgb;
    vec3 b = sampleDisplay(uv + vec2(0.0, -st.y));
    vec3 c = texture2D(uTex, uv + vec2(st.x, -st.y)).rgb;
    vec3 d = sampleDisplay(uv + vec2(-st.x, 0.0));
    vec3 e = sampleDisplay(uv);
    vec3 f = sampleDisplay(uv + vec2(st.x, 0.0));
    vec3 g = texture2D(uTex, uv + vec2(-st.x, st.y)).rgb;
    vec3 h = sampleDisplay(uv + vec2(0.0, st.y));
    vec3 i = texture2D(uTex, uv + vec2(st.x, st.y)).rgb;

    // 1. 用邻域亮度范围限制高频增强。
    vec3 mnRGB = min(min(min(d, e), min(f, b)), h);
    vec3 mxRGB = max(max(max(d, e), max(f, b)), h);
    vec3 mnAll = min(mnRGB, min(min(a, c), min(g, i)));
    vec3 mxAll = max(mxRGB, max(max(a, c), max(g, i)));

    // 缩小时降低未预滤波的斜向采样权重。
    float shrink = smoothstep(1.0, 1.8, uSrcSize.x / uOutSize.x);
    vec3 blur1 = mix(b + d + f + h, a + c + g + i, 0.30 * (1.0 - shrink)) * 0.25;
    vec3 detail1 = e - blur1;

    // 2. 中尺度去雾/去压缩模糊（1.85px 半径，把发虚的人物轮廓和地面纹理拉通透）
    vec2 st2 = st * 1.85;
    vec3 b2 = texture2D(uTex, uv + vec2(0.0, -st2.y)).rgb;
    vec3 d2 = texture2D(uTex, uv + vec2(-st2.x, 0.0)).rgb;
    vec3 f2 = texture2D(uTex, uv + vec2(st2.x, 0.0)).rgb;
    vec3 h2 = texture2D(uTex, uv + vec2(0.0, st2.y)).rgb;
    vec3 blur2 = (b2 + d2 + f2 + h2) * 0.25;
    vec3 detail2 = e - blur2;

    return sharpenLuma(e, detail1 + mix(0.30, 0.12, shrink) * detail2, mnAll, mxAll, sharp, 1.8);
}

// 边缘自适应抗振铃 12-tap Lanczos2 重建 + RCAS 鲁棒自适应锐化（FSR 1.0 风格）
// t = 距离平方。在 [0,4] 提取零点后用 7 个切比雪夫节点插值，避免逐采样开方和三角函数。
float lanczos2Squared(float t) {
    float windowWeight = max(0.0, 1.0 - 0.25 * t);
    float p = 0.00000624929134;
    p = p * t - 0.000168990292;
    p = p * t + 0.00237390960;
    p = p * t - 0.0222814220;
    p = p * t + 0.142104523;
    p = p * t - 0.556149646;
    p = p * t + 0.999999269;
    return (1.0 - t) * windowWeight * windowWeight * p;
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

    // 12 个采样点共享四列和四行的距离平方。
    vec4 offsets = vec4(-1.0, 0.0, 1.0, 2.0);
    vec4 dx = (offsets - fp.x) * sx;
    vec4 dy = (offsets - fp.y) * sy;
    vec4 xx = dx * dx;
    vec4 yy = dy * dy;
    vec3 acc = vec3(0.0);
    float wSum = 0.0;

    float w;
    w = lanczos2Squared(xx.y + yy.y); acc += p00 * w; wSum += w;
    w = lanczos2Squared(xx.z + yy.y); acc += p10 * w; wSum += w;
    w = lanczos2Squared(xx.y + yy.z); acc += p01 * w; wSum += w;
    w = lanczos2Squared(xx.z + yy.z); acc += p11 * w; wSum += w;

    w = lanczos2Squared(xx.x + yy.y); acc += p_10 * w; wSum += w;
    w = lanczos2Squared(xx.w + yy.y); acc += p20  * w; wSum += w;
    w = lanczos2Squared(xx.x + yy.z); acc += p_11 * w; wSum += w;
    w = lanczos2Squared(xx.w + yy.z); acc += p21  * w; wSum += w;
    w = lanczos2Squared(xx.y + yy.x); acc += p0_1 * w; wSum += w;
    w = lanczos2Squared(xx.z + yy.x); acc += p1_1 * w; wSum += w;
    w = lanczos2Squared(xx.y + yy.w);  acc += p02  * w; wSum += w;
    w = lanczos2Squared(xx.z + yy.w);  acc += p12  * w; wSum += w;

    return clamp(acc / max(wSum, 1e-5), mn4, mx4);
}

vec3 applyFSR(vec2 uv, float sharp) {
    vec2 effSize = min(uSrcSize, max(uOutSize, vec2(1.0)));
    vec2 st = 1.0 / effSize;
    // 仅放大时重建，原尺寸保留像素中心，缩小时先抗混叠再锐化。
    vec3 e = all(greaterThan(uOutSize, uSrcSize)) ? sampleEASU(uv) : sampleDisplay(uv);
    vec3 b = sampleDisplay(uv + vec2(0.0, -st.y));
    vec3 d = sampleDisplay(uv + vec2(-st.x, 0.0));
    vec3 f = sampleDisplay(uv + vec2(st.x, 0.0));
    vec3 h = sampleDisplay(uv + vec2(0.0, st.y));

    vec3 mnRGB = min(min(min(d, f), min(b, h)), e);
    vec3 mxRGB = max(max(max(d, f), max(b, h)), e);
    vec3 avg4 = (b + d + f + h) * 0.25;
    return sharpenLuma(e, e - avg4, mnRGB, mxRGB, sharp, 1.95);
}

vec3 applyClarityTone(vec3 col, float shadowLift, float vibrance) {
    if (shadowLift > 0.001) {
        float y = luma(col);
        float toe = smoothstep(0.0, 0.09, y) * (1.0 - smoothstep(0.0, 0.42, y)) * shadowLift;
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

// 6657 竞技增强：方向引导斜线抗锯齿 + 暗部边缘保持降噪 + 远点微对比 + HUD/准星防过冲（17 次纹理采样）
vec3 applyEsportsPro(vec2 uv, float sharp) {
    vec2 srcSize = max(uSrcSize, vec2(1.0));
    vec2 outSize = max(uOutSize, vec2(1.0));
    float ratio = max(srcSize.x / outSize.x, srcSize.y / outSize.y);
    float stepScale = ratio > 1.0 ? clamp(ratio, 1.0, 2.0) : 1.0;
    vec2 st = uTexel * stepScale;
    float shrink = smoothstep(1.0, 1.8, ratio);

    // 1) 3x3 邻域（全阶段复用，避免重复采样）
    vec3 c  = texture2D(uTex, uv).rgb;
    vec3 n  = texture2D(uTex, uv + vec2(0.0, -st.y)).rgb;
    vec3 s  = texture2D(uTex, uv + vec2(0.0,  st.y)).rgb;
    vec3 w  = texture2D(uTex, uv + vec2(-st.x, 0.0)).rgb;
    vec3 e  = texture2D(uTex, uv + vec2( st.x, 0.0)).rgb;
    vec3 nw = texture2D(uTex, uv + vec2(-st.x, -st.y)).rgb;
    vec3 ne = texture2D(uTex, uv + vec2( st.x, -st.y)).rgb;
    vec3 sw = texture2D(uTex, uv + vec2(-st.x,  st.y)).rgb;
    vec3 se = texture2D(uTex, uv + vec2( st.x,  st.y)).rgb;

    float yc = luma(c);
    float yn = luma(n), ys = luma(s), yw = luma(w), ye = luma(e);
    float ynw = luma(nw), yne = luma(ne), ysw = luma(sw), yse = luma(se);

    // 2) 结构梯度求切线：沿连续斜边方向滤波，抹平枪管/栏杆/烟雾边缘的阶梯锯齿
    float gx = ((yne + 2.0 * ye + yse) - (ynw + 2.0 * yw + ysw)) * 0.25 / stepScale;
    float gy = ((ysw + 2.0 * ys + yse) - (ynw + 2.0 * yn + yne)) * 0.25 / stepScale;
    float grad2 = gx * gx + gy * gy;
    float gradMag = sqrt(grad2);
    vec2 gDir = vec2(gx, gy) * inversesqrt(grad2 + 1e-7);
    vec2 tangent = vec2(-gDir.y, gDir.x);

    vec2 t1 = tangent * st * 0.85;
    vec2 t2 = tangent * st * 1.9;
    vec3 tA = texture2D(uTex, uv - t1).rgb;
    vec3 tB = texture2D(uTex, uv + t1).rgb;
    vec3 tC = texture2D(uTex, uv - t2).rgb;
    vec3 tD = texture2D(uTex, uv + t2).rgb;
    vec3 along = (tA + tB + tC + tD) * 0.25;
    // FXAA 式切线混合：沿边缘方向插值，限制在 3x3 邻域亮度范围内防过冲
    float lumaRange = max(max(yn, ys), max(yw, ye)) - min(min(yn, ys), min(yw, ye));
    float lineFit = smoothstep(0.035, 0.16, lumaRange);
    float aaMix = lineFit * mix(0.76, 0.46, shrink);

    // 3) 暗部自适应保边降噪（有理权重替代 exp，烟雾/墙面压缩颗粒减少，枪线不伤）
    float sigma = mix(0.030, 0.010, smoothstep(0.02, 0.38, yc));
    float invS2 = 1.0 / (sigma * sigma);
    float dn = yn - yc, ds = ys - yc, dw = yw - yc, de = ye - yc;
    float dnw = ynw - yc, dne = yne - yc, dsw = ysw - yc, dse = yse - yc;
    float wn = 1.0 / (1.0 + dn * dn * invS2);
    float ws = 1.0 / (1.0 + ds * ds * invS2);
    float ww = 1.0 / (1.0 + dw * dw * invS2);
    float we = 1.0 / (1.0 + de * de * invS2);
    float wnw = 0.7 / (1.0 + dnw * dnw * invS2);
    float wne = 0.7 / (1.0 + dne * dne * invS2);
    float wsw = 0.7 / (1.0 + dsw * dsw * invS2);
    float wse = 0.7 / (1.0 + dse * dse * invS2);
    float wSum = 1.0 + wn + ws + ww + we + wnw + wne + wsw + wse;
    vec3 den = (c + n * wn + s * ws + w * ww + e * we + nw * wnw + ne * wne + sw * wsw + se * wse) / max(wSum, 1e-4);
    float flatMask = 1.0 - smoothstep(0.022, 0.08, gradMag);
    float shadowBias = mix(1.1, 0.72, smoothstep(0.05, 0.45, yc));
    float denMix = clamp(uDenoise * flatMask * shadowBias, 0.0, 0.88);

    vec3 work = mix(c, den, denMix);
    work = mix(work, along, aaMix);

    // 4) 远点人物局部微对比：中调拉伸，纯黑与高光白字保护
    vec2 st2 = st * 2.25;
    vec3 oN = texture2D(uTex, uv + vec2(0.0, -st2.y)).rgb;
    vec3 oS = texture2D(uTex, uv + vec2(0.0,  st2.y)).rgb;
    vec3 oW = texture2D(uTex, uv + vec2(-st2.x, 0.0)).rgb;
    vec3 oE = texture2D(uTex, uv + vec2( st2.x, 0.0)).rgb;
    vec3 localMean = (oN + oS + oW + oE + n + s + w + e) * 0.125;
    float yWork = luma(work);
    float midMask = smoothstep(0.025, 0.14, yWork) * (1.0 - smoothstep(0.72, 0.95, yWork));
    float lcDelta = clamp((yWork - luma(localMean)) * uLocalContrast * midMask, -0.055, 0.055);
    work = clamp(work + vec3(lcDelta), 0.0, 1.0);

    // 5) 仅亮度锐化 + 孤立噪点抑制 + 收紧邻域钳位（防准星变粗、比分白边）
    float oppositeMin = min(abs(yn - ys), abs(yw - ye));
    float pointNoise = smoothstep(0.04, 0.14, oppositeMin);
    vec3 crossAvg = (n + s + w + e) * 0.25;
    vec3 diagAvg = (nw + ne + sw + se) * 0.25;
    vec3 blur1 = mix(crossAvg, diagAvg, 0.28 * (1.0 - shrink));
    vec3 mnC = min(c, min(min(n, s), min(w, e)));
    vec3 mxC = max(c, max(max(n, s), max(w, e)));
    float contrast = luma(mxC - mnC);
    yWork = luma(work);
    float detail = yWork - luma(blur1);
    float noiseFloor = mix(0.011, 0.005, smoothstep(0.04, 0.3, yWork));
    float dWeight = smoothstep(noiseFloor, noiseFloor * 3.0, abs(detail)) * (1.0 - 0.62 * pointNoise);
    float boost = detail * sharp * mix(1.65, 1.05, shrink) * dWeight * (1.0 - 0.45 * smoothstep(0.25, 0.7, contrast)) * (1.0 - 0.62 * clamp(aaMix / 0.82, 0.0, 1.0));
    float pad = min(0.014, contrast * 0.06) * (1.0 - smoothstep(0.2, 0.6, contrast));
    float limited = clamp(boost, luma(mnC) - yWork - pad, luma(mxC) - yWork + pad);
    return clamp(work + vec3(limited), 0.0, 1.0);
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
    if (uMode == 3) {
        col = applyEsportsPro(vUv, uSharpness);
    } else if (uMode == 2) {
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
        uDenoise: gl.getUniformLocation(prog, "uDenoise"),
        uLocalContrast: gl.getUniformLocation(prog, "uLocalContrast"),
        uSplitPos: gl.getUniformLocation(prog, "uSplitPos"),
    };
    gl.uniform1i(VideoSR_uniforms.uTex, 0);
    gl.viewport(0, 0, canvas.width || 2, canvas.height || 2);
    VideoSR_textureReady = false;
    VideoSR_uniformsKey = "";
    VideoSR_appliedConfig = null;
}

function VideoSR_syncLayout() {
    const helper = VideoSR_helper();
    if (!helper || !VideoSR_canvas || !VideoSR_video) return false;
    const cw = VideoSR_video.clientWidth || VideoSR_video.parentElement?.clientWidth || 0;
    const ch = VideoSR_video.clientHeight || VideoSR_video.parentElement?.clientHeight || 0;
    const vw = VideoSR_video.videoWidth || 0;
    const vh = VideoSR_video.videoHeight || 0;
    if (!cw || !ch) return false;
    const baseLeft = VideoSR_video.offsetLeft || 0;
    const baseTop = VideoSR_video.offsetTop || 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const prev = VideoSR_layout;
    if (prev && prev.cw === cw && prev.ch === ch && prev.vw === vw && prev.vh === vh
        && prev.baseLeft === baseLeft && prev.baseTop === baseTop && prev.dpr === dpr) return false;
    VideoSR_layout = { cw, ch, vw, vh, baseLeft, baseTop, dpr };
    VideoSR_needsDraw = true;
    VideoSR_layoutDirty = true;

    const rect = helper.computeContainRect({
        containerWidth: cw,
        containerHeight: ch,
        videoWidth: vw,
        videoHeight: vh,
    });
    VideoSR_canvas.style.left = `${baseLeft + rect.left}px`;
    VideoSR_canvas.style.top = `${baseTop + rect.top}px`;
    VideoSR_canvas.style.width = `${rect.width}px`;
    VideoSR_canvas.style.height = `${rect.height}px`;

    const pw = Math.max(2, Math.round(rect.width * dpr));
    const ph = Math.max(2, Math.round(rect.height * dpr));
    if (VideoSR_canvas.width !== pw || VideoSR_canvas.height !== ph) {
        VideoSR_canvas.width = pw;
        VideoSR_canvas.height = ph;
        if (VideoSR_gl) VideoSR_gl.viewport(0, 0, pw, ph);
    }
    VideoSR_syncSplitOverlay(true);
    return true;
}

function VideoSR_requestDraw() {
    VideoSR_needsDraw = true;
    if (VideoSR_drawRafId || typeof requestAnimationFrame !== "function") return;
    VideoSR_drawRafId = requestAnimationFrame(() => {
        VideoSR_drawRafId = 0;
        if (!VideoSR_config || VideoSR_config.mode === "off") return;
        VideoSR_renderOneFrame(false);
    });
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
        VideoSR_splitHandle = handle;
        VideoSR_splitLeftTag = wrap.querySelector("#ex-videosr-tag-left");
        VideoSR_splitRightTag = wrap.querySelector("#ex-videosr-tag-right");
        const updateFromClientX = (clientX) => {
            const helper = VideoSR_helper();
            if (!helper || !VideoSR_config || !VideoSR_splitOverlay) return;
            if (!VideoSR_splitRect && typeof VideoSR_splitOverlay.getBoundingClientRect === "function") {
                VideoSR_splitRect = VideoSR_splitOverlay.getBoundingClientRect();
            }
            const rect = VideoSR_splitRect;
            if (!rect || !rect.width) return;
            const ratio = (clientX - rect.left) / rect.width;
            VideoSR_config = { ...VideoSR_config, splitPos: helper.clampSplitPos(ratio) };
            VideoSR_needsDraw = true;
            VideoSR_syncSplitOverlay(false);
            // 拖分屏只改 uniform 重绘已有纹理，绝不重新上传视频纹理
            VideoSR_requestDraw();
        };
        handle?.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            VideoSR_splitDragging = true;
            VideoSR_splitRect = typeof wrap.getBoundingClientRect === "function" ? wrap.getBoundingClientRect() : null;
            wrap.classList.add("is-dragging");
            try { handle.setPointerCapture(e.pointerId); } catch {}
            updateFromClientX(e.clientX);
        });
        handle?.addEventListener("pointermove", (e) => {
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
            VideoSR_persistNow();
        };
        handle?.addEventListener("pointerup", endDrag);
        handle?.addEventListener("pointercancel", endDrag);
        handle?.addEventListener("click", (e) => e.stopPropagation());
        handle?.addEventListener("dblclick", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const helper = VideoSR_helper();
            if (!helper || !VideoSR_config) return;
            VideoSR_saveAndApply({ ...VideoSR_config, splitPos: helper.DEFAULT_SPLIT_POS });
        });
        VideoSR_splitOverlay = wrap;
        VideoSR_overlayKey = "";
    }
    if (VideoSR_splitOverlay.parentNode !== host) {
        try {
            if (getComputedStyle(host).position === "static") {
                host.style.position = "relative";
            }
        } catch {}
        host.appendChild(VideoSR_splitOverlay);
        VideoSR_overlayKey = "";
    }
    return VideoSR_splitOverlay;
}

function VideoSR_syncSplitOverlay(geometryDirty = false) {
    if (!VideoSR_splitOverlay) return;
    const helper = VideoSR_helper();
    const arenaActive = VideoSR_arenaActive;
    const shouldShow = Boolean(
        helper
        && VideoSR_config
        && VideoSR_config.mode !== "off"
        && VideoSR_config.splitCompare
        && VideoSR_canvas
        && VideoSR_canvas.style.display !== "none"
        && !document.hidden
        && !arenaActive
    );
    if (!shouldShow) {
        if (VideoSR_splitOverlay.style.display !== "none") VideoSR_splitOverlay.style.display = "none";
        VideoSR_splitRect = null;
        return;
    }
    const host = VideoSR_splitOverlay.parentElement;
    if (!host) return;
    if (geometryDirty || VideoSR_splitOverlay.style.display === "none" || !VideoSR_splitRect) {
        if (typeof VideoSR_canvas.getBoundingClientRect === "function" && typeof host.getBoundingClientRect === "function") {
            const hostRect = host.getBoundingClientRect();
            const canvasRect = VideoSR_canvas.getBoundingClientRect();
            if (!canvasRect.width || !canvasRect.height) {
                VideoSR_splitOverlay.style.display = "none";
                return;
            }
            VideoSR_splitOverlay.style.left = `${canvasRect.left - hostRect.left}px`;
            VideoSR_splitOverlay.style.top = `${canvasRect.top - hostRect.top}px`;
            VideoSR_splitOverlay.style.width = `${canvasRect.width}px`;
            VideoSR_splitOverlay.style.height = `${canvasRect.height}px`;
            VideoSR_splitRect = { left: canvasRect.left, top: canvasRect.top, width: canvasRect.width, height: canvasRect.height };
        }
        VideoSR_splitOverlay.style.display = "block";
    }

    const splitPos = helper.clampSplitPos(VideoSR_config.splitPos);
    const key = `${splitPos}|${VideoSR_config.mode}`;
    if (key === VideoSR_overlayKey) return;
    VideoSR_overlayKey = key;
    const pct = (splitPos * 100).toFixed(2);
    if (VideoSR_splitHandle) {
        VideoSR_splitHandle.style.left = `${pct}%`;
        VideoSR_splitHandle.setAttribute("aria-valuenow", String(Math.round(splitPos * 100)));
    }
    if (VideoSR_splitLeftTag) {
        const spec = helper.MODES[VideoSR_config.mode] || helper.MODES.cas;
        VideoSR_splitLeftTag.textContent = spec.shortName;
        VideoSR_splitLeftTag.style.opacity = splitPos < 0.16 ? "0" : "1";
    }
    if (VideoSR_splitRightTag) {
        VideoSR_splitRightTag.style.opacity = splitPos > 0.84 ? "0" : "1";
    }
}

function VideoSR_bindCanvasEvents(canvas) {
    if (VideoSR_canvasEventsBound || !canvas || typeof canvas.addEventListener !== "function") return;
    VideoSR_canvasEventsBound = true;
    canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        VideoSR_contextLost = true;
        VideoSR_textureReady = false;
        VideoSR_cancelLoop();
        if (VideoSR_canvas) VideoSR_canvas.style.display = "none";
        if (VideoSR_splitOverlay) VideoSR_splitOverlay.style.display = "none";
        VideoSR_updateStatusLine();
    });
    canvas.addEventListener("webglcontextrestored", () => {
        VideoSR_contextLost = false;
        VideoSR_textureReady = false;
        VideoSR_uniformsKey = "";
        VideoSR_appliedConfig = null;
        VideoSR_layout = null;
        try {
            VideoSR_initGL(canvas);
            VideoSR_viewportDirty = true;
            if (VideoSR_canvas) VideoSR_canvas.style.display = "none";
            VideoSR_renderOneFrame(true);
            VideoSR_scheduleNext();
            VideoSR_updateUI();
        } catch (err) {
            VideoSR_failedReason = err?.message || "WebGL 上下文恢复失败";
            VideoSR_stop();
            VideoSR_updateUI();
        }
    });
}

function VideoSR_unbindVideoEvents() {
    if (VideoSR_boundVideo && VideoSR_videoHandlers && typeof VideoSR_boundVideo.removeEventListener === "function") {
        for (const [type, fn] of Object.entries(VideoSR_videoHandlers)) {
            try { VideoSR_boundVideo.removeEventListener(type, fn); } catch {}
        }
    }
    VideoSR_boundVideo = null;
    VideoSR_videoHandlers = null;
}

function VideoSR_bindVideoEvents(video) {
    if (!video || typeof video.addEventListener !== "function") return;
    if (VideoSR_boundVideo === video && VideoSR_videoHandlers) return;
    VideoSR_unbindVideoEvents();
    const handlers = {
        play: () => {
            if (!VideoSR_config || VideoSR_config.mode === "off") return;
            VideoSR_renderOneFrame(false);
            VideoSR_scheduleNext();
        },
        playing: () => {
            if (!VideoSR_config || VideoSR_config.mode === "off") return;
            VideoSR_scheduleNext();
        },
        pause: () => {
            // 暂停时保留增强后的最后一帧，只停帧循环
            VideoSR_renderOneFrame(false);
            VideoSR_cancelLoop();
            VideoSR_updateStatusLine();
        },
        seeking: () => {
            VideoSR_forceUpload = true;
            VideoSR_lastFrame = null;
        },
        seeked: () => {
            VideoSR_forceUpload = true;
            VideoSR_lastFrame = null;
            VideoSR_needsDraw = true;
            VideoSR_renderOneFrame(true);
            VideoSR_scheduleNext();
        },
        loadeddata: () => {
            VideoSR_textureReady = false;
            VideoSR_forceUpload = true;
            VideoSR_lastFrame = null;
            VideoSR_needsDraw = true;
            VideoSR_renderOneFrame(true);
            VideoSR_scheduleNext();
        },
        loadstart: () => {
            VideoSR_textureReady = false;
            VideoSR_lastFrame = null;
            VideoSR_needsDraw = true;
            VideoSR_cancelLoop();
            if (VideoSR_canvas) VideoSR_canvas.style.display = "none";
            if (VideoSR_splitOverlay) VideoSR_splitOverlay.style.display = "none";
        },
        resize: () => {
            VideoSR_layout = null;
            VideoSR_layoutDirty = true;
            VideoSR_needsDraw = true;
            VideoSR_renderOneFrame(true);
        },
    };
    for (const [type, fn] of Object.entries(handlers)) {
        video.addEventListener(type, fn, { passive: true });
    }
    VideoSR_boundVideo = video;
    VideoSR_videoHandlers = handlers;
}

function VideoSR_bindDocumentEvents() {
    if (VideoSR_docEventsBound || typeof document === "undefined" || typeof document.addEventListener !== "function") return;
    VideoSR_docEventsBound = true;
    document.addEventListener("visibilitychange", () => {
        if (!VideoSR_config || VideoSR_config.mode === "off") return;
        if (document.hidden) {
            VideoSR_cancelLoop();
            if (VideoSR_splitOverlay) VideoSR_splitOverlay.style.display = "none";
        } else {
            VideoSR_layoutDirty = true;
            VideoSR_needsDraw = true;
            VideoSR_renderOneFrame(true);
            VideoSR_scheduleNext();
        }
    });
    // 窗口缩放与全屏切换会改变视频盒尺寸：主动标脏，交给 rAF 合并重绘
    const markLayoutDirty = () => {
        if (!VideoSR_config || VideoSR_config.mode === "off") return;
        VideoSR_layoutDirty = true;
        VideoSR_needsDraw = true;
        if (!VideoSR_failedReason && !VideoSR_contextLost) VideoSR_requestDraw();
    };
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
        window.addEventListener("resize", markLayoutDirty, { passive: true });
    }
    document.addEventListener("fullscreenchange", markLayoutDirty);
    document.addEventListener("webkitfullscreenchange", markLayoutDirty);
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
            VideoSR_textureReady = false;
            VideoSR_contextLost = false;
            VideoSR_bindCanvasEvents(c);
        } catch (err) {
            VideoSR_failedReason = err?.message || "WebGL 初始化失败";
            console.warn("[DouyuEx][VideoSR] WebGL 初始化失败:", err);
            VideoSR_canvas = null;
            return false;
        }
    } else if (!VideoSR_gl) {
        try {
            VideoSR_initGL(VideoSR_canvas);
            VideoSR_bindCanvasEvents(VideoSR_canvas);
        } catch (err) {
            VideoSR_failedReason = err?.message || "WebGL 初始化失败";
            return false;
        }
    }
    VideoSR_bindDocumentEvents();
    if (VideoSR_canvas.parentNode !== video.parentNode || VideoSR_canvas.previousSibling !== video) {
        const parent = video.parentNode;
        try {
            if (getComputedStyle(parent).position === "static") {
                parent.style.position = "relative";
            }
        } catch {}
        parent.insertBefore(VideoSR_canvas, video.nextSibling);
    }
    if (VideoSR_video !== video) {
        VideoSR_cancelLoop();
        VideoSR_lastFrame = null;
        VideoSR_textureReady = false;
        VideoSR_forceUpload = true;
        VideoSR_needsDraw = true;
        if (VideoSR_canvas) VideoSR_canvas.style.display = "none";
        VideoSR_video = video;
    }
    VideoSR_bindVideoEvents(video);
    VideoSR_arenaActive = VideoSR_readArenaActive();
    VideoSR_layout = null;
    VideoSR_layoutDirty = true;
    VideoSR_ensureSplitOverlay(video);
    if (typeof ResizeObserver === "function") {
        if (!VideoSR_resizeObserver) {
            VideoSR_resizeObserver = new ResizeObserver(() => {
                VideoSR_layoutDirty = true;
                VideoSR_needsDraw = true;
                if (!VideoSR_failedReason && !VideoSR_contextLost) VideoSR_renderOneFrame(false);
            });
            VideoSR_observedVideo = null;
        }
        if (VideoSR_observedVideo !== video) {
            VideoSR_resizeObserver.disconnect();
            VideoSR_resizeObserver.observe(video);
            if (video.parentElement) VideoSR_resizeObserver.observe(video.parentElement);
            VideoSR_observedVideo = video;
        }
    }
    return true;
}

function VideoSR_cancelLoop() {
    if (VideoSR_vfcId && VideoSR_video && typeof VideoSR_video.cancelVideoFrameCallback === "function") {
        try { VideoSR_video.cancelVideoFrameCallback(VideoSR_vfcId); } catch {}
    }
    VideoSR_vfcId = 0;
    if (VideoSR_rafId) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(VideoSR_rafId);
        VideoSR_rafId = 0;
    }
    if (VideoSR_drawRafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(VideoSR_drawRafId);
        VideoSR_drawRafId = 0;
    }
}

// 场馆状态改为缓存判定：closest()/querySelector 虽不触发强制布局，但每帧重复查 DOM 仍是白开销，
// 由生命周期观察器（200ms）、唤醒定时器与每秒兜底轮询负责刷新。
function VideoSR_readArenaActive() {
    if (typeof VideoSR_video?.closest === "function") return Boolean(VideoSR_video.closest("[data-ex-arena-stage]"));
    return typeof document.querySelector === "function" && Boolean(document.querySelector("[data-ex-arena-stage]"));
}

function VideoSR_isSuspended() {
    return Boolean(document.hidden || VideoSR_arenaActive);
}

function VideoSR_scheduleWake() {
    if (VideoSR_wakeTimer || typeof setTimeout !== "function") return;
    VideoSR_wakeTimer = setTimeout(() => {
        VideoSR_wakeTimer = null;
        if (!VideoSR_config || VideoSR_config.mode === "off" || VideoSR_failedReason || VideoSR_contextLost) return;
        VideoSR_arenaActive = VideoSR_readArenaActive();
        if (VideoSR_isSuspended()) {
            VideoSR_scheduleWake();
            return;
        }
        VideoSR_layoutDirty = true;
        VideoSR_needsDraw = true;
        VideoSR_renderOneFrame(true);
        VideoSR_scheduleNext();
    }, 1200);
}

function VideoSR_renderOneFrame(forceRedraw = false) {
    const helper = VideoSR_helper();
    if (!helper || !VideoSR_config || VideoSR_config.mode === "off") return false;
    if (!VideoSR_gl || !VideoSR_canvas || !VideoSR_video || VideoSR_contextLost || VideoSR_failedReason) return false;

    // 场馆模式开启或页面后台时自动休眠零开销
    if (VideoSR_isSuspended()) {
        if (VideoSR_canvas.style.display !== "none") VideoSR_canvas.style.display = "none";
        if (VideoSR_splitOverlay) VideoSR_splitOverlay.style.display = "none";
        VideoSR_cancelLoop();
        VideoSR_scheduleWake();
        return false;
    }
    if (VideoSR_video.readyState < 2 || !VideoSR_video.videoWidth || !VideoSR_video.videoHeight) {
        return false;
    }

    if (VideoSR_canvas.style.display !== "block") {
        VideoSR_canvas.style.display = "block";
        VideoSR_layout = null;
        VideoSR_layoutDirty = true;
    }
    // clientWidth/offsetLeft 等布局属性会触发强制同步布局：
    // 只在脏标记（ResizeObserver、窗口缩放、全屏切换、视频尺寸变化）或每秒一次兜底轮询时读取，
    // 常规帧直接复用缓存，不再每帧读 DOM。
    const layoutNow = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
    if (!VideoSR_layout || VideoSR_layoutDirty || layoutNow - VideoSR_lastLayoutCheckAt >= 1000) {
        VideoSR_lastLayoutCheckAt = layoutNow;
        VideoSR_arenaActive = VideoSR_readArenaActive();
        VideoSR_syncLayout();
    }
    if (!VideoSR_layout) return false;

    const quality = typeof VideoSR_video.getVideoPlaybackQuality === "function" ? VideoSR_video.getVideoPlaybackQuality() : null;
    const frames = quality?.totalVideoFrames || 0;
    const frameToken = frames > 0 ? `f:${frames}` : `t:${VideoSR_video.currentTime}`;
    const frameChanged = frameToken !== VideoSR_lastFrame;
    const needUpload = !VideoSR_textureReady || VideoSR_forceUpload || frameChanged;
    const configDirty = VideoSR_appliedConfig !== VideoSR_config;

    // 同一视频帧且配置/布局未变：既不重传纹理也不重绘
    if (!needUpload && !forceRedraw && !VideoSR_needsDraw && !VideoSR_layoutDirty && !configDirty) return false;

    const gl = VideoSR_gl;
    const nowFn = () => (typeof performance !== "undefined" ? performance.now() : 0);
    const t0 = nowFn();

    try {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, VideoSR_tex);
        gl.useProgram(VideoSR_prog);
        const u = helper.computeShaderUniforms(VideoSR_config);
        const { vw, vh } = VideoSR_layout;
        const uKey = [
            u.shaderMode, u.sharpness, u.shadowLift, u.vibrance, u.splitPos,
            u.denoise || 0, u.localContrast || 0, vw, vh, VideoSR_canvas.width, VideoSR_canvas.height,
        ].join("|");
        if (uKey !== VideoSR_uniformsKey || configDirty || VideoSR_layoutDirty) {
            gl.uniform2f(VideoSR_uniforms.uSrcSize, vw, vh);
            gl.uniform2f(VideoSR_uniforms.uOutSize, VideoSR_canvas.width, VideoSR_canvas.height);
            gl.uniform2f(VideoSR_uniforms.uTexel, 1 / vw, 1 / vh);
            gl.uniform1i(VideoSR_uniforms.uMode, u.shaderMode);
            gl.uniform1f(VideoSR_uniforms.uSharpness, u.sharpness);
            gl.uniform1f(VideoSR_uniforms.uShadowLift, u.shadowLift);
            gl.uniform1f(VideoSR_uniforms.uVibrance, u.vibrance);
            gl.uniform1f(VideoSR_uniforms.uSplitPos, u.splitPos);
            if (VideoSR_uniforms.uDenoise != null) gl.uniform1f(VideoSR_uniforms.uDenoise, u.denoise || 0);
            if (VideoSR_uniforms.uLocalContrast != null) gl.uniform1f(VideoSR_uniforms.uLocalContrast, u.localContrast || 0);
            VideoSR_uniformsKey = uKey;
        }
        VideoSR_appliedConfig = VideoSR_config;
        if (needUpload) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, VideoSR_video);
            VideoSR_textureReady = true;
            VideoSR_forceUpload = false;
            VideoSR_lastFrame = frameToken;
            VideoSR_uploadCount++;
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        VideoSR_needsDraw = false;
        VideoSR_layoutDirty = false;
        VideoSR_syncSplitOverlay(false);

        const dt = nowFn() - t0;
        VideoSR_lastDrawMs = dt;
        VideoSR_avgDrawMs = VideoSR_frameCount === 0 ? dt : (VideoSR_avgDrawMs * 0.9 + dt * 0.1);
        VideoSR_frameCount++;
        const now = nowFn();
        if (now - VideoSR_lastStatusAt > 900) {
            VideoSR_lastStatusAt = now;
            VideoSR_updateStatusLine();
        }
        return true;
    } catch (err) {
        VideoSR_failedReason = err?.message || "纹理采样受限";
        console.warn("[DouyuEx][VideoSR] 渲染失败已自动退回原画:", err);
        VideoSR_stop();
        VideoSR_updateUI();
        return false;
    }
}
function VideoSR_scheduleNext() {
    if (!VideoSR_config || VideoSR_config.mode === "off" || !VideoSR_video || VideoSR_failedReason || VideoSR_contextLost) {
        VideoSR_cancelLoop();
        return;
    }
    if (VideoSR_isSuspended()) {
        VideoSR_cancelLoop();
        VideoSR_scheduleWake();
        return;
    }
    if (VideoSR_video.paused === true) return;
    VideoSR_cancelLoop();
    const video = VideoSR_video;
    if (typeof video.requestVideoFrameCallback === "function") {
        VideoSR_vfcId = video.requestVideoFrameCallback(() => {
            VideoSR_vfcId = 0;
            if (video !== VideoSR_video) return;
            VideoSR_renderOneFrame(false);
            VideoSR_scheduleNext();
        });
    } else if (typeof requestAnimationFrame === "function") {
        VideoSR_rafId = requestAnimationFrame(() => {
            VideoSR_rafId = 0;
            VideoSR_renderOneFrame(false);
            VideoSR_scheduleNext();
        });
    }
}

function VideoSR_persistNow() {
    if (VideoSR_persistTimer) {
        clearTimeout(VideoSR_persistTimer);
        VideoSR_persistTimer = null;
    }
    const helper = VideoSR_helper();
    if (helper && VideoSR_config) {
        VideoSR_config = helper.writeConfig(localStorage, VideoSR_config);
    }
}

function VideoSR_schedulePersist() {
    if (typeof setTimeout !== "function") return;
    if (VideoSR_persistTimer) clearTimeout(VideoSR_persistTimer);
    VideoSR_persistTimer = setTimeout(() => {
        VideoSR_persistTimer = null;
        VideoSR_persistNow();
    }, 220);
}

function VideoSR_stop() {
    VideoSR_cancelLoop();
    if (VideoSR_wakeTimer && typeof clearTimeout === "function") {
        clearTimeout(VideoSR_wakeTimer);
        VideoSR_wakeTimer = null;
    }
    if (VideoSR_resizeObserver) {
        try { VideoSR_resizeObserver.disconnect(); } catch {}
        VideoSR_observedVideo = null;
    }
    VideoSR_unbindVideoEvents();
    VideoSR_video = null;
    VideoSR_layout = null;
    VideoSR_appliedConfig = null;
    VideoSR_uniformsKey = "";
    VideoSR_lastFrame = null;
    VideoSR_textureReady = false;
    VideoSR_needsDraw = true;
    VideoSR_layoutDirty = true;
    if (VideoSR_canvas) {
        VideoSR_canvas.style.display = "none";
    }
    if (VideoSR_splitOverlay) {
        VideoSR_splitOverlay.style.display = "none";
    }
}

function VideoSR_watchTarget() {
    const videoEl = VideoSR_findVideo();
    return videoEl?.closest?.("#js-player-video-first, #js-player-video, .layout-Player-videoEntity")
        || (typeof document.getElementById === "function" ? (document.getElementById("js-player-video-first") || document.getElementById("js-player-video")) : null)
        || document.body
        || null;
}

function VideoSR_watchVideoLifecycle() {
    if (typeof MutationObserver !== "function") return;
    const target = VideoSR_watchTarget();
    if (!target) return;
    if (VideoSR_observer && VideoSR_watchingTarget === target && target.isConnected !== false) return;
    if (!VideoSR_observer) {
        VideoSR_observer = new MutationObserver(() => {
            if (!VideoSR_config || VideoSR_config.mode === "off") return;
            if (VideoSR_observeTimer || typeof setTimeout !== "function") return;
            VideoSR_observeTimer = setTimeout(() => {
                VideoSR_observeTimer = null;
                if (!VideoSR_config || VideoSR_config.mode === "off") return;
                // 面板或画布被页面重绘移除时自动补回
                if (!document.getElementById("ex-videosr-panel")) {
                    VideoSR_insertPanel();
                    VideoSR_bindEvents();
                    VideoSR_updateUI();
                }
                const cur = VideoSR_findVideo();
                if (cur && cur !== VideoSR_video) {
                    VideoSR_apply();
                    return;
                }
                if (cur && VideoSR_canvas && (VideoSR_canvas.parentNode !== cur.parentNode || VideoSR_canvas.previousSibling !== cur)) {
                    VideoSR_mountCanvas(cur);
                    VideoSR_renderOneFrame(true);
                    VideoSR_scheduleNext();
                }
                const watching = VideoSR_watchingTarget;
                if (watching && watching.isConnected === false) {
                    VideoSR_watchingTarget = null;
                    VideoSR_watchVideoLifecycle();
                }
                // 场馆进出检测：切换休眠/恢复
                VideoSR_arenaActive = VideoSR_readArenaActive();
                const arenaNow = VideoSR_isSuspended();
                if (arenaNow !== VideoSR_inArenaLast) {
                    VideoSR_inArenaLast = arenaNow;
                    if (!arenaNow) {
                        VideoSR_layoutDirty = true;
                        VideoSR_needsDraw = true;
                        VideoSR_renderOneFrame(true);
                        VideoSR_scheduleNext();
                    } else {
                        VideoSR_cancelLoop();
                    }
                }
            }, 200);
        });
    } else {
        try { VideoSR_observer.disconnect(); } catch {}
    }
    VideoSR_watchingTarget = target;
    try { VideoSR_observer.observe(target, { childList: true, subtree: true }); } catch {}
}

function VideoSR_apply() {
    const helper = VideoSR_helper();
    if (!helper || !VideoSR_config) return false;
    VideoSR_failedReason = "";
    if (VideoSR_config.mode === "off") {
        VideoSR_stop();
        VideoSR_updateUI();
        return true;
    }
    VideoSR_watchVideoLifecycle();
    const video = VideoSR_findVideo();
    if (!video) {
        VideoSR_stop();
        VideoSR_updateUI();
        return false;
    }
    if (!VideoSR_mountCanvas(video)) {
        VideoSR_updateUI();
        return false;
    }
    VideoSR_renderOneFrame(true);
    VideoSR_scheduleNext();
    VideoSR_updateUI();
    return !VideoSR_failedReason;
}

function VideoSR_saveAndApply(nextConfig, toastText = "") {
    const helper = VideoSR_helper();
    if (!helper) return false;
    if (VideoSR_persistTimer && typeof clearTimeout === "function") {
        clearTimeout(VideoSR_persistTimer);
        VideoSR_persistTimer = null;
    }
    VideoSR_config = helper.writeConfig(localStorage, nextConfig);
    const ok = VideoSR_apply();
    if (toastText && typeof showMessage === "function") {
        if (ok) {
            showMessage(toastText, "info");
        } else {
            showMessage(`【超分锐化】开启失败：${VideoSR_failedReason || "未检测到可用视频画面"}`, "error");
        }
    }
    return ok;
}

function VideoSR_getPanelHtml() {
    const helper = VideoSR_helper();
    const activeModes = helper.MODE_ORDER.filter((id) => id !== "off");
    const cards = activeModes.map((id) => {
        const m = helper.MODES[id];
        const isHero = m.id === "cs-6657";
        const tag = isHero
            ? '<span class="videosr__preset-tag videosr__preset-tag--hero">6657 核心推荐</span>'
            : (m.id === "cas" ? '<span class="videosr__preset-tag">1080p推荐</span>' : "");
        return `
            <button type="button" class="videosr__preset${isHero ? " videosr__preset--hero" : ""}" data-mode="${m.id}" title="${m.desc}">
                <span class="videosr__preset-head">
                    <span class="videosr__preset-name">${m.name}</span>
                    ${tag}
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
                <span class="videosr__subtitle">6657竞技 · CAS / FSR · 不挡弹幕</span>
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
    if (VideoSR_contextLost) {
        statusEl.textContent = "显卡上下文恢复中（暂显原画）…";
        return;
    }
    if (VideoSR_failedReason) {
        statusEl.textContent = `不可用：${VideoSR_failedReason}`;
        return;
    }
    if (VideoSR_config.mode === "off") {
        statusEl.textContent = "原画直出（零 GPU 占用）";
        return;
    }
    if (VideoSR_isSuspended()) {
        statusEl.textContent = "后台/场馆休眠中（零 GPU）";
        return;
    }
    const spec = helper.MODES[VideoSR_config.mode] || helper.MODES.cas;
    const vw = VideoSR_video?.videoWidth || 0;
    const vh = VideoSR_video?.videoHeight || 0;
    const cw = VideoSR_canvas?.width || 0;
    const ch = VideoSR_canvas?.height || 0;
    const ms = VideoSR_avgDrawMs > 0 ? ` · ${VideoSR_avgDrawMs.toFixed(2)}ms` : "";
    const paused = VideoSR_video?.paused === true ? " · 已暂停保帧" : "";
    statusEl.textContent = vw && cw
        ? `${spec.shortName} · ${vw}×${vh}→${cw}×${ch}${ms}${paused}`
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
    if (sharpInput && document.activeElement !== sharpInput) sharpInput.value = String(VideoSR_config.sharpness);
    if (sharpVal) sharpVal.textContent = `${VideoSR_config.sharpness}%`;
    const splitInput = document.getElementById("ex-videosr-split");
    if (splitInput) splitInput.checked = Boolean(VideoSR_config.splitCompare);
    VideoSR_updateStatusLine();
}

function VideoSR_bindEvents() {
    const helper = VideoSR_helper();
    if (!helper) return;
    const switchEl = document.getElementById("vtoolbar-videosr-switch");
    if (switchEl && switchEl.dataset?.videosrBound !== "1") {
        if (switchEl.dataset) switchEl.dataset.videosrBound = "1";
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
    if (!panel || panel.dataset?.videosrBound === "1") return;
    if (panel.dataset) panel.dataset.videosrBound = "1";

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
            if (!VideoSR_config) return;
            // 滑块拖动只更新 uniform 并重绘已有纹理 + 防抖持久化
            VideoSR_config = { ...VideoSR_config, sharpness: helper.clampSharpness(sharpInput.value) };
            VideoSR_needsDraw = true;
            const sharpVal = document.getElementById("ex-videosr-sharp-val");
            if (sharpVal) sharpVal.textContent = `${VideoSR_config.sharpness}%`;
            VideoSR_renderOneFrame(false);
            VideoSR_schedulePersist();
            VideoSR_updateStatusLine();
        });
        sharpInput.addEventListener("change", () => VideoSR_persistNow());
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
        uploads: VideoSR_uploadCount,
        loopActive: Boolean(VideoSR_rafId || VideoSR_vfcId),
        contextLost: Boolean(VideoSR_contextLost),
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

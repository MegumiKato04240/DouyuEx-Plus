let videoScale = 1;
let VideoZoom_tx = 0;
let VideoZoom_ty = 0;
var VideoZoom_wheelHandler = null;
var VideoZoom_downHandler = null;
var VideoZoom_moveHandler = null;
var VideoZoom_upHandler = null;
var VideoZoom_drag = null;

function VideoZoom_getTargets() {
    const mainVideo = (typeof douyuExMainVideo === "function" ? douyuExMainVideo() : null)
        || (typeof liveVideoNode !== "undefined" && liveVideoNode && liveVideoNode.isConnected ? liveVideoNode : null);
    const domWrap = getValidDom(["#js-player-video-case", ".layout-Player-videoEntity", ".layout-Player-video", "#js-player-video-first", "#js-player-video"]);
    const domVideoWrap = getValidDom([".layout-Player-videoEntity"])
        || (mainVideo && mainVideo.parentElement)
        || getValidDom(["#js-player-video-first", "#js-player-video"]);
    return { domWrap, domVideoWrap };
}

function VideoZoom_reset() {
    const { domVideoWrap } = VideoZoom_getTargets();
    if (domVideoWrap) {
        domVideoWrap.style.transform = "";
        domVideoWrap.style.transformOrigin = "";
        domVideoWrap.style.transition = "";
    }
    videoScale = 1;
    VideoZoom_tx = 0;
    VideoZoom_ty = 0;
    VideoZoom_drag = null;
}

function initPkg_VideoTools_VideoZoom() {
    let { domWrap, domVideoWrap } = VideoZoom_getTargets();

    if (!domWrap || !domVideoWrap) return;
    domVideoWrap.style.transformOrigin = "0 0";
    domVideoWrap.style.transition = "transform 0.1s";

    if (VideoZoom_wheelHandler) window.removeEventListener("wheel", VideoZoom_wheelHandler, true);
    VideoZoom_wheelHandler = (e) => {
        if (!e.ctrlKey) return;
        const targets = VideoZoom_getTargets();
        domWrap = targets.domWrap;
        domVideoWrap = targets.domVideoWrap;
        if (!domWrap || !domVideoWrap) return;
        const r = domWrap.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        domVideoWrap.style.transformOrigin = "0 0";
        let px = e.clientX - r.left;
        let py = e.clientY - r.top;
        let nextScale = videoScale + (e.deltaY < 0 ? 0.1 : -0.1);
        if (nextScale < 0.1) nextScale = 0.1;
        let wx = (px - VideoZoom_tx) / videoScale;
        let wy = (py - VideoZoom_ty) / videoScale;
        VideoZoom_tx = px - wx * nextScale;
        VideoZoom_ty = py - wy * nextScale;
        videoScale = nextScale;
        if (videoScale < 0.1) videoScale = 0.1;
        domVideoWrap.style.transform = `translate(${VideoZoom_tx}px, ${VideoZoom_ty}px) scale(${videoScale})`;
    };
    window.addEventListener("wheel", VideoZoom_wheelHandler, { capture: true, passive: false });

    if (VideoZoom_downHandler) window.removeEventListener("mousedown", VideoZoom_downHandler, true);
    if (VideoZoom_moveHandler) window.removeEventListener("mousemove", VideoZoom_moveHandler, true);
    if (VideoZoom_upHandler) window.removeEventListener("mouseup", VideoZoom_upHandler, true);
    VideoZoom_downHandler = (e) => {
        if (!e.ctrlKey || e.button !== 0) return;
        const targets = VideoZoom_getTargets();
        domWrap = targets.domWrap;
        domVideoWrap = targets.domVideoWrap;
        if (!domWrap || !domVideoWrap) return;
        const r = domWrap.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        e.preventDefault();
        domVideoWrap.style.transition = "none";
        VideoZoom_drag = { x: e.clientX, y: e.clientY, tx: VideoZoom_tx, ty: VideoZoom_ty, el: domVideoWrap };
    };
    window.addEventListener("mousedown", VideoZoom_downHandler, true);

    VideoZoom_moveHandler = (e) => {
        if (!VideoZoom_drag) return;
        VideoZoom_tx = VideoZoom_drag.tx + (e.clientX - VideoZoom_drag.x);
        VideoZoom_ty = VideoZoom_drag.ty + (e.clientY - VideoZoom_drag.y);
        const target = VideoZoom_drag.el && VideoZoom_drag.el.isConnected ? VideoZoom_drag.el : VideoZoom_getTargets().domVideoWrap;
        if (target) target.style.transform = `translate(${VideoZoom_tx}px, ${VideoZoom_ty}px) scale(${videoScale})`;
    };
    VideoZoom_upHandler = () => {
        if (!VideoZoom_drag) return;
        const target = VideoZoom_drag.el && VideoZoom_drag.el.isConnected ? VideoZoom_drag.el : VideoZoom_getTargets().domVideoWrap;
        VideoZoom_drag = null;
        if (target) target.style.transition = "transform 0.1s";
    };
    window.addEventListener("mousemove", VideoZoom_moveHandler, true);
    window.addEventListener("mouseup", VideoZoom_upHandler, true);
}


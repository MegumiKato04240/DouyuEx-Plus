// Local viewing tools: a read-only playback sample and an opt-in status panel.
function douyuExPlaybackSample(video, previous, timestamp) {
    const sample = {
        video: video || null,
        timestamp: Number.isFinite(timestamp) ? timestamp : null,
        source: "",
        currentTime: null,
        width: null,
        height: null,
        totalFrames: null,
        droppedFrames: null,
        fps: null,
        dropPercent: null,
        bufferSeconds: null,
        playing: false,
        status: "等待播放器"
    };
    if (!video) return sample;
    const nonnegative = value => Number.isFinite(value) && value >= 0;
    try {
        sample.source = String(video.currentSrc || video.src || "");
        sample.currentTime = nonnegative(video.currentTime) ? video.currentTime : null;
        sample.width = video.videoWidth > 0 ? video.videoWidth : null;
        sample.height = video.videoHeight > 0 ? video.videoHeight : null;
        sample.playing = !video.paused && !video.ended && !video.seeking && video.readyState >= 2;
        sample.status = video.error ? "播放出错" : video.ended ? "已结束" : video.paused ? "已暂停" :
            video.seeking ? "跳转中" : video.readyState < 3 ? "缓冲中" : "播放中";
    } catch {
        return sample;
    }
    try {
        if (typeof video.getVideoPlaybackQuality === "function") {
            const quality = video.getVideoPlaybackQuality();
            if (nonnegative(quality.totalVideoFrames)) sample.totalFrames = quality.totalVideoFrames;
            if (nonnegative(quality.droppedVideoFrames)) sample.droppedFrames = quality.droppedVideoFrames;
        }
    } catch { /* Some player implementations do not expose playback quality. */ }
    if (sample.totalFrames > 0 && sample.droppedFrames !== null && sample.droppedFrames <= sample.totalFrames) {
        sample.dropPercent = sample.droppedFrames / sample.totalFrames * 100;
    }
    const elapsed = previous && sample.timestamp !== null && previous.timestamp !== null
        ? sample.timestamp - previous.timestamp : 0;
    // The browser counter includes displayed and dropped frames; this is an estimate, not a decoder clock.
    if (previous && previous.video === video && previous.source === sample.source &&
        previous.playing && sample.playing && elapsed >= 250 && elapsed <= 5000 &&
        sample.totalFrames !== null && previous.totalFrames !== null &&
        sample.totalFrames >= previous.totalFrames &&
        (sample.droppedFrames === null || previous.droppedFrames === null || sample.droppedFrames >= previous.droppedFrames)) {
        sample.fps = (sample.totalFrames - previous.totalFrames) / (elapsed / 1000);
    }
    try {
        const ranges = video.buffered;
        if (ranges && Number.isInteger(ranges.length) && sample.currentTime !== null) {
            sample.bufferSeconds = 0;
            for (let i = 0; i < ranges.length; i++) {
                const start = ranges.start(i), end = ranges.end(i);
                if (!nonnegative(start) || !nonnegative(end) || end < start) continue;
                if (sample.currentTime >= start - 0.05 && sample.currentTime <= end + 0.05) {
                    sample.bufferSeconds = Math.max(0, end - sample.currentTime);
                    break;
                }
            }
        }
    } catch {
        sample.bufferSeconds = null;
    }
    return sample;
}

function douyuExCreatePerformancePanel(options) {
    const panel = document.createElement("section");
    panel.id = "ex-viewing-performance-panel";
    panel.setAttribute("aria-label", "播放性能");
    panel.style.cssText = "position:absolute;left:12px;top:12px;z-index:45;box-sizing:border-box;max-width:calc(100% - 24px);padding:10px 12px;color:#f6f6f6;background:rgba(15,18,23,.88);border:1px solid rgba(255,255,255,.18);border-radius:9px;box-shadow:0 3px 14px rgba(0,0,0,.25);font:12px/1.65 system-ui,sans-serif;text-align:left;pointer-events:none;user-select:text";
    panel.hidden = true;
    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:4px;font-weight:600";
    const title = document.createElement("span");
    title.textContent = "DouyuEx · 播放状态";
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "关闭播放性能面板");
    close.title = "关闭播放性能面板";
    close.textContent = "×";
    close.style.cssText = "pointer-events:auto;cursor:pointer;color:inherit;background:transparent;border:0;border-radius:4px;font:20px/1 system-ui,sans-serif;padding:1px 4px";
    header.append(title, close);
    panel.appendChild(header);
    const values = {};
    const labels = {resolution: "分辨率", fps: "帧率（估算）", dropped: "累计掉帧", buffer: "当前缓冲", status: "播放状态"};
    for (const key of Object.keys(labels)) {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;justify-content:space-between;gap:18px;white-space:nowrap";
        const label = document.createElement("span");
        label.style.color = "#c5c9d0";
        label.textContent = labels[key];
        const value = document.createElement("span");
        value.textContent = "—";
        if (key === "fps") row.title = "近一秒浏览器帧计数的变化，包含显示和丢弃帧；不是视频标称帧率。";
        row.append(label, value);
        panel.appendChild(row);
        values[key] = value;
    }
    const note = document.createElement("div");
    note.textContent = "缓冲秒数不代表直播延迟";
    note.style.cssText = "margin-top:4px;font-size:11px;color:#b9bec7";
    panel.appendChild(note);

    let requested = false;
    let destroyed = false;
    let timer = null;
    let previous = null;
    const allowed = () => requested && !destroyed && (!options.enabled || options.enabled());
    const stopTimer = () => {
        if (timer !== null) clearInterval(timer);
        timer = null;
    };
    const sample = () => {
        if (!allowed() || document.hidden) {
            stopTimer();
            panel.hidden = true;
            previous = null;
            return null;
        }
        const host = options.getHost();
        if (!host || typeof host.appendChild !== "function") {
            panel.hidden = true;
            previous = null;
            return null;
        }
        if (panel.parentElement !== host) host.appendChild(panel);
        panel.hidden = false;
        const current = douyuExPlaybackSample(options.getVideo(), previous, performance.now());
        previous = current;
        values.resolution.textContent = current.width && current.height ? `${current.width} × ${current.height}` : "—";
        values.fps.textContent = current.fps === null ? "—" : `${current.fps.toFixed(1)} FPS`;
        values.dropped.textContent = current.droppedFrames === null ? "—" : `${current.droppedFrames}${current.dropPercent === null ? "" : `（${current.dropPercent.toFixed(2)}%）`}`;
        values.buffer.textContent = current.bufferSeconds === null ? "—" : `${current.bufferSeconds.toFixed(1)} 秒`;
        values.status.textContent = current.status;
        return current;
    };
    const reconcile = () => {
        previous = null;
        sample();
        if (allowed() && !document.hidden && timer === null) timer = setInterval(sample, 1000);
    };
    const setVisible = visible => {
        if (destroyed) return;
        requested = !!visible;
        reconcile();
    };
    close.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        setVisible(false);
        if (options.onClose) options.onClose();
    });
    document.addEventListener("visibilitychange", reconcile);
    return {
        sample,
        setVisible,
        destroy() {
            if (destroyed) return;
            requested = false;
            destroyed = true;
            stopTimer();
            document.removeEventListener("visibilitychange", reconcile);
            panel.remove();
            previous = null;
        }
    };
}

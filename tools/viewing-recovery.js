// Local viewing tools: conservative recovery for the ordinary live player.
function douyuExCreatePlaybackRecovery(options) {
    const now = options.now || (() => performance.now());
    const visible = options.isVisible || (() => document.visibilityState !== "hidden");
    const online = options.isOnline || (() => navigator.onLine !== false);
    const stallMs = 12000, cooldownMs = 30000, windowMs = 300000;
    let video = null, removeListeners = () => {}, timer = null, destroyed = false;
    let lastTime = NaN, lastProgressAt = now(), observedPlayback = false;
    let attempts = [], lastAttemptAt = -Infinity, consecutiveAttempts = 0;
    let phase = "soft", pendingAttempt = null, restore = null, blocked = false;
    let status = "waiting", message = "等待主播放器", previousEnabled = false, eligible = false;

    function report(text) {
        message = text;
        try { options.onStatus?.(text); } catch {}
    }
    function resetSample(time = now()) {
        lastTime = video && Number.isFinite(video.currentTime) ? video.currentTime : NaN;
        lastProgressAt = time;
    }
    function captureSettings(target) {
        return { muted: !!target.muted, volume: target.volume, playbackRate: target.playbackRate };
    }
    function restoreSettings(target, time) {
        if (!restore || time > restore.until) { restore = null; return; }
        // Apply mute before volume so a replaced player keeps the user's sound choice.
        const settings = { ...restore.settings };
        try {
            target.muted = settings.muted;
            if (Number.isFinite(settings.volume)) target.volume = settings.volume;
            if (Number.isFinite(settings.playbackRate) && settings.playbackRate > 0) {
                target.playbackRate = settings.playbackRate;
            }
        } catch {}
    }
    function bind(next, time) {
        removeListeners();
        video = next;
        eligible = false;
        const carriedAttempt = !!restore && time <= restore.until;
        observedPlayback = carriedAttempt;
        if (!carriedAttempt) {
            pendingAttempt = null;
            phase = "soft";
            blocked = false;
            consecutiveAttempts = 0;
        }
        resetSample(time);
        if (!video) { removeListeners = () => {}; return; }
        const target = video;
        restoreSettings(target, time);
        const resample = () => resetSample();
        const pause = () => {
            // Treat every pause as intentional; never resume a paused player automatically.
            restore = null;
            pendingAttempt = null;
            resetSample();
        };
        const metadata = () => { restoreSettings(target, now()); resetSample(); };
        const settingsChanged = () => {
            if (restore) restore.settings = captureSettings(target);
        };
        const listeners = [
            ["pause", pause], ["play", resample], ["seeking", resample],
            ["seeked", resample], ["loadedmetadata", metadata],
            ["volumechange", settingsChanged], ["ratechange", settingsChanged]
        ];
        for (const [name, handler] of listeners) target.addEventListener(name, handler);
        removeListeners = () => {
            for (const [name, handler] of listeners) target.removeEventListener(name, handler);
        };
    }
    function wait(reason, time) {
        status = reason;
        eligible = false;
        resetSample(time);
    }
    function bufferedTarget(target) {
        // Never seek across a gap or jump out of a deliberate replay in an older range.
        try {
            const ranges = target.buffered;
            for (let i = 0; i < ranges.length; i++) {
                if (target.currentTime >= ranges.start(i) - 0.05 && target.currentTime <= ranges.end(i)) {
                    const end = ranges.end(i) - 0.2;
                    return end - target.currentTime > 1 ? end : null;
                }
            }
        } catch {}
        return null;
    }
    function recover(time) {
        attempts.push(time);
        consecutiveAttempts++;
        lastAttemptAt = time;
        pendingAttempt = { kind: phase, at: time };
        status = "recovering";
        if (phase === "soft") {
            const target = bufferedTarget(video);
            if (target !== null) {
                try { video.currentTime = target; } catch {}
            }
            resetSample(time);
            phase = "reload";
            report("画面持续卡住，正在尝试恢复播放");
            // The player is already in the playing state; this never overrides a pause.
            try {
                const result = video.play();
                if (result?.catch) result.catch(() => {
                    if (!destroyed && pendingAttempt) report("播放恢复未完成，等待画面恢复");
                });
            } catch { report("播放恢复未完成，等待画面恢复"); }
            return;
        }
        const snapshot = captureSettings(video);
        restore = { settings: snapshot, until: time + 15000 };
        report("画面仍未恢复，正在尝试刷新播放器");
        let result = false;
        try { result = options.reloadPlayer?.() ?? false; } catch {}
        // A refresh callback must affirm that it used a reliable native player control.
        if (result !== true) {
            restore = null;
            pendingAttempt = null;
            blocked = true;
            status = "blocked";
            report("没有可用的播放器刷新入口，已停止重试，请手动刷新");
        }
        resetSample(time);
    }
    function tick() {
        if (destroyed) return;
        const time = now();
        let next = null;
        try { next = options.getVideo(); } catch {}
        if (next !== video) bind(next, time);
        if (!video) { wait("waiting", time); return; }
        const enabled = !!options.isEnabled();
        if (!enabled) {
            previousEnabled = false;
            restore = null;
            pendingAttempt = null;
            wait("disabled", time);
            return;
        }
        if (!previousEnabled) {
            previousEnabled = true;
            observedPlayback = false;
            blocked = false;
            phase = "soft";
            consecutiveAttempts = 0;
            resetSample(time);
        }
        if (!visible()) { wait("hidden", time); return; }
        if (!online()) { wait("offline", time); return; }
        if (options.getRoomState() !== "live") { wait("not-live", time); return; }
        if (video.paused || video.ended || !(video.playbackRate > 0)) { wait("paused", time); return; }
        if (video.seeking) { wait("seeking", time); return; }
        if (!Number.isFinite(video.currentTime)) { wait("waiting", time); return; }
        // Background throttling and offline gaps must never count as a visible stall.
        if (!eligible) {
            eligible = true;
            resetSample(time);
            status = observedPlayback ? "observing" : "warming-up";
            return;
        }
        if (!Number.isFinite(lastTime)) { resetSample(time); return; }
        const delta = video.currentTime - lastTime;
        if (delta > 0.04) {
            observedPlayback = true;
            if (pendingAttempt) {
                report("播放画面已恢复");
                pendingAttempt = null;
            }
            consecutiveAttempts = 0;
            blocked = false;
            phase = "soft";
            restore = null;
            status = "playing";
            resetSample(time);
            return;
        }
        if (delta < -0.04) { resetSample(time); status = "seeking"; return; }
        lastTime = video.currentTime;
        if (!observedPlayback) { status = "warming-up"; return; }
        if (time - lastProgressAt < stallMs) { status = blocked ? "blocked" : "observing"; return; }
        if (blocked) { status = "blocked"; return; }
        attempts = attempts.filter(at => time - at < windowMs);
        if (consecutiveAttempts >= 3 || attempts.length >= 3) {
            blocked = true;
            status = "blocked";
            report("自动恢复已达重试上限，请手动刷新播放器");
            return;
        }
        if (time - lastAttemptAt < cooldownMs) { status = "cooldown"; return; }
        recover(time);
    }
    function getState() {
        return {
            status, message, observedPlayback, consecutiveAttempts,
            attemptsInWindow: attempts.filter(at => now() - at < windowMs).length,
            lastAttemptAt: Number.isFinite(lastAttemptAt) ? lastAttemptAt : null,
            recoveryStage: phase, blocked
        };
    }
    function destroy() {
        if (destroyed) return;
        destroyed = true;
        if (timer !== null) clearInterval(timer);
        removeListeners();
        restore = null;
        pendingAttempt = null;
        video = null;
        status = "destroyed";
    }
    if (options.autoStart !== false) timer = setInterval(tick, 1000);
    return { tick, destroy, getState };
}

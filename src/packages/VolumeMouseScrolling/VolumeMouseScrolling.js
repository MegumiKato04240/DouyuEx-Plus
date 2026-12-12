function VolumeMouseScrolling_getElement() {
    return document.querySelector("#js-player-controlbar .volume-07c230")
        || document.querySelector(".volume-07c230")
        || document.querySelector('#js-player-controlbar [class^="volume-"]:not([class^="volume-bar-"])');
}

function initPkg_VolumeMouseScrolling() {
    let attempts = 0;
    const volumeCheckInterval = setInterval(() => {
        if (++attempts > 60) {
            clearInterval(volumeCheckInterval);
            return;
        }
        const volumeElement = VolumeMouseScrolling_getElement();
        const video = document.getElementById("__video2");

        if (volumeElement && video) {
            clearInterval(volumeCheckInterval);
            if (volumeElement.dataset.exWheelBound === "1") return;
            volumeElement.dataset.exWheelBound = "1";

            volumeElement.addEventListener("wheel", function (e) {
                const activeVideo = VolumeMouseScrolling_getCurrentVideo();
                if (!activeVideo) return;
                e.preventDefault();
                e.stopPropagation();
                let currentVol = Number.isFinite(activeVideo.volume) ? activeVideo.volume : 0;
                let nextVol = e.deltaY < 0
                    ? Math.min(Math.round((currentVol + 0.05) * 100) / 100, 1)
                    : Math.max(Math.round((currentVol - 0.05) * 100) / 100, 0);
                VolumeMouseScrolling_Handler(nextVol);
            }, { passive: false, capture: true });

            const bindVideoSync = (targetVideo) => {
                if (!targetVideo || targetVideo.dataset.exVolSyncBound === "1") return;
                targetVideo.dataset.exVolSyncBound = "1";
                targetVideo.addEventListener("volumechange", () => {
                    VolumeMouseScrolling_SyncVolumeUI(targetVideo.muted ? 0 : targetVideo.volume);
                });
            };
            bindVideoSync(video);
            VolumeMouseScrolling_SyncVolumeUI(video.muted ? 0 : video.volume);
        }
    }, 500);
}

function VolumeMouseScrolling_SyncVolumeUI(volume) {
    try {
        const volumeElement = VolumeMouseScrolling_getElement();
        const barRoot = volumeElement?.querySelector('.volume-bar-93f0b0, [class^="volume-bar-"]')
            || document.querySelector('.volume-bar-93f0b0');
        const volume_front = barRoot?.querySelector('.front-99e2aa, [class^="front-"]');
        const volume_point = barRoot?.querySelector('.point-6ef744, [class^="point-"]');
        const volume_tips_text = barRoot?.querySelector('.tips2-9bb064, [class^="tips2-"]');

        const pct = Math.max(0, Math.min(1, Number(volume) || 0));
        if (volume_front) volume_front.style.height = `${pct * 100}px`;
        if (volume_point) volume_point.style.bottom = `${pct * 100 + 7}px`;
        if (volume_tips_text) volume_tips_text.textContent = `音量${Math.round(pct * 100)}%`;

        if (volumeElement) {
            if (pct === 0) {
                volumeElement.classList.add("custom-muted");
                volumeElement.classList.remove("custom-normal");
            } else {
                volumeElement.classList.add("custom-normal");
                volumeElement.classList.remove("custom-muted");
            }
        }
    } catch (e) { }
}

let _volumeSaveTimer = null;

function VolumeMouseScrolling_getCurrentVideo() {
    return document.getElementById("__video2");
}

function VolumeMouseScrolling_Handler(volume) {
    const video = VolumeMouseScrolling_getCurrentVideo();
    if (!video) return;

    const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
    video.muted = (clamped === 0);
    video.volume = clamped;
    VolumeMouseScrolling_SyncVolumeUI(clamped);

    clearTimeout(_volumeSaveTimer);
    _volumeSaveTimer = setTimeout(() => {
        try {
            const keys = ["volume_muted_before_key", "player_storage_volume_h5p_room"];
            keys.forEach(key => {
                let raw = localStorage.getItem(key);
                if (raw) {
                    let data = JSON.parse(raw);
                    data.v = clamped;
                    localStorage.setItem(key, JSON.stringify(data));
                }
            });
        } catch (e) { }
    }, 300);
}
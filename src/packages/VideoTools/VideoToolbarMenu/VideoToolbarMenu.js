let VideoToolbarMenu_isOpen = false;
let VideoToolbarMenu_filterExpanded = false;
let VideoToolbarMenu_audioExpanded = false;
let VideoToolbarMenu_srExpanded = false;
let VideoToolbarMenu_closeTimer = null;

function initPkg_VideoTools_VideoToolbarMenu() {
    VideoToolbarMenu_insertDom();
    VideoToolbarMenu_bindEvents();
}

function VideoToolbarMenu_insertDom() {
    const root = document.createElement("div");
    root.id = "ex-vtoolbar-menu";
    root.className = "vtoolbar-menu";
    root.innerHTML = `
        <button type="button" class="vtoolbar-menu__trigger" title="DouyuEx Ver${curVersion}" aria-expanded="false" aria-haspopup="true">
            ${VideoToolbarMenu_pokeballSvg}
        </button>
        <div class="vtoolbar-menu__dropdown" role="menu" aria-label="DouyuEx Ver${curVersion}">
            <button type="button" class="vtoolbar-menu__item vtoolbar-menu__item--csaudio" id="vtoolbar-menu-csaudio" role="menuitem" aria-expanded="false">
                <span class="vtoolbar-menu__item-icon" id="vtoolbar-csaudio-icon">${VideoToolbarMenu_iconCsAudio}</span>
                <span class="vtoolbar-menu__item-label">CS 赛事音效</span>
                <span class="vtoolbar-menu__badge" id="vtoolbar-csaudio-badge"></span>
                <span class="vtoolbar-menu__switch vtoolbar-menu__switch--interactive" id="vtoolbar-csaudio-switch" role="switch" aria-checked="false" title="一键开关 CS 赛事音效">
                    <span class="vtoolbar-menu__switch-thumb"></span>
                </span>
                ${VideoToolbarMenu_iconChevron}
            </button>
            <button type="button" class="vtoolbar-menu__item vtoolbar-menu__item--videosr" id="vtoolbar-menu-videosr" role="menuitem" aria-expanded="false">
                <span class="vtoolbar-menu__item-icon" id="vtoolbar-videosr-icon">${VideoToolbarMenu_iconVideoSR}</span>
                <span class="vtoolbar-menu__item-label">超分锐化 Beta</span>
                <span class="vtoolbar-menu__badge" id="vtoolbar-videosr-badge"></span>
                <span class="vtoolbar-menu__switch vtoolbar-menu__switch--interactive" id="vtoolbar-videosr-switch" role="switch" aria-checked="false" title="一键开关 WebGL 实时超分锐化">
                    <span class="vtoolbar-menu__switch-thumb"></span>
                </span>
                ${VideoToolbarMenu_iconChevron}
            </button>
            <button type="button" class="vtoolbar-menu__item vtoolbar-menu__item--filter" id="vtoolbar-menu-filter" role="menuitem" aria-expanded="false">
                <span class="vtoolbar-menu__item-icon">${VideoToolbarMenu_iconFilter}</span>
                <span class="vtoolbar-menu__item-label">画面滤镜</span>
                ${VideoToolbarMenu_iconChevron}
            </button>
            <button type="button" class="vtoolbar-menu__item" id="vtoolbar-menu-copy-live" role="menuitem">
                <span class="vtoolbar-menu__item-icon">${VideoToolbarMenu_iconCopyLive}</span>
                <span class="vtoolbar-menu__item-label">复制直播流地址</span>
            </button>
            <button type="button" class="vtoolbar-menu__item" id="vtoolbar-menu-audio-line" role="menuitem">
                <span class="vtoolbar-menu__item-icon vtoolbar-menu__item-icon--compact">${VideoToolbarMenu_iconAudioLine}</span>
                <span class="vtoolbar-menu__item-label">切换音频线路</span>
            </button>
            <button type="button" class="vtoolbar-menu__item" id="vtoolbar-menu-enhanced-pip" role="menuitem">
                <span class="vtoolbar-menu__item-icon">${VideoToolbarMenu_iconEnhancedPip}</span>
                <span class="vtoolbar-menu__item-label">加强版画中画</span>
            </button>
            <div class="vtoolbar-menu__divider" role="separator"></div>
            <button type="button" class="vtoolbar-menu__item" id="vtoolbar-menu-expanel" role="menuitem">
                <span class="vtoolbar-menu__item-icon">${VideoToolbarMenu_pokeballSvg}</span>
                <span class="vtoolbar-menu__item-label">DouyuEx 工具条</span>
            </button>
            <div class="vtoolbar-menu__audio-host" id="ex-vtoolbar-audio-host"></div>
            <div class="vtoolbar-menu__sr-host" id="ex-vtoolbar-sr-host"></div>
        </div>
        <div class="vtoolbar-menu__filter-host" id="ex-vtoolbar-filter-host"></div>
    `;
    const toolbar = getValidDom([".right-e7ea5d", ".right-17e251"]);
    if (toolbar) {
        toolbar.insertBefore(root, toolbar.childNodes[0]);
    }
}

function VideoToolbarMenu_getRoot() {
    return document.getElementById("ex-vtoolbar-menu");
}

function VideoToolbarMenu_isInsideMenu(target) {
    const root = VideoToolbarMenu_getRoot();
    return !!(root && target && root.contains(target));
}

function VideoToolbarMenu_onTriggerEnter() {
    clearTimeout(VideoToolbarMenu_closeTimer);
    VideoToolbarMenu_open();
}

function VideoToolbarMenu_onMenuZoneEnter() {
    clearTimeout(VideoToolbarMenu_closeTimer);
    if (!VideoToolbarMenu_isOpen) {
        VideoToolbarMenu_open();
    }
}

function VideoToolbarMenu_scheduleClose() {
    clearTimeout(VideoToolbarMenu_closeTimer);
    VideoToolbarMenu_closeTimer = setTimeout(() => {
        VideoToolbarMenu_close();
    }, 80);
}

function VideoToolbarMenu_onMenuZoneLeave(e) {
    const related = e.relatedTarget;
    if (VideoToolbarMenu_isInsideMenu(related)) {
        return;
    }
    VideoToolbarMenu_scheduleClose();
}

function VideoToolbarMenu_bindHoverTarget(el, isTrigger) {
    if (!el) {
        return;
    }
    if (isTrigger) {
        el.addEventListener("mouseenter", VideoToolbarMenu_onTriggerEnter);
        el.addEventListener("pointerenter", VideoToolbarMenu_onTriggerEnter);
    } else {
        el.addEventListener("mouseenter", VideoToolbarMenu_onMenuZoneEnter);
        el.addEventListener("pointerenter", VideoToolbarMenu_onMenuZoneEnter);
    }
    el.addEventListener("mouseleave", VideoToolbarMenu_onMenuZoneLeave);
    el.addEventListener("pointerleave", VideoToolbarMenu_onMenuZoneLeave);
}

function VideoToolbarMenu_bindEvents() {
    const root = VideoToolbarMenu_getRoot();
    const trigger = root.querySelector(".vtoolbar-menu__trigger");
    const dropdown = root.querySelector(".vtoolbar-menu__dropdown");
    const filterHost = document.getElementById("ex-vtoolbar-filter-host");
    const audioHost = document.getElementById("ex-vtoolbar-audio-host");
    const srHost = document.getElementById("ex-vtoolbar-sr-host");
    const csAudioBtn = document.getElementById("vtoolbar-menu-csaudio");
    const videoSRBtn = document.getElementById("vtoolbar-menu-videosr");
    const filterBtn = document.getElementById("vtoolbar-menu-filter");
    const copyLiveBtn = document.getElementById("vtoolbar-menu-copy-live");
    const audioLineBtn = document.getElementById("vtoolbar-menu-audio-line");
    const enhancedPipBtn = document.getElementById("vtoolbar-menu-enhanced-pip");
    const expanelBtn = document.getElementById("vtoolbar-menu-expanel");
    Arena_addMenuItem(root);

    VideoToolbarMenu_bindHoverTarget(trigger, true);
    VideoToolbarMenu_bindHoverTarget(dropdown, false);
    VideoToolbarMenu_bindHoverTarget(filterHost, false);
    VideoToolbarMenu_bindHoverTarget(audioHost, false);
    VideoToolbarMenu_bindHoverTarget(srHost, false);
    // Let focused menu buttons activate before the player's page-wide shortcuts.
    for (const type of ["keydown", "keyup"]) {
        root.addEventListener(type, event => {
            if ((event.key === "Enter" || event.key === " ") && event.target.closest("button")) {
                event.stopPropagation();
            }
        });
    }
    trigger.addEventListener("click", () => {
        VideoToolbarMenu_open();
        dropdown.querySelector('[role="menuitem"]')?.focus({preventScroll:true});
    });

    if (csAudioBtn) {
        csAudioBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            VideoToolbarMenu_toggleAudioPanel();
        });
    }

    if (videoSRBtn) {
        videoSRBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            VideoToolbarMenu_toggleSRPanel();
        });
    }

    filterBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        VideoToolbarMenu_toggleFilterPanel();
    });

    copyLiveBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof CopyRealLive_copySelected === "function") {
            CopyRealLive_copySelected();
        }
    });

    audioLineBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof AudioLine_switch === "function") {
            AudioLine_switch();
        }
    });

    enhancedPipBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        VideoToolbarMenu_close();
        if (typeof PictureInPictureControl_launchEnhanced === "function") {
            PictureInPictureControl_launchEnhanced();
        }
    });

    expanelBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof showExPanel === "function") {
            showExPanel();
        }
    });

    document.addEventListener("keydown", VideoToolbarMenu_onKeydown);
}

function VideoToolbarMenu_onKeydown(e) {
    if (e.key === "Escape") {
        const root = VideoToolbarMenu_getRoot();
        if (VideoToolbarMenu_isOpen && root?.contains(document.activeElement)) {
            root.querySelector(".vtoolbar-menu__trigger")?.focus({preventScroll:true});
        }
        VideoToolbarMenu_close();
        VideoToolbarMenu_hideFilterPanel();
        VideoToolbarMenu_hideAudioPanel();
        VideoToolbarMenu_hideSRPanel();
    }
}

function VideoToolbarMenu_open() {
    const root = document.getElementById("ex-vtoolbar-menu");
    if (!root) {
        return;
    }
    VideoToolbarMenu_isOpen = true;
    root.classList.add("is-open");
    const trigger = root.querySelector(".vtoolbar-menu__trigger");
    trigger.setAttribute("aria-expanded", "true");
}

function VideoToolbarMenu_close() {
    const root = document.getElementById("ex-vtoolbar-menu");
    if (!root) {
        return;
    }
    clearTimeout(VideoToolbarMenu_closeTimer);
    VideoToolbarMenu_isOpen = false;
    root.classList.remove("is-open");
    const trigger = root.querySelector(".vtoolbar-menu__trigger");
    trigger.setAttribute("aria-expanded", "false");
    VideoToolbarMenu_hideFilterPanel();
    VideoToolbarMenu_hideAudioPanel();
    VideoToolbarMenu_hideSRPanel();
}

function VideoToolbarMenu_toggleAudioPanel() {
    if (VideoToolbarMenu_audioExpanded) {
        VideoToolbarMenu_hideAudioPanel();
    } else {
        VideoToolbarMenu_showAudioPanel();
    }
}

function VideoToolbarMenu_showAudioPanel() {
    VideoToolbarMenu_hideFilterPanel();
    VideoToolbarMenu_hideSRPanel();
    const host = document.getElementById("ex-vtoolbar-audio-host");
    const audioBtn = document.getElementById("vtoolbar-menu-csaudio");
    if (!host) {
        return;
    }
    VideoToolbarMenu_audioExpanded = true;
    host.classList.add("is-visible");
    if (audioBtn) {
        audioBtn.classList.add("is-active");
        audioBtn.setAttribute("aria-expanded", "true");
    }
}

function VideoToolbarMenu_hideAudioPanel() {
    const host = document.getElementById("ex-vtoolbar-audio-host");
    const audioBtn = document.getElementById("vtoolbar-menu-csaudio");
    VideoToolbarMenu_audioExpanded = false;
    if (host) {
        host.classList.remove("is-visible");
    }
    if (audioBtn) {
        audioBtn.classList.remove("is-active");
        audioBtn.setAttribute("aria-expanded", "false");
    }
}

function VideoToolbarMenu_getAudioHost() {
    return document.getElementById("ex-vtoolbar-audio-host");
}

function VideoToolbarMenu_toggleSRPanel() {
    if (VideoToolbarMenu_srExpanded) {
        VideoToolbarMenu_hideSRPanel();
    } else {
        VideoToolbarMenu_showSRPanel();
    }
}

function VideoToolbarMenu_showSRPanel() {
    VideoToolbarMenu_hideFilterPanel();
    VideoToolbarMenu_hideAudioPanel();
    const host = document.getElementById("ex-vtoolbar-sr-host");
    const srBtn = document.getElementById("vtoolbar-menu-videosr");
    if (!host) {
        return;
    }
    VideoToolbarMenu_srExpanded = true;
    host.classList.add("is-visible");
    if (srBtn) {
        srBtn.classList.add("is-active");
        srBtn.setAttribute("aria-expanded", "true");
    }
}

function VideoToolbarMenu_hideSRPanel() {
    const host = document.getElementById("ex-vtoolbar-sr-host");
    const srBtn = document.getElementById("vtoolbar-menu-videosr");
    VideoToolbarMenu_srExpanded = false;
    if (host) {
        host.classList.remove("is-visible");
    }
    if (srBtn) {
        srBtn.classList.remove("is-active");
        srBtn.setAttribute("aria-expanded", "false");
    }
}

function VideoToolbarMenu_getSRHost() {
    return document.getElementById("ex-vtoolbar-sr-host");
}

function VideoToolbarMenu_toggleFilterPanel() {
    if (VideoToolbarMenu_filterExpanded) {
        VideoToolbarMenu_hideFilterPanel();
    } else {
        VideoToolbarMenu_showFilterPanel();
    }
}

function VideoToolbarMenu_showFilterPanel() {
    VideoToolbarMenu_hideAudioPanel();
    VideoToolbarMenu_hideSRPanel();
    const host = document.getElementById("ex-vtoolbar-filter-host");
    const filterBtn = document.getElementById("vtoolbar-menu-filter");
    if (!host) {
        return;
    }
    VideoToolbarMenu_filterExpanded = true;
    host.classList.add("is-visible");
    if (filterBtn) {
        filterBtn.classList.add("is-active");
        filterBtn.setAttribute("aria-expanded", "true");
    }
    if (typeof Filter_showPanel === "function") {
        Filter_showPanel();
    }
}

function VideoToolbarMenu_hideFilterPanel() {
    const host = document.getElementById("ex-vtoolbar-filter-host");
    const filterBtn = document.getElementById("vtoolbar-menu-filter");
    VideoToolbarMenu_filterExpanded = false;
    if (host) {
        host.classList.remove("is-visible");
    }
    if (filterBtn) {
        filterBtn.classList.remove("is-active");
        filterBtn.setAttribute("aria-expanded", "false");
    }
    if (typeof Filter_hidePanel === "function") {
        Filter_hidePanel();
    }
}

function VideoToolbarMenu_getFilterHost() {
    return document.getElementById("ex-vtoolbar-filter-host");
}

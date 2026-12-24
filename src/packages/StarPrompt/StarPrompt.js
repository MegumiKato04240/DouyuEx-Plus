// 用途：DouyuEx-Plus 自身的「给项目点 Star」提示弹窗——首次使用弹出一次，之后每 7 天提示一次；
// 另在精灵球菜单与 DouyuEx 工具条提供「支持项目」入口，点击可随时手动打开（不改写 7 天提示时间）。
// 只指向本仓库（MegumiKato04240/DouyuEx-Plus），不影响原版 DouyuEx 的任何逻辑。

const STAR_PROMPT_STORAGE_KEY = "Ex_StarPromptState";
const STAR_PROMPT_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
const STAR_PROMPT_REPO_URL = "https://github.com/MegumiKato04240/DouyuEx-Plus";
const STAR_PROMPT_DELAY_MS = 2500;
// 弹窗主视觉表情（WebP 内联，174x192，约 7KB）
const STAR_PROMPT_STICKER = "data:image/webp;base64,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";
// 「支持项目」按钮图标（WebP 内联，60x64，约 2KB）
const STAR_PROMPT_ICON = "data:image/webp;base64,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";
let starPrompt_shown = false;
let starPrompt_initialized = false;

// 时钟被回拨（记录时间大于当前时间）时按“刚提示过”处理，避免每次进房都弹
function starPrompt_normalizeLastShown(value, now) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n > now ? now : n;
}

function starPrompt_shouldShow(state, now) {
    if (state && state.muted === true) return false; // 勾选「不再提醒」后自动提示永久关闭
    const last = starPrompt_normalizeLastShown(state && state.lastShownAt, now);
    if (!last) return true;
    return now - last >= STAR_PROMPT_INTERVAL_MS;
}

function starPrompt_nextState(now) {
    return { lastShownAt: now };
}

// 保留已有字段，只改写「不再提醒」标记
function starPrompt_applyMuted(state, muted) {
    const next = state && typeof state === "object" ? { ...state } : {};
    next.muted = muted === true;
    return next;
}

function starPrompt_setMuted(muted) {
    return starPrompt_writeState(starPrompt_applyMuted(starPrompt_readState(), muted));
}

function starPrompt_readState() {
    try {
        if (typeof GM_getValue === "function") {
            const raw = GM_getValue(STAR_PROMPT_STORAGE_KEY, null);
            if (raw && typeof raw === "object") return raw;
            if (typeof raw === "string" && raw) return JSON.parse(raw);
        }
    } catch (e) {}
    try {
        const raw = localStorage.getItem(STAR_PROMPT_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
}

function starPrompt_writeState(state) {
    let ok = false;
    try {
        if (typeof GM_setValue === "function") {
            GM_setValue(STAR_PROMPT_STORAGE_KEY, state);
            ok = true;
        }
    } catch (e) {}
    try {
        localStorage.setItem(STAR_PROMPT_STORAGE_KEY, JSON.stringify(state));
        ok = true;
    } catch (e) {}
    return ok;
}

function starPrompt_openRepo() {
    const url = STAR_PROMPT_REPO_URL;
    try {
        if (typeof openPage === "function") {
            openPage(url, true);
            return;
        }
    } catch (e) {}
    try {
        if (typeof GM_openInTab === "function") {
            GM_openInTab(url, { active: true });
            return;
        }
    } catch (e) {}
    try {
        window.open(url, "_blank", "noopener");
    } catch (e) {}
}

function starPrompt_buildDialog() {
    const dialog = document.createElement("dialog");
    dialog.id = "ex-star-prompt";
    dialog.className = "ex-star-prompt";
    dialog.setAttribute("aria-labelledby", "ex-star-prompt-title");
    const muted = starPrompt_readState()?.muted === true;
    dialog.innerHTML = `
        <div class="ex-star-prompt__head">
            <img class="ex-star-prompt__sticker" src="${STAR_PROMPT_STICKER}" alt="" aria-hidden="true">
            <h2 id="ex-star-prompt-title">DouyuEx-Plus</h2>
        </div>
        <p class="ex-star-prompt__text">喜欢本项目，有条件的可以给我点点 Star，谢谢 desuwa！</p>
        <a class="ex-star-prompt__repo" id="ex-star-prompt-repo" href="${STAR_PROMPT_REPO_URL}" target="_blank" rel="noopener noreferrer">github.com/MegumiKato04240/DouyuEx-Plus</a>
        <div class="ex-star-prompt__actions">
            <button type="button" class="ex-star-prompt__btn" id="ex-star-prompt-later">知道了</button>
            <button type="button" class="ex-star-prompt__btn ex-star-prompt__btn--primary" id="ex-star-prompt-star">去点 Star</button>
        </div>
        <label class="ex-star-prompt__mute">
            <input type="checkbox" id="ex-star-prompt-mute"${muted ? " checked" : ""}>
            <span>不再提醒</span>
        </label>
        <p class="ex-star-prompt__hint">首次使用提示，之后每 7 天提示一次（可以按支持项目按钮弹出）</p>
    `;
    return dialog;
}

// 挂载弹窗；recordState=true 时记录展示时间（自动提示用），手动打开不记录
function starPrompt_mount(recordState) {
    const host = document.body || document.documentElement;
    if (!host) return false;
    if (document.querySelector("#ex-star-prompt")) return true;

    const dialog = starPrompt_buildDialog();
    const close = () => {
        try {
            if (typeof dialog.close === "function") dialog.close();
        } catch (e) {}
        try {
            dialog.remove();
        } catch (e) {}
    };
    dialog.querySelector("#ex-star-prompt-later").addEventListener("click", close);
    dialog.querySelector("#ex-star-prompt-star").addEventListener("click", () => {
        starPrompt_openRepo();
        close();
    });
    dialog.querySelector("#ex-star-prompt-repo").addEventListener("click", () => {
        setTimeout(close, 0);
    });
    // 勾选立即生效：无论从哪个按钮关闭，都不会再自动提示
    dialog.querySelector("#ex-star-prompt-mute").addEventListener("change", (e) => {
        starPrompt_setMuted(e.target.checked === true);
    });
    dialog.addEventListener("cancel", (e) => {
        e.preventDefault();
        close();
    });
    host.appendChild(dialog);
    try {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
    } catch (e) {
        dialog.setAttribute("open", "");
    }
    try {
        dialog.querySelector("#ex-star-prompt-star").focus({ preventScroll: true });
    } catch (e) {}

    if (recordState) {
        starPrompt_writeState({ ...starPrompt_applyMuted(starPrompt_readState(), false), lastShownAt: Date.now() });
    }
    return true;
}

// 自动提示：首次使用 + 每 7 天；挂载成功才记录时间，避免加载失败白白跳过 7 天
function starPrompt_show() {
    if (starPrompt_shown) return false;
    if (!starPrompt_shouldShow(starPrompt_readState(), Date.now())) return false;
    if (!starPrompt_mount(true)) return false;
    starPrompt_shown = true;
    return true;
}

// 手动打开（「支持项目」按钮）：不受 7 天间隔限制，也不改写提示时间
function starPrompt_open() {
    try {
        return starPrompt_mount(false);
    } catch (e) {
        console.warn("[DouyuEx][StarPrompt] 打开弹窗失败：", e);
        return false;
    }
}

// 在精灵球菜单与 DouyuEx 工具条挂「支持项目」入口（幂等，容器被重绘后自动补回）
function starPrompt_mountButtons() {
    let mountedMenu = false;
    let mountedToolbar = false;

    const menu = document.querySelector("#ex-vtoolbar-menu .vtoolbar-menu__dropdown");
    if (menu) {
        mountedMenu = !!menu.querySelector("[data-ex-star-open]");
        if (!mountedMenu) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "vtoolbar-menu__item";
            button.dataset.exStarOpen = "menu";
            button.setAttribute("role", "menuitem");
            button.innerHTML = `<span class="vtoolbar-menu__item-icon" aria-hidden="true"><img class="ex-star-prompt__icon" src="${STAR_PROMPT_ICON}" alt=""></span><span class="vtoolbar-menu__item-label">支持项目</span>`;
            button.addEventListener("click", (e) => {
                e.stopPropagation();
                if (typeof VideoToolbarMenu_close === "function") VideoToolbarMenu_close();
                starPrompt_open();
            });
            const divider = menu.querySelector(".vtoolbar-menu__divider");
            if (divider && divider.parentNode === menu) menu.insertBefore(button, divider.nextSibling);
            else menu.appendChild(button);
            mountedMenu = true;
        }
    }

    const toolbar = document.querySelector(".ex-panel__wrap");
    if (toolbar) {
        mountedToolbar = !!toolbar.querySelector("[data-ex-star-open]");
        if (!mountedToolbar) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "ex-panel__icon ex-star-prompt__open";
            button.dataset.exStarOpen = "toolbar";
            button.title = "支持项目";
            button.setAttribute("aria-label", "支持项目");
            button.innerHTML = `<img class="ex-star-prompt__icon" src="${STAR_PROMPT_ICON}" alt="">`;
            button.addEventListener("click", (e) => {
                e.stopPropagation();
                if (typeof hideExPanel === "function") hideExPanel();
                starPrompt_open();
            });
            toolbar.appendChild(button);
            mountedToolbar = true;
        }
    }

    return mountedMenu && mountedToolbar;
}

function initPkg_StarPrompt() {
    if (starPrompt_initialized) return;
    starPrompt_initialized = true;
    try {
        starPrompt_mountButtons();
    } catch (e) {}
    let tries = 0;
    const timer = setInterval(() => {
        tries++;
        let done = false;
        try {
            done = starPrompt_mountButtons();
        } catch (e) {}
        if (done || tries >= 90) clearInterval(timer);
    }, 2000);
    setTimeout(() => {
        try {
            starPrompt_show();
        } catch (e) {
            console.warn("[DouyuEx][StarPrompt] 提示弹窗初始化失败：", e);
        }
    }, STAR_PROMPT_DELAY_MS);
}

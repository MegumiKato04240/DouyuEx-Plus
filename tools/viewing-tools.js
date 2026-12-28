/* Local viewing tools. Appended by adapt-upstream-latest.cjs. */
let douyuExViewingTools = null;
let douyuExViewingApplying = false;

function douyuExPersistRefreshSettings(data) {
    if (douyuExViewingApplying) return;
    if (douyuExViewingTools) douyuExViewingTools.captureRefresh(data);
    else localStorage.setItem('ExSave_Refresh', JSON.stringify(data));
}

function douyuExPersistHighestQuality(enabled) {
    if (douyuExViewingTools) douyuExViewingTools.setQuality(enabled);
    else localStorage.setItem('ExSave_HighestVideoQuality', JSON.stringify({isHighestVideoQuality:enabled}));
}

function douyuExStartViewingTools(setMonitorVisible) {
    if (douyuExViewingTools) return;
    let attempts = 0;
    const timer = setInterval(() => {
        if (++attempts > 90) { clearInterval(timer); return; }
        if (!document.querySelector('#refresh-video') || !douyuExMainVideo()) return;
        clearInterval(timer);
        douyuExViewingTools = douyuExCreateViewingTools(setMonitorVisible);
    }, 500);
}

function douyuExCreateViewingTools(setMonitorVisible) {
    const store = douyuExCreateViewingSettings({
        getValue: GM_getValue, setValue: GM_setValue, deleteValue: GM_deleteValue,
        listValues: GM_listValues, storage: localStorage, roomId: () => douyuExCurrentRoomId(),
        danmakuVisible: nativeDanmaku()?.visible
    });
    const sidebarSelector = '#js-player-asideTopSuspension, #js-player-asideMain #js-room-activity, '+
        '#js-room-activity > .ActivityQiyuGift, #js-player-asideMain .layout-Player-effect, '+
        '#js-player-barrage :is(.BarrageBanner, #js-aside-gift-barrage-banner, .GiftEffect-box, '+
        '.AsideEffectPlayerDom, .SvgaConfigEffect, .DiamondsFansSvgaPlayerDom, .SysSign-Ad, .ex_giftAnimation)';
    const decorationSelector = '#js-player-main :is(#ConfigEffectSvgaPlayer, #MMSvgaBaseVideoPlayer, '+
        '#LuckyStarSvgaPlayer, #douyu_room_normal_player_danmuEffect, #js-layout-fixed-banner, '+
        '#js-layout-fixed-buff, #js-layout-fixed-right, #IconCardAdBounds, #js-player-pendant), '+
        '.PELact,.pushTower-wrapper-gf1HG,.PkView-9f6a2c,.MorePk,.RandomPKBar,.LiveRoomLoopVideo,'+
        '.LiveRoomDianzan,.maiMaitView-68e80c,.PkView';
    const danmakuSelector = '#js-player-main [class^="comment-"]:has([class^="danmu-"], [class*=" danmu-"]), '+
        '#js-player-main #douyu_room_normal_player_danmuDom, #js-player-main #douyu_room_normal_player_danmuDom_barrage, '+
        '#js-player-main #douyu_room_normal_player_danmuDom_counter';
    let active = store.getSettings();
    let applying = false;
    let destroyed = false;
    let lastQuality = null;
    let lastRoom = store.getRoomId();
    let roomState = 'unknown';
    let roomStateAt = 0;
    let statusRequest = null;
    let statusMessage = '等待播放状态';
    let dialog = null;
    // A fullscreen host can disappear while the player and its subscriptions live on.
    const subscriptions = [], dialogSubscriptions = [];
    const subscribe = group => (el, type, handler, options) => {
        el.addEventListener(type, handler, options);
        group.push(() => el.removeEventListener(type, handler, options));
    };
    const listen = subscribe(subscriptions);
    const safe = fn => { try { return fn(); } catch (error) { announce(error.message || '设置暂时不可用'); } };
    const hide = (id, selector, yes) => yes ? StyleHook_set(id, selector + '{display:none!important}') : StyleHook_remove(id);
    const host = () => document.querySelector('#js-player-dialog') || document.querySelector('#js-player-main');
    function announce(text) {
        const el = dialog?.isConnected ? dialog.querySelector('#ex-viewing-feedback') : null;
        if (el) el.textContent = text;
        if (!el || !dialog.open) showMessage(text);
    }
    function save(patch) {
        store.setSettings(patch);
        apply();
        render();
    }
    function setGifts(hidden) {
        const trigger = document.querySelector('#refresh-video');
        if (trigger && refresh_Video_getStatus() !== hidden) trigger.click();
    }
    function nativeDanmaku() {
        const off = document.querySelector('#js-player-controlbar i:has(path[d="M7 7l18 18"])');
        const on = off?.previousElementSibling?.querySelector(':scope > i');
        if (!off || !on) return null;
        return {off,on,visible:getComputedStyle(off).display === 'none'};
    }
    function setNativeDanmaku(visible) {
        const control = nativeDanmaku();
        if (control && control.visible !== visible) (visible ? control.off : control.on).click();
    }
    function apply(isInitial = false) {
        if (destroyed) return;
        applying = douyuExViewingApplying = true;
        try {
            active = store.getSettings();
            globalThis.douyuExSeamlessQuality?.rememberRoomAlias?.(localStorage, location.pathname, store.getRoomId());
            syncLegacyDefaults();
            hide('Ex_Style_SidebarAds', sidebarSelector, active.watchMode || active.hideSidebarAds);
            hide('Ex_Style_WatchDecorations', decorationSelector, active.watchMode);
            hide('Ex_Style_ViewingDanmaku', danmakuSelector, !active.danmakuVisible);
            setNativeDanmaku(active.danmakuVisible);
            setGifts(active.watchMode || active.hideGifts);
            setMonitorVisible(active.showMonitor, store.getRoomId);
            performancePanel.setVisible(active.performance);
            if (lastQuality !== active.highestQuality) {
                lastQuality = active.highestQuality;
                try { unsafeWindow.__exQualitySetEnabled?.(active.highestQuality); } catch {}
                if (active.highestQuality) {
                    const protocolHandled = isInitial && Boolean(unsafeWindow.__exQualityActive);
                    if (!protocolHandled) highestVideoQuality();
                }
            }
        } finally { applying = douyuExViewingApplying = false; }
    }
    function syncLegacyDefaults() {
        const quality = document.querySelector('#extool__highestvideoquality');
        if (quality) quality.checked = active.highestQuality;
        if (store.isRoomEnabled()) return;
        GM_setValue('Ex_HideSidebarAds', active.hideSidebarAds);
        let refresh = {};
        try { refresh = JSON.parse(localStorage.getItem('ExSave_Refresh') || '{}'); } catch {}
        if (!refresh || typeof refresh !== 'object' || Array.isArray(refresh)) refresh = {};
        refresh.video = {status:active.hideGifts};
        localStorage.setItem('ExSave_Refresh', JSON.stringify(refresh));
        localStorage.setItem('ExSave_HighestVideoQuality', JSON.stringify({isHighestVideoQuality:active.highestQuality}));
    }
    async function updateRoomState() {
        if (destroyed || statusRequest || document.hidden || navigator.onLine === false || !active.autoRecover) return;
        const id = store.getRoomId();
        if (!id) return;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        statusRequest = controller;
        try {
            const response = await fetch('/swf_api/h5room/' + id, {credentials:'omit', signal:controller.signal});
            if (!response.ok) throw Error('status unavailable');
            const result = await response.json();
            if (destroyed || id !== store.getRoomId()) return;
            const value = String(result?.data?.show_status);
            roomState = result?.error === 0 && value === '1' ? 'live' : value === '2' ? 'offline' : 'unknown';
            roomStateAt = Date.now();
        } catch { roomState = 'unknown'; }
        finally { clearTimeout(timeout); statusRequest = null; }
    }
    function getRoomState() {
        return Date.now() - roomStateAt < 60000 ? roomState : 'unknown';
    }
    function reloadPlayer() {
        // The verified native reload button. Never reload the page or replace the stream URL.
        const node = document.querySelector('#js-player-controlbar g[clip-path*="reload_svg"]');
        const control = node?.closest('i, button');
        if (!control || control.matches('[disabled], [aria-disabled="true"]')) return false;
        control.click();
        return true;
    }
    const performancePanel = douyuExCreatePerformancePanel({
        getVideo: douyuExMainVideo, getHost: host, onClose: () => safe(() => save({performance:false}))
    });
    const recovery = douyuExCreatePlaybackRecovery({
        getVideo: douyuExMainVideo, getRoomState,
        isEnabled: () => active.autoRecover, reloadPlayer,
        onStatus: message => { statusMessage = message; renderStatus(); }
    });
    StyleHook_set('Ex_Style_ViewingTools', ".ex-viewing-open{border:0;border-radius:6px;background:#ffffff12;color:inherit;font:inherit;padding:5px 10px;cursor:pointer;white-space:nowrap}\n");
    function renderStatus() {
        if (!dialog?.isConnected) return;
        dialog.querySelector('#ex-viewing-status').textContent = active.autoRecover ? '自动恢复：' + statusMessage : '自动恢复已关闭';
    }
    function render() {
        if (!dialog?.isConnected) return;
        active = store.getSettings();
        dialog.querySelector('#ex-viewing-scope').textContent = store.isRoomEnabled() ? '当前房间 ' + store.getRoomId() + ' · 独立设置' : '正在使用全局观赛设置';
        dialog.querySelector('#ex-viewing-room').checked = store.isRoomEnabled();
        for (const el of dialog.querySelectorAll('[data-viewing]')) {
            el.checked = active.watchMode && ['hideSidebarAds','hideGifts'].includes(el.dataset.viewing) ? true : active[el.dataset.viewing];
            el.disabled = active.watchMode && ['hideSidebarAds','hideGifts'].includes(el.dataset.viewing);
        }
        renderStatus();
    }
    function removeDialog() {
        dialogSubscriptions.splice(0).forEach(fn => fn());
        dialog?.remove();
        dialog = null;
    }
    function open() {
        if (destroyed) return;
        const parent = document.fullscreenElement || document.body;
        if (!parent) return;
        if (!dialog?.isConnected) {
            removeDialog();
            dialog = createDialog();
        }
        if (dialog.parentElement !== parent) {
            if (dialog.open) dialog.close();
            parent.appendChild(dialog);
        }
        render();
        if (!dialog.open) dialog.showModal();
    }
    function createDialog() {
        const on = subscribe(dialogSubscriptions);
        StyleHook_set('Ex_Style_ViewingDialog', "\n#ex-viewing-dialog{position:fixed;inset:0;margin:auto;width:min(360px,calc(100vw - 32px));max-height:calc(100vh - 40px);box-sizing:border-box;padding:22px;border:1px solid #50545d;border-radius:14px;color:#f4f5f7;background:#20232a;font:14px/1.55 system-ui,sans-serif;overflow:auto;box-shadow:0 16px 60px #0007;z-index:2147483647}\n#ex-viewing-dialog::backdrop{background:#0007}\n#ex-viewing-dialog h2{margin:0;font-size:19px;font-weight:650;color:inherit}\n#ex-viewing-dialog .ex-viewing-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}\n#ex-viewing-dialog p{margin:6px 0 14px;color:#b5bbc7;font-size:12px}\n#ex-viewing-dialog label{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:9px 0;cursor:pointer;color:inherit}\n#ex-viewing-dialog input[type=checkbox]{appearance:auto;width:17px;height:17px;accent-color:#ff851b;cursor:pointer;flex:none}\n#ex-viewing-dialog .ex-viewing-main{font-size:15px;font-weight:600;border-bottom:1px solid #ffffff20;margin-bottom:5px;padding-bottom:14px}\n#ex-viewing-dialog .ex-viewing-group{border-top:1px solid #ffffff20;margin-top:8px;padding-top:8px}\n#ex-viewing-dialog button{border:1px solid #626875;background:#303640;color:#f4f5f7;cursor:pointer;border-radius:6px;padding:7px 11px;font:inherit}\n#ex-viewing-dialog button:hover{background:#424b59}\n#ex-viewing-dialog button:focus-visible,#ex-viewing-dialog input:focus-visible{outline:2px solid #ff9b45;outline-offset:3px}\n#ex-viewing-dialog #ex-viewing-close{border:0;background:transparent;font-size:22px;padding:0 4px;line-height:1.4}\n#ex-viewing-dialog .ex-viewing-actions{display:flex;gap:8px;margin-top:12px}\n#ex-viewing-dialog #ex-viewing-feedback{margin:10px 0 0;min-height:19px;color:#f3bd81;overflow-wrap:anywhere}\n#ex-viewing-dialog [hidden]{display:none!important}\n#ex-viewing-dialog input:disabled{opacity:.45;cursor:default}\n");
        const node = document.createElement('dialog');
        node.id = 'ex-viewing-dialog';
        node.setAttribute('aria-labelledby', 'ex-viewing-title');
        node.innerHTML = "\n<div class=\"ex-viewing-header\"><h2 id=\"ex-viewing-title\">观赛设置</h2><button id=\"ex-viewing-close\" type=\"button\" aria-label=\"关闭观赛设置\">×</button></div>\n<p id=\"ex-viewing-scope\"></p>\n<label class=\"ex-viewing-main\" for=\"ex-viewing-watchMode\">一键观赛模式<input type=\"checkbox\" id=\"ex-viewing-watchMode\" data-viewing=\"watchMode\"></label>\n<p>隐藏礼物、活动挂件和装饰特效，保留视频、弹幕和输入框。关闭后恢复下面的个人选择。</p>\n<label for=\"ex-viewing-hideSidebarAds\">隐藏右侧广告<input type=\"checkbox\" id=\"ex-viewing-hideSidebarAds\" data-viewing=\"hideSidebarAds\"></label>\n<label for=\"ex-viewing-hideGifts\">隐藏礼物栏<input type=\"checkbox\" id=\"ex-viewing-hideGifts\" data-viewing=\"hideGifts\"></label>\n<label for=\"ex-viewing-danmakuVisible\">显示画面弹幕<input type=\"checkbox\" id=\"ex-viewing-danmakuVisible\" data-viewing=\"danmakuVisible\"></label>\n<label for=\"ex-viewing-showMonitor\">显示在线弹幕助手入口<input type=\"checkbox\" id=\"ex-viewing-showMonitor\" data-viewing=\"showMonitor\"></label>\n<label for=\"ex-viewing-highestQuality\">自动选择最高画质<input type=\"checkbox\" id=\"ex-viewing-highestQuality\" data-viewing=\"highestQuality\"></label>\n<div class=\"ex-viewing-group\">\n<label for=\"ex-viewing-autoRecover\">卡顿自动恢复<input type=\"checkbox\" id=\"ex-viewing-autoRecover\" data-viewing=\"autoRecover\"></label>\n<p>持续卡住后尝试恢复；暂停、后台、断网和下播时不触发。</p>\n<label for=\"ex-viewing-performance\">显示播放性能面板<input type=\"checkbox\" id=\"ex-viewing-performance\" data-viewing=\"performance\"></label>\n<p id=\"ex-viewing-status\"></p>\n</div>\n<div class=\"ex-viewing-group\">\n<label for=\"ex-viewing-room\">只为当前直播间记住设置<input type=\"checkbox\" id=\"ex-viewing-room\"></label>\n<p>关闭后使用全局设置；当前房间的个人配置会保留。</p>\n<div class=\"ex-viewing-actions\"><button id=\"ex-viewing-export\" type=\"button\">备份设置</button><button id=\"ex-viewing-import\" type=\"button\">恢复备份</button></div>\n<p>备份观赛及显示设置，可迁移到其他电脑。</p>\n<input id=\"ex-viewing-file\" type=\"file\" accept=\".json,application/json\" hidden>\n<p id=\"ex-viewing-feedback\" role=\"status\" aria-live=\"polite\"></p>\n</div>\n";
        on(node.querySelector('#ex-viewing-close'), 'click', () => node.close());
        on(node, 'click', event => {
            event.stopPropagation();
            if (event.target !== node) return;
            const b = node.getBoundingClientRect();
            if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) node.close();
        });
        on(node, 'keydown', event => event.stopPropagation());
        on(node, 'cancel', event => event.stopPropagation());
        on(node, 'change', event => {
            const key = event.target.dataset.viewing;
            if (key) safe(() => { save({[key]:event.target.checked}); if (key === 'autoRecover') updateRoomState(); });
        });
        on(node.querySelector('#ex-viewing-room'), 'change', event => safe(() => {
            store.setRoomEnabled(event.target.checked);
            apply(); render();
        }));
        on(node.querySelector('#ex-viewing-export'), 'click', () => safe(() => {
            const json = JSON.stringify(store.exportBackup(), null, 2);
            const url = URL.createObjectURL(new Blob([json], {type:'application/json'}));
            const a = document.createElement('a');
            a.href = url; a.download = 'DouyuEx-settings-' + new Date().toISOString().slice(0,10) + '.json';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
            announce('备份已导出');
        }));
        const fileInput = node.querySelector('#ex-viewing-file');
        on(node.querySelector('#ex-viewing-import'), 'click', () => fileInput.click());
        on(fileInput, 'change', async () => {
            const file = fileInput.files?.[0];
            fileInput.value = '';
            if (!file) return;
            if (file.size > 1024 * 1024) { announce('备份文件不能超过 1 MB'); return; }
            try {
                const text = await file.text();
                if (dialog !== node || !node.isConnected) return;
                store.importBackup(store.validateBackup(text));
                apply(); render();
                announce('设置已恢复；其他显示选项刷新页面后生效');
            } catch (error) {
                if (dialog === node && node.isConnected) announce('恢复失败：' + error.message);
            }
        });
        on(document, 'fullscreenchange', () => {
            if (!node.open) return;
            node.close(); open();
        });
        return node;
    }
    listen(document, 'click', event => {
        if (applying || destroyed) return;
        const icon = event.target.closest?.('i');
        const control = nativeDanmaku();
        if (!control || icon !== control.off && icon !== control.on) return;
        setTimeout(() => {
            if (!destroyed) safe(() => save({danmakuVisible:nativeDanmaku()?.visible ?? active.danmakuVisible}));
        }, 50);
    }, true);
    function mountButtons() {
        const menu = document.querySelector('#ex-vtoolbar-menu .vtoolbar-menu__dropdown');
        if (menu && !menu.querySelector('[data-ex-viewing-open]')) {
            const button = document.createElement('button');
            button.type = 'button'; button.className = 'vtoolbar-menu__item';
            button.dataset.exViewingOpen = 'menu'; button.setAttribute('role','menuitem');
            button.innerHTML = '<span class="vtoolbar-menu__item-icon" aria-hidden="true">⚙</span><span class="vtoolbar-menu__item-label">观赛设置</span>';
            button.addEventListener('click', event => { event.stopPropagation(); VideoToolbarMenu_close(); open(); });
            menu.prepend(button);
        }
        const toolbar = document.querySelector('.ex-panel__wrap');
        if (toolbar && !toolbar.querySelector('[data-ex-viewing-open]')) {
            const button = document.createElement('button');
            button.type='button'; button.className='ex-viewing-open';
            button.dataset.exViewingOpen='toolbar'; button.textContent='观赛设置';
            button.addEventListener('click', event => { event.stopPropagation(); hideExPanel(); open(); });
            toolbar.prepend(button);
        }
    }
    GM_registerMenuCommand('DouyuEx 观赛设置', open);
    GM_registerMenuCommand('切换一键观赛模式', () => safe(() => { save({watchMode:!active.watchMode}); showMessage(active.watchMode ? '观赛模式已开启' : '观赛模式已关闭'); }));
    listen(document, 'visibilitychange', () => { if (!document.hidden) updateRoomState(); });
    function maintenance() {
        if (destroyed) return;
        const id = store.getRoomId();
        if (id !== lastRoom) {
            lastRoom = id; roomState='unknown'; roomStateAt=0; lastQuality=null;
            apply(); render(); updateRoomState();
        }
        mountButtons();
        if (dialog?.open && dialog.isConnected) {
            const state = recovery.getState();
            const descriptions = {playing:'正在监测播放',observing:'正在监测播放',paused:'播放器已暂停',hidden:'后台暂停监测',offline:'网络已断开', 'not-live':'等待确认开播状态', 'warming-up':'等待播放进度',disabled:'已关闭'};
            statusMessage = descriptions[state.status] || state.message || statusMessage;
            renderStatus();
        }
    }
    const mountTimer = setInterval(maintenance, 2500);
    const stateTimer = setInterval(updateRoomState, 45000);
    function destroy() {
        if (destroyed) return;
        destroyed=true; clearInterval(mountTimer); clearInterval(stateTimer);
        statusRequest?.abort(); recovery.destroy(); performancePanel.destroy();
        subscriptions.splice(0).forEach(fn => fn());
        if (dialog) StyleHook_remove('Ex_Style_ViewingDialog');
        removeDialog();
    }
    listen(window, 'pagehide', event => { if (!event.persisted) destroy(); });
    mountButtons(); apply(true); updateRoomState();
    function captureRefresh(data) {
        if (applying || destroyed) return;
        const hidden = data.video?.status === true;
        if (hidden !== (active.watchMode || active.hideGifts)) {
            const patch = {hideGifts:hidden};
            if (active.watchMode && !hidden) patch.watchMode = false;
            store.setSettings(patch);
        }
        if (store.isRoomEnabled()) {
            let previous = {};
            try { previous = JSON.parse(localStorage.getItem('ExSave_Refresh') || '{}'); } catch {}
            data.video = {status:previous?.video?.status === true};
        } else data.video = {status:store.getSettings().hideGifts};
        localStorage.setItem('ExSave_Refresh', JSON.stringify(data));
        apply(); render();
    }
    function toggleSidebar() {
        const hidden = !(active.watchMode || active.hideSidebarAds);
        save({hideSidebarAds:hidden, ...(active.watchMode && !hidden ? {watchMode:false} : {})});
        showMessage(hidden ? '右侧去广告：已开启' : '右侧去广告：已关闭');
    }
    return {open, apply, store, recovery, performancePanel, destroy, reloadPlayer, captureRefresh, toggleSidebar, setQuality:enabled => safe(() => save({highestQuality:enabled}))};
}

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = ['viewing-settings.js', 'viewing-tools.js', '../src/packages/Monitor/Monitor.js']
    .map(file => fs.readFileSync(require.resolve('./' + file), 'utf8')).join('\n');

// Keep the actual dialog ids and setting keys; simulate only the DOM used by the tools.
class Element {
    constructor(tag) {
        this.tag = tag;
        this.children = [];
        this.dataset = {};
        this.listeners = new Map();
        this.open = false;
        this.shows = 0;
    }
    setAttribute(name, value) { this[name] = value; }
    set innerHTML(html) {
        for (const [, tag, id, attrs] of html.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"([^>]*)>/g)) {
            const child = new Element(tag);
            child.id = id;
            const key = attrs.match(/data-viewing="([^"]+)"/);
            if (key) child.dataset.viewing = key[1];
            this.appendChild(child);
        }
    }
    get isConnected() { return this.tag === 'body' || !!this.parentElement?.isConnected; }
    appendChild(child) { child.remove(); this.children.push(child); child.parentElement = this; }
    prepend(child) { this.appendChild(child); }
    remove() {
        if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(el => el !== this);
        this.parentElement = null;
    }
    querySelector(selector) {
        for (const el of this.children) {
            if (selector.startsWith('.') && el.className?.split(' ').includes(selector.slice(1))) return el;
            if (selector === '[data-ex-viewing-open]' ? el.dataset.exViewingOpen : '#' + el.id === selector) return el;
            const nested = el.querySelector(selector);
            if (nested) return nested;
        }
        return null;
    }
    querySelectorAll(selector) {
        assert.equal(selector, '[data-viewing]');
        return this.children.filter(el => el.dataset.viewing);
    }
    addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
    emit(type, fields = {}) {
        const event = {target: this, stopPropagation() {}, ...fields};
        return Promise.all([...(this.listeners.get(type) || [])].map(fn => fn(event)));
    }
    click() { return this.emit('click'); }
    showModal() {
        assert.ok(this.isConnected && !this.open);
        this.open = true;
        this.shows++;
    }
    close() { this.open = false; }
}

function fixture(protocolActive = false) {
    const document = new Element('document'), window = new Element('window');
    const menu = new Element('menu'), toolbar = new Element('div'), quality = new Element('input');
    const gm = new Map(), local = new Map(), styles = new Map(), commands = new Map(), timers = new Map();
    const f = {document, window, menu, toolbar, quality, styles, commands, timers, dialogs: [], messages: [],
        room: '101', requests: [], qualityChanges: [], selections: 0, writes: 0, giftsHidden: false};
    local.set('ExSave_HighestVideoQuality', '{"isHighestVideoQuality":true}');
    local.set('ExSave_Refresh', '{"video":{"status":true}}');
    document.body = new Element('body');
    document.createElement = tag => {
        const el = new Element(tag);
        if (tag === 'dialog') f.dialogs.push(el);
        return el;
    };
    document.querySelector = selector => ({
        '#refresh-video': {click() { f.giftsHidden = !f.giftsHidden; }},
        '#extool__highestvideoquality': quality,
        '#ex-vtoolbar-menu .vtoolbar-menu__dropdown': menu,
        '.ex-panel__wrap': toolbar
    })[selector] || document.body.querySelector(selector);
    const context = vm.createContext({
        document, window, navigator: {onLine: true}, location: {pathname: '/101'}, AbortController,
        GM_getValue: (key, fallback) => gm.get(key) ?? fallback,
        GM_setValue(key, value) { if (key === 'Ex_ViewingSettings') f.writes++; gm.set(key, value); },
        GM_deleteValue: key => gm.delete(key), GM_listValues: () => [...gm.keys()],
        GM_registerMenuCommand: (label, fn) => commands.set(label, fn),
        localStorage: {getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value)},
        StyleHook_set: (key, css) => styles.set(key, css), StyleHook_remove: key => styles.delete(key),
        douyuExCurrentRoomId: () => f.room, douyuExMainVideo: () => null,
        douyuExCreatePerformancePanel: options => ({...options, setVisible(value) { f.panel = value; }, destroy() {}}),
        douyuExCreatePlaybackRecovery: options => ({...options, getState: () => ({status: 'playing'}), destroy() {}}),
        refresh_Video_getStatus: () => f.giftsHidden, showMessage: text => f.messages.push(text),
        unsafeWindow: {__exQualityActive: protocolActive, __exQualitySetEnabled: value => f.qualityChanges.push(value)},
        highestVideoQuality: () => f.selections++, VideoToolbarMenu_close() {}, hideExPanel() {},
        setInterval(fn, ms) { timers.set(fn, ms); return fn; }, clearInterval: fn => timers.delete(fn),
        setTimeout() {}, clearTimeout() {},
        async fetch(url) { f.requests.push(url); return {ok: true, json: () => ({error: 0, data: {show_status: 1}})}; }
    });
    f.context = context;
    f.tools = vm.runInContext(source + '\ndouyuExViewingTools = douyuExCreateViewingTools(Monitor_setVisible);', context);
    f.maintain = [...timers.keys()].find(fn => timers.get(fn) === 2500);
    return f;
}

test('未打开时恢复偏好、同步旧入口、切换房间及自愈均不依赖对话框', async () => {
    const f = fixture(), {tools, document} = f;
    assert.equal(f.dialogs.length, 0);
    assert.equal(document.listeners.has('fullscreenchange'), false);
    assert.equal([...f.styles.values()].some(css => css.includes('#ex-viewing-dialog')), false);
    assert.ok([...f.styles.values()].some(css => css.includes('.ex-viewing-open')));
    assert.equal(f.giftsHidden, true);
    assert.equal(f.quality.checked, true);
    assert.equal(f.selections, 1);
    assert.equal(tools.recovery.isEnabled(), true);
    document.emit('fullscreenchange');
    await new Promise(resolve => setTimeout(resolve, 0)); // Let the mocked room request finish in the VM.
    assert.equal(tools.recovery.getRoomState(), 'live');
    tools.recovery.onStatus('正在恢复');
    f.context.douyuExPersistHighestQuality(false);
    f.context.douyuExPersistRefreshSettings({video: {status: false}});
    assert.deepEqual(f.qualityChanges, [true, false]);
    assert.equal(f.giftsHidden, false);
    f.commands.get('切换一键观赛模式')();
    assert.equal(f.giftsHidden, true);
    tools.toggleSidebar();
    assert.equal(tools.store.getSettings().watchMode, false);
    f.room = '202';
    tools.store.setRoomEnabled(true);
    tools.store.setSettings({performance: true, highestQuality: true});
    f.menu.children[0].remove();
    f.maintain();
    assert.equal(f.menu.children.length, 1);
    assert.equal(f.toolbar.children.length, 1);
    assert.equal(f.selections, 2);
    assert.equal(f.panel, true);
    tools.performancePanel.onClose();
    assert.equal(f.panel, false);
    assert.deepEqual(f.requests, ['/swf_api/h5room/101', '/swf_api/h5room/202']);
    tools.setQuality('bad');
    assert.match(f.messages.at(-1), /必须是开关值/);
    assert.equal(f.dialogs.length, 0);
    assert.deepEqual([...f.timers.values()], [2500, 45000]);
    tools.destroy();
    tools.open();
    assert.equal(f.timers.size, 0);
    assert.equal(f.dialogs.length, 0);
});

test('三个入口复用同一对话框，打开时呈现最新状态且每次更改只保存一次', () => {
    const f = fixture(true), {tools} = f;
    assert.equal(f.selections, 0, '初始画质已由协议处理');
    tools.recovery.onStatus('正在恢复');
    f.commands.get('切换一键观赛模式')();
    f.menu.children[0].click();
    const dialog = f.dialogs[0], field = name => dialog.querySelector('#ex-viewing-' + name);
    assert.equal(dialog.open, true);
    assert.ok([...f.styles.values()].some(css => css.includes('#ex-viewing-dialog')));
    assert.equal(dialog.querySelectorAll('[data-viewing]').length, 8);
    assert.equal(field('hideGifts').disabled, true);
    assert.equal(field('status').textContent, '自动恢复：正在恢复');
    f.commands.get('DouyuEx 观赛设置')();
    assert.equal(dialog.shows, 1);
    field('close').click();
    tools.setQuality(false);
    f.toolbar.children[0].click();
    assert.equal(field('highestQuality').checked, false);
    assert.equal(dialog.shows, 2);
    assert.equal(f.dialogs.length, 1);
    const writes = f.writes;
    field('watchMode').checked = false;
    dialog.emit('change', {target: field('watchMode')});
    assert.equal(f.writes, writes + 1);
    assert.equal(field('hideGifts').disabled, false);
    field('room').checked = true;
    field('room').emit('change');
    assert.match(field('scope').textContent, /101.*独立设置/);
    f.maintain();
    assert.match(field('status').textContent, /正在监测播放/);
    field('autoRecover').checked = false;
    dialog.emit('change', {target: field('autoRecover')});
    assert.equal(tools.recovery.isEnabled(), false);
    assert.equal(field('status').textContent, '自动恢复已关闭');
    assert.equal(f.timers.size, 2);
});

test('在线弹幕助手只在开启时挂载，按房间切换且只在点击后打开当前房间', async () => {
    const f = fixture(), opened = [];
    f.context.openPage = url => opened.push(url);
    const icon = () => f.toolbar.querySelector('.ex-monitor');
    f.tools.open();
    const dialog = f.dialogs[0], toggle = dialog.querySelector('#ex-viewing-showMonitor');
    assert.equal(toggle.checked, false);
    assert.equal(icon(), null);
    toggle.checked = true;
    await dialog.emit('change', {target: toggle});
    const first = icon();
    assert.ok(first);
    f.tools.apply();
    assert.equal(f.toolbar.children.length, 2);
    f.room = '202';
    f.maintain();
    assert.deepEqual(opened, []);
    await icon().click();
    assert.deepEqual(opened, ['https://www.douyuex.com/202']);
    f.tools.store.setRoomEnabled(true);
    toggle.checked = false;
    await dialog.emit('change', {target: toggle});
    assert.equal(icon(), null);
    f.room = '101';
    f.maintain();
    assert.ok(icon());
    assert.equal(toggle.checked, true);
    assert.equal(opened.length, 1);
});

test('全屏仅迁移已打开的对话框，移除后按需重建并释放旧监听', () => {
    const f = fixture(), {document, tools} = f;
    const player = new Element('div');
    document.body.appendChild(player);
    document.fullscreenElement = player;
    tools.open();
    const first = f.dialogs[0];
    assert.equal(first.parentElement, player);
    document.fullscreenElement = null;
    document.emit('fullscreenchange');
    assert.equal(first.parentElement, document.body);
    assert.equal(first.open, true);
    first.close();
    document.fullscreenElement = player;
    document.emit('fullscreenchange');
    assert.equal(first.open, false);
    tools.open();
    player.remove();
    document.fullscreenElement = null;
    f.maintain();
    assert.equal(f.dialogs.length, 1);
    tools.open();
    assert.equal(f.dialogs.length, 2);
    const next = f.dialogs[1];
    assert.equal(next.parentElement, document.body);
    assert.equal(next.open, true);
    assert.equal(first.parentElement, null);
    first.emit('change', {target: {dataset: {viewing: 'performance'}, checked: true}});
    assert.equal(f.writes, 0);
    assert.equal(document.listeners.get('fullscreenchange').size, 1);
    const setting = next.querySelector('#ex-viewing-performance');
    setting.checked = true;
    next.emit('change', {target: setting});
    assert.equal(f.writes, 1);
    assert.equal(f.panel, true);
    f.window.emit('pagehide', {persisted: true});
    assert.equal(next.isConnected, true);
    f.window.emit('pagehide', {persisted: false});
    tools.destroy();
    tools.open();
    assert.equal(next.isConnected, false);
    assert.equal([...f.styles.values()].some(css => css.includes('#ex-viewing-dialog')), false);
    assert.equal(document.listeners.get('fullscreenchange').size, 0);
    assert.equal(f.dialogs.length, 2);
    assert.equal(f.timers.size, 0);
});

test('备份恢复重新应用设置，重建或销毁之后忽略旧文件读取结果', async () => {
    const f = fixture(), {tools} = f;
    const backup = tools.store.exportBackup();
    backup.viewing.defaults.highestQuality = false;
    const restore = (dialog, text) => {
        const input = dialog.querySelector('#ex-viewing-file');
        input.files = [{size: 100, text: async () => text}];
        return input.emit('change');
    };
    tools.open();
    const dialog = f.dialogs[0];
    await restore(dialog, JSON.stringify(backup));
    assert.equal(f.quality.checked, false);
    assert.match(dialog.querySelector('#ex-viewing-feedback').textContent, /设置已恢复/);
    backup.viewing.defaults.highestQuality = true;
    const pending = restore(dialog, JSON.stringify(backup));
    dialog.remove();
    tools.open();
    await pending;
    assert.equal(tools.store.getSettings().highestQuality, false);
    const late = restore(f.dialogs[1], JSON.stringify(backup));
    tools.destroy();
    await late;
    assert.equal(tools.store.getSettings().highestQuality, false);
    assert.equal(f.messages.length, 0);
});

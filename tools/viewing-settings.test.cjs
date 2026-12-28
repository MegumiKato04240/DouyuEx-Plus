const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, 'viewing-settings.js'), 'utf8'), context);
const create = vm.runInContext('douyuExCreateViewingSettings', context);
const plain = value => JSON.parse(JSON.stringify(value));

function fixture(roomId = '6979222') {
    const gm = new Map(), local = new Map();
    let failGM = null, failLocal = null;
    const storage = {
        getItem: key => local.has(key) ? local.get(key) : null,
        setItem: (key, value) => {
            local.set(key, String(value));
            if (failLocal === key) { failLocal = null; throw Error('storage write failed'); }
        },
        removeItem: key => local.delete(key)
    };
    const options = {
        getValue: (key, fallback) => gm.has(key) ? gm.get(key) : fallback,
        setValue: (key, value) => {
            gm.set(key, value);
            if (failGM === key) { failGM = null; throw Error('GM write failed'); }
        },
        deleteValue: key => gm.delete(key),
        listValues: () => [...gm.keys()],
        storage, roomId
    };
    return { gm, local, options, make: id => create({ ...options, roomId: id || options.roomId }), failGM: key => { failGM = key; }, failLocal: key => { failLocal = key; } };
}

test('defaults read existing visual preferences without changing legacy settings', () => {
    const env = fixture();
    env.local.set('ExSave_Refresh', JSON.stringify({ video: { status: true } }));
    env.local.set('ExSave_HighestVideoQuality', JSON.stringify({ isHighestVideoQuality: true }));
    env.gm.set('Ex_HideSidebarAds', false);
    const store = env.make();
    assert.deepEqual(plain(store.getSettings()), { watchMode: false, autoRecover: true, performance: false, hideSidebarAds: false, hideGifts: true, highestQuality: true, danmakuVisible: true, showMonitor: false });
    store.setSettings({ performance: true });
    assert.equal(env.local.get('ExSave_Refresh'), '{"video":{"status":true}}');
    assert.equal(env.gm.get('Ex_HideSidebarAds'), false);
});

test('旧版全局、房间配置和备份缺少助手字段时默认隐藏且保留其他选择', () => {
    const env = fixture(), store = env.make();
    store.setSettings({showMonitor: true, performance: true});
    store.setRoomEnabled(true);
    store.setSettings({hideGifts: true});
    assert.equal(store.getSettings().showMonitor, true);
    const backup = plain(store.exportBackup());
    delete backup.viewing.defaults.showMonitor;
    delete backup.viewing.rooms['6979222'].settings.showMonitor;
    env.gm.set('Ex_ViewingSettings', backup.viewing);
    assert.equal(store.getSettings().showMonitor, false);
    assert.equal(store.getSettings().hideGifts, true);
    store.importBackup(backup);
    store.setRoomEnabled(false);
    assert.equal(store.getSettings().performance, true);
    assert.equal(store.getSettings().showMonitor, false);
    assert.throws(() => store.setSettings({showMonitor: 'yes'}), /开关值/);
});

test('room preferences stay isolated and disabling memory restores global preferences', () => {
    const env = fixture(), first = env.make('6979222'), second = env.make('100');
    first.setSettings({ performance: true, highestQuality: true });
    first.setRoomEnabled(true);
    first.setSettings({ performance: false, watchMode: true, highestQuality: false });
    assert.equal(first.getSettings().watchMode, true);
    assert.equal(second.getSettings().watchMode, false);
    assert.equal(second.getSettings().performance, true);
    first.setRoomEnabled(false);
    assert.equal(first.getSettings().performance, true);
    assert.equal(first.getSettings().highestQuality, true);
    first.setSettings({ hideGifts: true });
    assert.equal(second.getSettings().hideGifts, true);
    first.setRoomEnabled(true);
    assert.equal(first.getSettings().performance, false);
    assert.equal(first.getSettings().watchMode, true);
});

test('dynamic real room ID switches effective settings without leaking to global', () => {
    let id = '6979222';
    const env = fixture(() => id), store = env.make();
    store.setRoomEnabled(true);
    store.setSettings({ hideGifts: true });
    id = '123';
    assert.equal(store.getRoomId(), '123');
    assert.equal(store.isRoomEnabled(), false);
    assert.equal(store.getSettings().hideGifts, false);
    id = '6979222';
    assert.equal(store.isRoomEnabled(), true);
    assert.equal(store.getSettings().hideGifts, true);
});

test('rejects invalid room IDs and invalid or unknown preference fields', () => {
    for (const id of ['0', '-1', '', '1.5', '01', '9007199254740992', {}, '__proto__']) assert.throws(() => fixture(id).make(), /房间号/);
    const env = fixture(), store = env.make();
    assert.throws(() => store.setSettings({ autoRecover: 1 }), /开关值/);
    assert.throws(() => store.setSettings({ account: true }), /不支持的字段/);
    assert.throws(() => store.setRoomEnabled('true'), /开关值/);
    assert.equal(env.gm.size, 0);
});

test('backup includes only audited visual settings and excludes accounts and automation', () => {
    const env = fixture(), store = env.make();
    env.gm.set('Ex_accountList', 'secret cookie');
    env.gm.set('Ex_accountListPassport', 'secret passport');
    env.gm.set('ExArenaProfile:123', { name: 'private identity' });
    env.gm.set('Ex_HideSidebarAds', true);
    env.local.set('ExSave_isReply', '{"enable":true}');
    env.local.set('ExSave_isGift', '{"enable":true}');
    env.local.set('ExSave_isRemoveRepeatedDanmaku', '1');
    env.local.set('ExSave_repeatedDanmakuSeconds', '12');
    env.local.set('ExSave_Refresh', '{"video":{"status":true}}');
    const backup = plain(store.exportBackup());
    assert.deepEqual(Object.keys(backup.gmSettings), ['Ex_HideSidebarAds']);
    assert.deepEqual(Object.keys(backup.localStorage).sort(), ['ExSave_Refresh', 'ExSave_isRemoveRepeatedDanmaku', 'ExSave_repeatedDanmakuSeconds'].sort());
    assert.equal(JSON.stringify(backup).includes('secret'), false);
    assert.deepEqual(plain(store.validateBackup(JSON.stringify(backup))), backup);
});

test('import restores global, room and permitted visual settings', () => {
    const from = fixture(), original = from.make();
    original.setRoomEnabled(true);
    original.setSettings({ autoRecover: false, performance: true });
    from.local.set('ExSave_Mode', '{"mode":1}');
    from.gm.set('ExArenaAudienceSound', false);
    const target = fixture(), store = target.make();
    const result = store.importBackup(JSON.stringify(original.exportBackup()));
    assert.deepEqual(plain(result), { localKeys: 1, gmKeys: 2, roomCount: 1 });
    assert.equal(store.getSettings().autoRecover, false);
    assert.equal(store.getSettings().performance, true);
    assert.equal(store.isRoomEnabled(), true);
    assert.equal(target.gm.get('ExArenaAudienceSound'), false);
    assert.equal(target.local.get('ExSave_Mode'), '{"mode":1}');
});

test('malformed, unrelated, secret, unknown and prototype-polluting backups never write', () => {
    const env = fixture(), store = env.make();
    const valid = () => plain(store.exportBackup());
    const invalid = ['not json', '{}', '[]'];
    let data = valid(); data.schemaVersion = 2; invalid.push(data);
    data = valid(); data.application = 'Other'; invalid.push(data);
    data = valid(); data.cookie = 'secret'; invalid.push(data);
    data = valid(); data.gmSettings.Ex_accountList = '{}'; invalid.push(data);
    data = valid(); data.localStorage.ExSave_isReply = '1'; invalid.push(data);
    data = valid(); data.viewing.defaults.autoRecover = 'true'; invalid.push(data);
    data = valid(); data.localStorage.ExSave_PipSet = '{"token":"secret"}'; invalid.push(data);
    data = valid(); data.localStorage.ExSave_Refresh = '{"video":{"status":true,"cookie":"secret"}}'; invalid.push(data);
    data = valid(); data.localStorage.ExSave_Mode = '{"__proto__":{"polluted":true}}'; invalid.push(data);
    invalid.push(JSON.stringify(valid()).replace('"rooms":{}', '"rooms":{"__proto__":{}}'));
    invalid.push(JSON.stringify(valid()).replace('"defaults":{', '"defaults":{"constructor":{},'));
    for (const input of invalid) assert.throws(() => store.importBackup(typeof input === 'string' ? input : JSON.stringify(input)), /观赛设置/);
    assert.equal(env.gm.size, 0);
    assert.equal(env.local.size, 0);
    assert.equal({}.polluted, undefined);
});

test('validates entire backup before any writes and enforces size and room limits', () => {
    const env = fixture(), store = env.make(), data = plain(store.exportBackup());
    data.localStorage.ExSave_Mode = '{"mode":1}';
    data.localStorage.ExSave_repeatedDanmakuSeconds = '301';
    assert.throws(() => store.importBackup(JSON.stringify(data)), /范围/);
    assert.equal(env.local.size, 0);
    assert.throws(() => store.importBackup(' '.repeat(262145)), /过大/);
    const many = plain(store.exportBackup());
    for (let i = 1; i <= 201; i++) many.viewing.rooms[String(i)] = { enabled: true, settings: many.viewing.defaults };
    assert.throws(() => store.importBackup(JSON.stringify(many)), /房间配置过多/);
});

test('GM write failure rolls back local writes and GM keys including the failing write', () => {
    const env = fixture(), store = env.make();
    env.local.set('ExSave_Mode', '{"mode":0}');
    env.gm.set('Ex_HideSidebarAds', true);
    const data = plain(store.exportBackup());
    data.localStorage.ExSave_Mode = '{"mode":1}';
    data.gmSettings.Ex_HideSidebarAds = false;
    data.gmSettings.ExArenaAudienceSound = false;
    data.viewing.defaults.performance = true;
    const beforeGM = new Map(env.gm), beforeLocal = new Map(env.local);
    env.failGM('Ex_ViewingSettings');
    assert.throws(() => store.importBackup(JSON.stringify(data)), /已撤回/);
    assert.deepEqual(env.gm, beforeGM);
    assert.deepEqual(env.local, beforeLocal);
});

test('local write failure rolls back the failing write and earlier writes', () => {
    const env = fixture(), store = env.make();
    env.local.set('ExSave_Mode', '{"mode":0}');
    const data = plain(store.exportBackup());
    data.localStorage.ExSave_Mode = '{"mode":1}';
    data.localStorage.ExSave_isRemoveRepeatedDanmaku = '1';
    const beforeLocal = new Map(env.local);
    env.failLocal('ExSave_isRemoveRepeatedDanmaku');
    assert.throws(() => store.importBackup(JSON.stringify(data)), /已撤回/);
    assert.deepEqual(env.local, beforeLocal);
    assert.equal(env.gm.size, 0);
});

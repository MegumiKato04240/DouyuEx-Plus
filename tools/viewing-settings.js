// Local viewing preferences. Only the explicitly listed visual settings can leave the browser.
function douyuExCreateViewingSettings(options) {
    const key = "Ex_ViewingSettings";
    const application = "DouyuEx-ViewingSettings";
    const requiredFields = ["watchMode", "autoRecover", "performance", "hideSidebarAds", "hideGifts", "highestQuality", "danmakuVisible"];
    const fields = [...requiredFields, "showMonitor"];
    const maxRooms = 200, maxBytes = 262144;
    const own = (value, name) => Object.prototype.hasOwnProperty.call(value, name);
    const copy = value => JSON.parse(JSON.stringify(value));
    const fail = message => { throw new Error("观赛设置：" + message); };
    const getValue = options.getValue, setValue = options.setValue, storage = options.storage;
    if (typeof getValue !== "function" || typeof setValue !== "function" || !storage) fail("存储接口不可用");

    function record(value, allowed, label, required = []) {
        if (!value || typeof value !== "object" || Array.isArray(value)) fail(label + "格式错误");
        const proto = Object.getPrototypeOf(value);
        if (proto !== null && Object.getPrototypeOf(proto) !== null) fail(label + "不是普通对象");
        for (const name of Reflect.ownKeys(value)) {
            if (typeof name !== "string" || !allowed.includes(name) || ["__proto__", "constructor", "prototype"].includes(name)) fail(label + "包含不支持的字段：" + String(name));
            const desc = Object.getOwnPropertyDescriptor(value, name);
            if (!desc || !own(desc, "value")) fail(label + "包含不支持的属性");
        }
        for (const name of required) if (!own(value, name)) fail(label + "缺少字段：" + name);
        return value;
    }

    function boolean(value, label) {
        if (typeof value !== "boolean") fail(label + "必须是开关值");
        return value;
    }

    function room(value) {
        if ((typeof value !== "string" && typeof value !== "number") || !/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) fail("房间号必须是正整数");
        return String(value);
    }
    const getRoomId = () => room(typeof options.roomId === "function" ? options.roomId() : options.roomId);
    getRoomId();

    function preferences(value, partial = false) {
        record(value, fields, "观赛选项", partial ? [] : requiredFields);
        // 兼容旧版全局设置、房间配置和备份，局部更新不覆盖已有选择。
        const result = partial ? {} : {showMonitor: false};
        for (const name of Object.keys(value)) result[name] = boolean(value[name], name);
        return result;
    }

    function state(value) {
        record(value, ["schemaVersion", "defaults", "rooms"], "配置", ["schemaVersion", "defaults", "rooms"]);
        if (value.schemaVersion !== 1) fail("配置版本不受支持");
        record(value.rooms, Object.keys(value.rooms || {}), "房间配置");
        if (Object.keys(value.rooms).length > maxRooms) fail("房间配置过多");
        const rooms = {};
        for (const id of Object.keys(value.rooms)) {
            room(id);
            const entry = record(value.rooms[id], ["enabled", "settings"], "房间配置", ["enabled", "settings"]);
            rooms[id] = { enabled: boolean(entry.enabled, "房间记忆"), settings: preferences(entry.settings) };
        }
        return { schemaVersion: 1, defaults: preferences(value.defaults), rooms };
    }

    function legacyJSON(name) {
        try { return JSON.parse(storage.getItem(name) || "null"); } catch { return null; }
    }
    const initialDefaults = {
        watchMode: false, autoRecover: true, performance: false, showMonitor: false,
        hideSidebarAds: getValue("Ex_HideSidebarAds", true) !== false,
        hideGifts: legacyJSON("ExSave_Refresh")?.video?.status === true,
        highestQuality: legacyJSON("ExSave_HighestVideoQuality")?.isHighestVideoQuality === true,
        danmakuVisible: typeof options.danmakuVisible === 'boolean' ? options.danmakuVisible : true
    };
    const emptyState = () => ({ schemaVersion: 1, defaults: { ...initialDefaults }, rooms: {} });
    function read() {
        const saved = getValue(key, null);
        if (saved === null || saved === undefined) return emptyState();
        try { return state(typeof saved === "string" ? JSON.parse(saved) : saved); } catch { return emptyState(); }
    }
    const save = value => { const clean = state(value); setValue(key, clean); return clean; };
    const isRoomEnabled = () => read().rooms[getRoomId()]?.enabled === true;
    function getSettings() {
        const current = read(), specific = current.rooms[getRoomId()];
        return { ...(specific?.enabled ? specific.settings : current.defaults) };
    }
    function setSettings(patch) {
        const clean = preferences(patch, true), current = read(), id = getRoomId();
        if (current.rooms[id]?.enabled) current.rooms[id].settings = { ...current.rooms[id].settings, ...clean };
        else current.defaults = { ...current.defaults, ...clean };
        save(current);
        return getSettings();
    }
    function setRoomEnabled(enabled) {
        boolean(enabled, "房间记忆");
        const current = read(), id = getRoomId();
        if (!current.rooms[id]) {
            if (!enabled) return getSettings();
            if (Object.keys(current.rooms).length >= maxRooms) fail("房间配置已达上限");
            current.rooms[id] = { enabled, settings: { ...current.defaults } };
        } else current.rooms[id].enabled = enabled;
        save(current);
        return getSettings();
    }

    // These names and shapes were checked against this version of the upstream source.
    // Account lists, native player data and all messaging/gifting/task settings are deliberately absent.
    const gmNames = ["Ex_HideSidebarAds", "Ex_LoadInCurrentPage", "ExArenaAudienceSound"];
    const flagNames = ["ExSave_isRemoveMsgNotice", "ExSave_isRemoveDanmakuBackground", "ExSave_isRemoveDanmakuImage", "ExSave_isRemoveEnterBarrage", "ExSave_isRemoveRepeatedDanmaku", "ExSave_isEnlargeDanmaku"];
    const singleBoolean = {
        ExSave_FullScreen: "isFullScreen", ExSave_HighestVideoQuality: "isHighestVideoQuality",
        ExSave_P2P: "isKillP2P", ExSave_TabSwitch: "isEnableTabSwitch"
    };
    const localNames = [...flagNames, ...Object.keys(singleBoolean), "ExSave_repeatedDanmakuSeconds", "ExSave_BarrageSize", "ExSave_Mode", "ExSave_Refresh", "ExSave_PipSet", "ExSave_Camera_Hidden"];
    function range(value, min, max, label) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) fail(label + "超出范围");
    }
    function localValue(name, raw) {
        if (!localNames.includes(name)) fail("不允许恢复此存储项：" + name);
        if (typeof raw !== "string" || raw.length > 8192) fail(name + "内容过长或类型错误");
        let value;
        try { value = JSON.parse(raw); } catch { fail(name + "不是有效 JSON"); }
        if (flagNames.includes(name)) {
            if (raw !== "0" && raw !== "1") fail(name + "开关值错误");
        } else if (name === "ExSave_repeatedDanmakuSeconds") {
            range(value, 1, 300, name);
            if (!Number.isInteger(value)) fail(name + "必须是整数");
        } else if (name === "ExSave_Camera_Hidden") range(value, 0, 1e15, name);
        else if (own(singleBoolean, name)) {
            const field = singleBoolean[name];
            record(value, [field], name, [field]); boolean(value[field], field);
        } else if (name === "ExSave_Mode") {
            record(value, ["mode"], name, ["mode"]);
            if (value.mode !== 0 && value.mode !== 1) fail("夜间模式值错误");
        } else if (name === "ExSave_BarrageSize") {
            record(value, ["size"], name, ["size"]);
            if (typeof value.size !== "number" && (typeof value.size !== "string" || !/^\d+(?:\.\d+)?$/.test(value.size))) fail("弹幕字号值错误");
            range(Number(value.size), 8, 100, "弹幕字号");
        } else if (name === "ExSave_Refresh") {
            record(value, ["video", "barrage", "barrageFrame"], name);
            for (const field of Object.keys(value)) {
                record(value[field], ["status"], name, ["status"]);
                boolean(value[field].status, field);
            }
        } else if (name === "ExSave_PipSet") {
            const names = ["fontSize", "speed", "area", "trackHeight", "mergeMode", "lowPowerMode", "filterRobotDanmaku", "opacity", "danmakuVisible"];
            record(value, names, name);
            const bounds = {fontSize:[12,48],speed:[1,10],trackHeight:[14,60],opacity:[0.3,1]};
            for (const field of Object.keys(value)) {
                if (own(bounds, field)) range(value[field], ...bounds[field], field);
                else if (field === "area") { if (!["full", "half", "quarter"].includes(value[field])) fail("画中画区域值错误"); }
                else if (field === "mergeMode") { if (!["all", "single", "combo"].includes(value[field])) fail("画中画合并值错误"); }
                else boolean(value[field], field);
            }
        }
        return raw;
    }
    function validateBackup(input) {
        let value = input;
        if (typeof input === "string") {
            if (input.length > maxBytes) fail("备份文件过大");
            try { value = JSON.parse(input); } catch { fail("备份文件不是有效 JSON"); }
        } else {
            let size;
            try { size = JSON.stringify(input).length; } catch { fail("备份格式错误"); }
            if (size > maxBytes) fail("备份文件过大");
        }
        record(value, ["application", "schemaVersion", "exportedAt", "viewing", "localStorage", "gmSettings"], "备份", ["application", "schemaVersion", "exportedAt", "viewing", "localStorage", "gmSettings"]);
        if (value.application !== application || value.schemaVersion !== 1) fail("不是受支持的 DouyuEx 观赛备份");
        if (typeof value.exportedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.exportedAt) || !Number.isFinite(Date.parse(value.exportedAt)) || new Date(value.exportedAt).toISOString() !== value.exportedAt) fail("备份日期错误");
        const clean = { application, schemaVersion: 1, exportedAt: value.exportedAt, viewing: state(value.viewing), localStorage: {}, gmSettings: {} };
        record(value.localStorage, localNames, "备份本地设置");
        record(value.gmSettings, gmNames, "备份脚本设置");
        for (const name of Object.keys(value.localStorage)) clean.localStorage[name] = localValue(name, value.localStorage[name]);
        for (const name of Object.keys(value.gmSettings)) clean.gmSettings[name] = boolean(value.gmSettings[name], name);
        return clean;
    }
    function exportBackup() {
        const backup = { application, schemaVersion: 1, exportedAt: new Date().toISOString(), viewing: read(), localStorage: {}, gmSettings: {} };
        for (const name of localNames) {
            const raw = storage.getItem(name);
            if (raw !== null) backup.localStorage[name] = localValue(name, raw);
        }
        for (const name of gmNames) {
            const value = getValue(name, undefined);
            if (value !== undefined) backup.gmSettings[name] = boolean(value, name);
        }
        return validateBackup(backup);
    }
    function importBackup(input) {
        const clean = validateBackup(input);
        const changes = [];
        for (const name of Object.keys(clean.localStorage)) {
            const before = storage.getItem(name);
            changes.push({ write: () => storage.setItem(name, clean.localStorage[name]), undo: () => before === null ? storage.removeItem(name) : storage.setItem(name, before) });
        }
        for (const [name, value] of [...Object.entries(clean.gmSettings), [key, clean.viewing]]) {
            const before = getValue(name, undefined);
            changes.push({ write: () => setValue(name, value), undo: () => {
                if (before !== undefined) setValue(name, before);
                else if (typeof options.deleteValue === "function") options.deleteValue(name);
                else setValue(name, undefined);
            }});
        }
        const applied = [];
        try {
            for (const change of changes) { applied.push(change); change.write(); }
        } catch (error) {
            let rollbackFailed = false;
            for (const change of applied.reverse()) { try { change.undo(); } catch { rollbackFailed = true; } }
            fail(rollbackFailed ? "恢复写入失败，部分存储无法回滚，请保留原备份" : "恢复写入失败，已撤回本次更改");
        }
        return { localKeys: Object.keys(clean.localStorage).length, gmKeys: Object.keys(clean.gmSettings).length + 1, roomCount: Object.keys(clean.viewing.rooms).length };
    }
    return { getSettings, setSettings, setRoomEnabled, isRoomEnabled, getRoomId, exportBackup, validateBackup, importBackup };
}

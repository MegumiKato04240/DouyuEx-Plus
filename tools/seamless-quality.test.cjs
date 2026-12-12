// 用途：测试 tools/seamless-quality.js 的按房最高画质早期判定、请求体改写、档位决策与别名映射；属于协议级画质优化。
const test = require("node:test");
const assert = require("node:assert/strict");
const {
    ALIAS_KEY,
    extractPathKey,
    resolveEarlyHighestQuality,
    rewriteRateBody,
    readLadderFromResponse,
    decideTargetRate,
    rememberRoomAlias,
} = require("./seamless-quality.js");

test("extractPathKey extracts numeric, beta, and alias room keys safely", () => {
    assert.equal(extractPathKey("/6657"), "6657");
    assert.equal(extractPathKey("/beta/6979222"), "6979222");
    assert.equal(extractPathKey("/MachineRoom/"), "machineroom");
    assert.equal(extractPathKey("/topic/s15"), "");
    assert.equal(extractPathKey("/member/cp"), "");
});

test("resolveEarlyHighestQuality honors room override over defaults and legacy fallback", () => {
    const viewingState = {
        schemaVersion: 1,
        defaults: { highestQuality: true },
        rooms: {
            "6979222": { enabled: true, settings: { highestQuality: false } },
            "10001": { enabled: false, settings: { highestQuality: false } },
        },
    };
    const aliasMap = { "6657": "6979222" };

    // 6657 通过别名映射命中 6979222 独立关闭设置
    assert.deepEqual(
        resolveEarlyHighestQuality({ pathname: "/6657", viewingState, aliasMap, legacyRaw: '{"isHighestVideoQuality":true}' }),
        { enabled: false, roomKey: "6979222", source: "room" }
    );
    // 10001 独立开关未启用，走全局默认 true
    assert.deepEqual(
        resolveEarlyHighestQuality({ pathname: "/10001", viewingState, aliasMap, legacyRaw: '{"isHighestVideoQuality":false}' }),
        { enabled: true, roomKey: "10001", source: "defaults" }
    );
    // 无 Ex_ViewingSettings 时回退旧 localStorage
    assert.deepEqual(
        resolveEarlyHighestQuality({ pathname: "/6657", viewingState: null, aliasMap, legacyRaw: '{"isHighestVideoQuality":true}' }),
        { enabled: true, roomKey: "6979222", source: "legacy" }
    );
    assert.deepEqual(
        resolveEarlyHighestQuality({ pathname: "/6657", viewingState: null, aliasMap, legacyRaw: "{bad json" }),
        { enabled: false, roomKey: "6979222", source: "legacy" }
    );
});

test("rewriteRateBody replaces existing rate or appends rate cleanly", () => {
    assert.equal(rewriteRateBody("enc_data=abc&rate=4&cdn=ws", 0), "enc_data=abc&rate=0&cdn=ws");
    assert.equal(rewriteRateBody("rate=2&cdn=ws", 8), "rate=8&cdn=ws");
    assert.equal(rewriteRateBody("enc_data=abc&cdn=ws", 0), "enc_data=abc&cdn=ws&rate=0");
    assert.equal(rewriteRateBody("", 0), "");
});

test("decideTargetRate handles matching baseline, higher top rate, and missing baseline", () => {
    const ladder6657 = [
        { rate: 0, name: "原画1080P60" },
        { rate: 4, name: "蓝光4M" },
        { rate: 3, name: "超清" },
    ];
    assert.deepEqual(readLadderFromResponse({ data: { multirates: ladder6657 } }), ladder6657);
    assert.deepEqual(decideTargetRate(ladder6657, 0), { nextBaseline: 0, replayRate: null, reason: "matched" });
    assert.deepEqual(decideTargetRate(ladder6657, 4), { nextBaseline: 0, replayRate: 0, reason: "higher-top" });
    assert.deepEqual(decideTargetRate(ladder6657, 8), { nextBaseline: 0, replayRate: 0, reason: "baseline-gone" });

    const ladder2k = [{ rate: 8, name: "原画2K" }, { rate: 0, name: "原画1080P" }];
    assert.deepEqual(decideTargetRate(ladder2k, 0), { nextBaseline: 8, replayRate: 8, reason: "higher-top" });
});

test("rememberRoomAlias stores short-to-real room mapping without storing identity", () => {
    const map = new Map();
    const storage = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
    rememberRoomAlias(storage, "/6657", "6979222");
    assert.deepEqual(JSON.parse(storage.getItem(ALIAS_KEY)), { "6657": "6979222" });
    rememberRoomAlias(storage, "/6979222", "6979222");
    assert.deepEqual(JSON.parse(storage.getItem(ALIAS_KEY)), { "6657": "6979222" });
});

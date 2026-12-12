// 用途：测试 tools/arena-perf.js 的冷启动保护与画质自动回升、30/60 FPS 节流调度、阻尼收敛与分区剪枝精确等价性。
const test = require("node:test");
const assert = require("node:assert/strict");
const {
    createQualityController,
    targetFramePeriod,
    dampValue,
    findClosestPeople,
    planNearCrowdDiff,
} = require("./arena-perf.js");

test("createQualityController ignores boot jank, steps down under load, and recovers when smooth", () => {
    const q = createQualityController(1.2);
    q.start(1000);

    // 3.5s 冷启动保护期内，即使慢帧也不误降质
    for (let i = 0; i < 20; i++) {
        assert.equal(q.step({ now: 1100 + i * 50, dt: 45, activeAnimation: true, videoUnderLoad: true }), null);
    }
    assert.equal(q.ratio, 1.2);
    assert.equal(q.lowDetail, false);

    // 保护期结束后连续慢帧触发降质
    let down = null;
    for (let i = 0; i < 16; i++) {
        const res = q.step({ now: 5000 + i * 35, dt: 35, activeAnimation: true, videoUnderLoad: false });
        if (res) down = res;
    }
    assert.ok(down && down.direction === "down");
    assert.ok(q.ratio < 1.2);
    assert.equal(q.lowDetail, true);

    // 持续流畅超过 6 秒后分步回升直至恢复满清晰度与全细节
    let now = 6000;
    let ups = 0;
    for (let i = 0; i < 30; i++) {
        now += 1500;
        const res = q.step({ now, dt: 16, activeAnimation: false, videoUnderLoad: false });
        if (res && res.direction === "up") ups++;
    }
    assert.ok(ups >= 1, "recovered upward");
    assert.equal(q.ratio, 1.2);
    assert.equal(q.lowDetail, false);
});

test("targetFramePeriod stays 60 FPS during interaction/effects and 30 FPS when idle", () => {
    assert.equal(targetFramePeriod({ interactive: true, hasActiveEffects: false }), 1000 / 60);
    assert.equal(targetFramePeriod({ interactive: false, hasActiveEffects: true }), 1000 / 60);
    assert.equal(targetFramePeriod({ interactive: false, hasActiveEffects: false }), 1000 / 30);
});

test("dampValue converges smoothly and snaps cleanly at epsilon", () => {
    let cur = 0;
    let steps = 0;
    let moving = true;
    while (moving && steps < 60) {
        const res = dampValue(cur, 1, 16);
        assert.ok(res.value > cur || res.value === 1);
        cur = res.value;
        moving = res.moving;
        steps++;
    }
    assert.equal(cur, 1);
    assert.equal(moving, false);
    assert.ok(steps >= 3 && steps < 40);
});

test("findClosestPeople matches brute-force scan exactly while pruning distant blocks", () => {
    // 构造 20 个分布在不同空间的看台区块，总计 2000 名观众
    const seats = new Map();
    const people = new Map();
    const blockBounds = [];
    let nextId = 0;
    for (let b = 0; b < 20; b++) {
        const cx = (b % 5) * 30 - 60;
        const cz = Math.floor(b / 5) * 30 - 45;
        const first = nextId;
        const count = 100;
        for (let k = 0; k < count; k++) {
            const id = nextId++;
            const x = cx + (k % 10) - 4.5;
            const z = cz + Math.floor(k / 10) - 4.5;
            const y = 2 + (k % 3) * 0.5;
            seats.set(id, { x, y, z });
            if (id % 2 === 0) people.set(id, { simulated: true });
        }
        blockBounds.push({ block: { first, count }, cx, cy: 2.5, cz, radius: 10 });
    }

    const anchor = { x: 2.3, y: 2.8, z: -14.1 };
    const ownSeat = 100;
    const limit = 14;
    let lookups = 0;
    const pruned = findClosestPeople({
        people,
        blockBounds,
        anchor,
        heightOffset: 0,
        ownSeat,
        limit,
        maxDistanceSq: 49,
        getSeatLocation: id => { lookups++; return seats.get(id); },
    });

    // 暴力全表扫描作为数学真值对照
    const brute = [];
    for (const id of people.keys()) {
        if (id === ownSeat) continue;
        const p = seats.get(id);
        const distance = (anchor.x - p.x) ** 2 + (anchor.y - p.y) ** 2 + (anchor.z - p.z) ** 2;
        if (distance >= 49) continue;
        brute.push({ id, distance });
    }
    brute.sort((a, b) => a.distance - b.distance || a.id - b.id);
    assert.deepEqual(pruned, brute.slice(0, limit));
    assert.ok(lookups < people.size / 4, `expected heavy pruning, got ${lookups} lookups out of ${people.size}`);
});

test("planNearCrowdDiff computes incremental removals, profile replacements, and per-frame spawn budget", () => {
    const p1 = { name: "A" }, p2 = { name: "B" }, p2New = { name: "B2" }, p3 = { name: "C" }, p4 = { name: "D" }, p5 = { name: "E" };
    const people = new Map([[1, p1], [2, p2New], [3, p3], [4, p4], [5, p5]]);
    const currentNear = new Map([[1, { profile: p1 }], [2, { profile: p2 }], [9, { profile: { name: "Gone" } }]]);
    const desiredNear = new Map([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]);

    const diff1 = planNearCrowdDiff({ currentNear, desiredNear, people, maxAdds: 2 });
    assert.deepEqual(diff1.remove, [2, 9]);
    assert.deepEqual(diff1.add, [2, 3]);
    assert.equal(diff1.hasMore, true);

    // 模拟第一帧已应用 diff1，第二帧应继续补建剩余 4、5
    currentNear.delete(9);
    currentNear.set(2, { profile: p2New });
    currentNear.set(3, { profile: p3 });
    const diff2 = planNearCrowdDiff({ currentNear, desiredNear, people, maxAdds: 2 });
    assert.deepEqual(diff2.remove, []);
    assert.deepEqual(diff2.add, [4, 5]);
    assert.equal(diff2.hasMore, false);
});

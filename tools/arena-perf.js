// 用途：Arena 场馆零画质损失底层性能与手感引擎（画质冷启动保护与自动回升、30/60 FPS 无感节流、镜头平滑阻尼、看台分区包围球精确剪枝）。
(function (root) {
    "use strict";

    function createQualityController(baseRatio) {
        const maxRatio = Math.max(0.65, Number(baseRatio) || 1);
        const minRatio = 0.65;
        let ratio = maxRatio;
        let lowDetail = false;
        let slowCount = 0;
        let smoothSince = null;
        let nextChangeAt = 0;
        let bootGraceUntil = 0;

        return {
            start(now) {
                bootGraceUntil = now + 3500;
                smoothSince = now;
                slowCount = 0;
            },
            get ratio() { return ratio; },
            get lowDetail() { return lowDetail; },
            step({ now, dt, activeAnimation, videoUnderLoad }) {
                if (now < bootGraceUntil) return null;
                const isSlowFrame = activeAnimation && dt > 24 && dt < 130;
                slowCount = isSlowFrame ? slowCount + 1 : Math.max(0, slowCount - 1);

                if (slowCount > 14 || videoUnderLoad) {
                    slowCount = 0;
                    smoothSince = null;
                    if (now >= nextChangeAt && (ratio > minRatio || !lowDetail)) {
                        nextChangeAt = now + 4500;
                        lowDetail = true;
                        ratio = Math.max(minRatio, Math.round(ratio * 0.82 * 100) / 100);
                        return { changed: true, direction: "down", ratio, lowDetail };
                    }
                    return null;
                }

                if (ratio < maxRatio || lowDetail) {
                    if (isSlowFrame) {
                        smoothSince = null;
                    } else if (smoothSince === null) {
                        smoothSince = now;
                    } else if (now - smoothSince >= 6000 && now >= nextChangeAt) {
                        nextChangeAt = now + 4500;
                        smoothSince = now;
                        const nextRatio = Math.min(maxRatio, Math.round(ratio * 1.15 * 100) / 100);
                        const recovered = nextRatio >= maxRatio - 0.01;
                        ratio = recovered ? maxRatio : nextRatio;
                        if (recovered) lowDetail = false;
                        return { changed: true, direction: "up", ratio, lowDetail };
                    }
                }
                return null;
            },
        };
    }

    function targetFramePeriod({ interactive, hasActiveEffects, idleFps = 30 }) {
        if (interactive || hasActiveEffects) return 1000 / 60;
        return 1000 / Math.max(15, Math.min(60, idleFps));
    }

    function dampValue(current, target, dtMs, halfLifeMs = 42, epsilon = 1e-4) {
        const diff = target - current;
        if (Math.abs(diff) <= epsilon) return { value: target, moving: false };
        const clampedDt = Math.min(80, Math.max(0, dtMs));
        const alpha = 1 - Math.exp(-clampedDt / halfLifeMs);
        const next = current + diff * alpha;
        if (Math.abs(target - next) <= epsilon) return { value: target, moving: false };
        return { value: next, moving: true };
    }

    function buildBlockBounds(catalog) {
        return catalog.blocks.map(block => {
            let minX = Infinity, maxX = -Infinity;
            let minY = Infinity, maxY = -Infinity;
            let minZ = Infinity, maxZ = -Infinity;
            const samples = [
                [0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5],
                [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5],
            ];
            for (const [u, v] of samples) {
                const p = catalog.point(block, u, v);
                if (p.x < minX) minX = p.x;
                if (p.x > maxX) maxX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.y > maxY) maxY = p.y;
                if (p.z < minZ) minZ = p.z;
                if (p.z > maxZ) maxZ = p.z;
            }
            const cx = (minX + maxX) / 2;
            const cy = (minY + maxY) / 2;
            const cz = (minZ + maxZ) / 2;
            const radius = Math.hypot(maxX - cx, maxY - cy, maxZ - cz) + 2.5;
            return { block, cx, cy, cz, radius };
        });
    }

    // 数学精确等价的分区包围球剪枝：按到各看台分区的距离下界升序扫描，一旦下界不小于当前第 limit 名距离立刻终止。
    function findClosestPeople({ people, blockBounds, anchor, heightOffset, ownSeat, limit, maxDistanceSq, getSeatLocation }) {
        const rankedBlocks = blockBounds.map(entry => {
            const dx = anchor.x - entry.cx;
            const dy = (anchor.y - heightOffset) - entry.cy;
            const dz = anchor.z - entry.cz;
            const d = Math.hypot(dx, dy, dz);
            const minD = Math.max(0, d - entry.radius);
            return { block: entry.block, minDistSq: minD * minD };
        }).sort((a, b) => a.minDistSq - b.minDistSq);

        const closest = [];
        for (const { block, minDistSq } of rankedBlocks) {
            if (maxDistanceSq !== Infinity && minDistSq >= maxDistanceSq) break;
            const worst = closest[limit - 1];
            if (worst && minDistSq > worst.distance) break;
            const end = block.first + block.count;
            for (let id = block.first; id < end; id++) {
                if (id === ownSeat || !people.has(id)) continue;
                const p = getSeatLocation(id);
                const distance = (anchor.x - p.x) ** 2 + (anchor.y - p.y - heightOffset) ** 2 + (anchor.z - p.z) ** 2;
                if (maxDistanceSq !== Infinity && distance >= maxDistanceSq) continue;
                const last = closest[limit - 1];
                if (last && (distance > last.distance || (distance === last.distance && id > last.id))) continue;
                let at = closest.length;
                while (at && (distance < closest[at - 1].distance || (distance === closest[at - 1].distance && id < closest[at - 1].id))) at--;
                closest.splice(at, 0, { id, distance });
                if (closest.length > limit) closest.pop();
            }
        }
        return closest;
    }

    /**
     * 计算近景高模观众的增量变更计划，并按单帧预算限制新建数量，避免满馆飞行时一帧爆建 14 个高模卡顿。
     */
    function planNearCrowdDiff({ currentNear, desiredNear, people, maxAdds = 2 }) {
        const limit = Math.max(1, Number(maxAdds) || 2);
        const remove = [];
        for (const [id, rig] of currentNear) {
            if (!desiredNear.has(id) || people.get(id) !== rig.profile) {
                remove.push(id);
            }
        }
        const pendingAdd = [];
        for (const id of desiredNear.keys()) {
            const cur = currentNear.get(id);
            if (!cur || people.get(id) !== cur.profile) {
                pendingAdd.push(id);
            }
        }
        const add = pendingAdd.slice(0, limit);
        const hasMore = pendingAdd.length > limit;
        return { remove, add, hasMore };
    }

    const api = {
        createQualityController,
        targetFramePeriod,
        dampValue,
        buildBlockBounds,
        findClosestPeople,
        planNearCrowdDiff,
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    } else if (root) {
        root.douyuExArenaPerf = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this);

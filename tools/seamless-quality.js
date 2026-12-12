// 用途：DouyuEx 适配版协议级最高画质秒开核心（document-start 主世界注入 + 按房设置兼容 + 档位基线与单次补取）；属于协议级画质优化。
(function (root) {
    "use strict";

    const BASELINE_KEY = "ExSave_QualityBaseline";
    const ALIAS_KEY = "ExSave_RoomAliasMap";
    const BASELINE_TTL = 7 * 86400000;
    const BASELINE_MAX_ROOMS = 30;
    const ALIAS_MAX_ROOMS = 60;
    const REPLAY_BUDGET_MS = 2200;
    const INITIAL_WINDOW_MS = 12000;

    function extractPathKey(pathname) {
        const raw = String(pathname || "").trim();
        const num = raw.match(/^\/(?:beta\/)?(\d+)(?:\/|$)/);
        if (num) return num[1];
        const alias = raw.match(/^\/([a-zA-Z][a-zA-Z0-9_-]*)(?:\/|$)/);
        if (alias && !["beta", "topic", "member", "directory", "g_", "lapi", "swf_api"].includes(alias[1])) {
            return alias[1].toLowerCase();
        }
        return "";
    }

    function resolveEarlyHighestQuality({ pathname, viewingState, aliasMap, legacyRaw }) {
        const pathKey = extractPathKey(pathname);
        const mapped = pathKey && aliasMap && typeof aliasMap === "object" ? String(aliasMap[pathKey] || "") : "";
        const roomId = /^[1-9]\d*$/.test(mapped) ? mapped : (/^[1-9]\d*$/.test(pathKey) ? pathKey : "");

        let state = viewingState;
        if (typeof state === "string") {
            try { state = JSON.parse(state); } catch { state = null; }
        }
        if (state && typeof state === "object") {
            const roomEntry = roomId && state.rooms && typeof state.rooms === "object" ? state.rooms[roomId] : null;
            if (roomEntry && roomEntry.enabled === true && roomEntry.settings && typeof roomEntry.settings.highestQuality === "boolean") {
                return { enabled: roomEntry.settings.highestQuality, roomKey: roomId || pathKey, source: "room" };
            }
            if (state.defaults && typeof state.defaults.highestQuality === "boolean") {
                return { enabled: state.defaults.highestQuality, roomKey: roomId || pathKey, source: "defaults" };
            }
        }
        let legacyEnabled = false;
        try {
            const parsed = typeof legacyRaw === "string" ? JSON.parse(legacyRaw || "null") : legacyRaw;
            legacyEnabled = Boolean(parsed && parsed.isHighestVideoQuality === true);
        } catch {}
        return { enabled: legacyEnabled, roomKey: roomId || pathKey, source: "legacy" };
    }

    function rewriteRateBody(body, rate) {
        if (typeof body !== "string" || !body) return body;
        const safeRate = String(Number(rate) || 0);
        if (/(?:^|&)rate=/.test(body)) {
            return body.replace(/(^|&)rate=[^&]*/, "$1rate=" + safeRate);
        }
        return body + "&rate=" + safeRate;
    }

    function readLadderFromResponse(data) {
        if (!data || typeof data !== "object") return null;
        const bucket = data.data || data.room || null;
        if (!bucket || !Array.isArray(bucket.multirates) || bucket.multirates.length === 0) return null;
        return bucket.multirates;
    }

    function decideTargetRate(list, currentBaseline) {
        if (!Array.isArray(list) || list.length === 0) return null;
        const topRate = Number(list[0]?.rate);
        if (!Number.isFinite(topRate)) return null;
        const baselineNum = Number(currentBaseline);
        const exists = list.some(item => Number(item?.rate) === baselineNum);
        if (!exists) {
            return { nextBaseline: 0, replayRate: 0, reason: "baseline-gone" };
        }
        if (topRate !== baselineNum) {
            return { nextBaseline: topRate, replayRate: topRate, reason: "higher-top" };
        }
        return { nextBaseline: topRate, replayRate: null, reason: "matched" };
    }

    function rememberRoomAlias(storage, pathname, realRoomId) {
        const key = extractPathKey(pathname);
        const id = String(realRoomId || "").trim();
        if (!storage || !key || !/^[1-9]\d*$/.test(id) || key === id) return;
        try {
            const all = JSON.parse(storage.getItem(ALIAS_KEY) || "{}");
            if (!all || typeof all !== "object" || Array.isArray(all)) return;
            all[key] = id;
            const keys = Object.keys(all);
            if (keys.length > ALIAS_MAX_ROOMS) {
                for (let i = 0; i < keys.length - ALIAS_MAX_ROOMS; i++) delete all[keys[i]];
            }
            storage.setItem(ALIAS_KEY, JSON.stringify(all));
        } catch {}
    }

    // 注入到页面主世界运行的独立闭包（不可引用外部作用域变量）
    function pageWorldSeamlessQuality(config) {
        "use strict";
        if (window.__exQualityInstalled) return;
        window.__exQualityInstalled = true;

        var enabled = Boolean(config && config.enabled);
        var BASELINE_KEY = config.baselineKey || "ExSave_QualityBaseline";
        var BASELINE_TTL = config.baselineTtl || 7 * 86400000;
        var BASELINE_MAX_ROOMS = config.baselineMaxRooms || 30;
        var REPLAY_BUDGET = config.replayBudgetMs || 2200;
        var INITIAL_WINDOW = config.initialWindowMs || 12000;
        var fixedRoomKey = String((config && config.roomKey) || "");

        window.__exQualityActive = enabled;
        window.__exQualitySetEnabled = function (next) {
            enabled = Boolean(next);
            window.__exQualityActive = enabled;
        };
        if (!enabled) return;

        var _lastPath = location.pathname;
        var _roomEnterTime = Date.now();
        var _replayed = false;

        function roomKey() {
            if (fixedRoomKey && location.pathname === _lastPath) return fixedRoomKey;
            var m = String(location.pathname).match(/^\/(?:beta\/)?(\d+)/);
            return m ? m[1] : "";
        }

        function readBaseline() {
            var room = roomKey();
            if (!room) return 0;
            try {
                var all = JSON.parse(localStorage.getItem(BASELINE_KEY) || "{}");
                var rec = all[room];
                if (!rec || !rec.at || Date.now() - rec.at > BASELINE_TTL) return 0;
                var rate = Number(rec.rate);
                return isFinite(rate) && rate >= 0 ? rate : 0;
            } catch (e) { return 0; }
        }

        function writeBaseline(rate, fingerprint) {
            var room = roomKey();
            if (!room) return;
            try {
                var all = JSON.parse(localStorage.getItem(BASELINE_KEY) || "{}");
                all[room] = { rate: Number(rate) || 0, fp: String(fingerprint || ""), at: Date.now() };
                var keys = Object.keys(all);
                if (keys.length > BASELINE_MAX_ROOMS) {
                    keys.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); });
                    for (var i = 0; i < keys.length - BASELINE_MAX_ROOMS; i++) delete all[keys[i]];
                }
                localStorage.setItem(BASELINE_KEY, JSON.stringify(all));
                _stats.baselineWrites++;
            } catch (e) {}
        }

        function ladderFingerprint(list) {
            var parts = [];
            for (var i = 0; i < list.length; i++) parts.push(list[i].rate + ":" + list[i].name);
            return parts.join("|");
        }

        var currentBaseline = readBaseline();
        var _stats = { rewrites: 0, replays: 0, replayOk: 0, replayFail: 0, ladderReads: 0, baselineWrites: 0, initialRate: currentBaseline };
        try { window.__exQualityStats = _stats; } catch (e) {}

        function isInitialLoad() {
            if (!enabled) return false;
            if (_lastPath !== location.pathname) {
                _lastPath = location.pathname;
                fixedRoomKey = "";
                _roomEnterTime = Date.now();
                _replayed = false;
                currentBaseline = readBaseline();
            }
            return (Date.now() - _roomEnterTime) < INITIAL_WINDOW;
        }

        function applyPreference(rate) {
            try {
                var now = Date.now();
                var forever = now + 86400000 * 365;
                var val = Number(rate) || 0;
                var pack = function (v) { return JSON.stringify({ c: now, e: forever, v: JSON.stringify(v), r: 1 }); };
                localStorage.setItem("rateRecordTime_h5p_room", pack(val));
                localStorage.setItem("realRateModel2_h5p_room", pack(val));
                localStorage.setItem("player_storage_quality_h5p_room", pack(val));
                localStorage.setItem("player_storage_rate_h5p_room", pack(val));
                localStorage.setItem("realRateModel2", pack(val));
                localStorage.setItem("player_storage_quality", pack(val));
            } catch (e) {}
        }
        applyPreference(currentBaseline);

        try {
            var _preloadVal = undefined;
            Object.defineProperty(window, "preloadStreamUrlPromise", {
                configurable: true,
                enumerable: true,
                get: function () { return isInitialLoad() ? undefined : _preloadVal; },
                set: function (v) { _preloadVal = v; }
            });
        } catch (e) {}

        try {
            var _origFirstStream = undefined;
            Object.defineProperty(window, "getLegacyFirstStream", {
                configurable: true,
                enumerable: true,
                get: function () { return _origFirstStream; },
                set: function (fn) {
                    if (typeof fn === "function") {
                        _origFirstStream = function (opts) {
                            try {
                                if (opts && typeof opts === "object" && isInitialLoad()) opts.rate = currentBaseline;
                            } catch (err) {}
                            return fn.call(this, opts);
                        };
                    } else {
                        _origFirstStream = fn;
                    }
                }
            });
        } catch (e) {}

        function urlOf(input) {
            if (typeof input === "string") return input;
            if (input && typeof input.url === "string") return input.url;
            try { return String(input || ""); } catch (e) { return ""; }
        }

        function rewriteRate(body, rate) {
            if (typeof body !== "string" || !body) return body;
            var safeRate = String(Number(rate) || 0);
            if (/(?:^|&)rate=/.test(body)) return body.replace(/(^|&)rate=[^&]*/, "$1rate=" + safeRate);
            return body + "&rate=" + safeRate;
        }

        function readLadder(data) {
            if (!data || typeof data !== "object") return null;
            var bucket = data.data || data.room || null;
            if (!bucket || !Array.isArray(bucket.multirates) || !bucket.multirates.length) return null;
            return bucket.multirates;
        }

        function targetRate(list) {
            var topRate = Number(list[0].rate);
            if (!isFinite(topRate)) return null;
            var fp = ladderFingerprint(list);
            var exists = false;
            for (var i = 0; i < list.length; i++) {
                if (Number(list[i].rate) === Number(currentBaseline)) { exists = true; break; }
            }
            if (!exists) {
                writeBaseline(0, fp);
                currentBaseline = 0;
                return 0;
            }
            writeBaseline(topRate, fp);
            if (topRate !== Number(currentBaseline)) {
                currentBaseline = topRate;
                return topRate;
            }
            return null;
        }

        var origFetch = window.fetch;
        if (origFetch) {
            window.fetch = async function (input, init) {
                var args = [input, init];
                var url = "";
                try {
                    url = urlOf(input);
                    if (isInitialLoad() && url && (url.indexOf("getH5Play") >= 0 || url.indexOf("/super/stream/") >= 0)) {
                        if (init && typeof init.body === "string") {
                            args[1] = Object.assign({}, init);
                            args[1].body = rewriteRate(init.body, currentBaseline);
                            _stats.rewrites++;
                        } else if (typeof Request !== "undefined" && input instanceof Request) {
                            var text = await input.clone().text();
                            var next = rewriteRate(text, currentBaseline);
                            if (next !== text) {
                                args[0] = new Request(input, { body: next });
                                _stats.rewrites++;
                            }
                        }
                    }
                } catch (e) {}

                var resp = await origFetch.apply(this, args);

                try {
                    var reqUrl = urlOf(args[0]);
                    if (isInitialLoad() && reqUrl && (reqUrl.indexOf("getH5Play") >= 0 || reqUrl.indexOf("/betard/") >= 0)) {
                        var text2 = await resp.clone().text();
                        var data = JSON.parse(text2);
                        var ladder = readLadder(data);
                        if (ladder) {
                            _stats.ladderReads++;
                            var want = targetRate(ladder);
                            if (want !== null && !_replayed) {
                                _replayed = true;
                                _stats.replays++;
                                var replayArgs = await buildReplay(input, init, want);
                                if (replayArgs) {
                                    var replay = await replayWithBudget(this, replayArgs);
                                    if (replay && replay.ok && replay.data && Number((replay.data.data || {}).rate) === Number(want)) {
                                        _stats.replayOk++;
                                        var swapped = new Response(replay.text, { status: replay.status, statusText: replay.statusText, headers: replay.headers });
                                        try { Object.defineProperty(swapped, "url", { value: urlOf(input), configurable: true }); } catch (e) {}
                                        return swapped;
                                    }
                                    _stats.replayFail++;
                                }
                            }
                        }
                    }
                } catch (e) {}
                return resp;
            };
        }

        async function buildReplay(input, init, want) {
            try {
                if (init && typeof init.body === "string") {
                    var copy = Object.assign({}, init);
                    copy.body = rewriteRate(init.body, want);
                    return [input, copy];
                }
                if (typeof Request !== "undefined" && input instanceof Request) {
                    var text = await input.clone().text();
                    return [new Request(input, { body: rewriteRate(text, want), signal: undefined })];
                }
            } catch (e) {}
            return null;
        }

        function replayWithBudget(ctx, args) {
            return new Promise(function (resolve) {
                var done = false;
                var ctrl = typeof AbortController === "function" ? new AbortController() : null;
                var timer = setTimeout(function () {
                    if (done) return;
                    done = true;
                    if (ctrl) { try { ctrl.abort(); } catch (e) {} }
                    resolve(null);
                }, REPLAY_BUDGET);
                var callArgs = args.slice();
                try {
                    if (callArgs[1] && typeof callArgs[1] === "object") {
                        callArgs[1] = Object.assign({}, callArgs[1], ctrl ? { signal: ctrl.signal } : {});
                    }
                } catch (e) {}
                Promise.resolve().then(function () {
                    return origFetch.apply(ctx, callArgs);
                }).then(async function (r) {
                    var t = await r.clone().text();
                    if (done) return;
                    done = true;
                    clearTimeout(timer);
                    var parsed = null;
                    try { parsed = JSON.parse(t); } catch (e) {}
                    resolve({ ok: r.ok, status: r.status, statusText: r.statusText, headers: r.headers, text: t, data: parsed });
                }).catch(function () {
                    if (done) return;
                    done = true;
                    clearTimeout(timer);
                    resolve(null);
                });
            });
        }

        var origOpen = window.XMLHttpRequest.prototype.open;
        var origSend = window.XMLHttpRequest.prototype.send;
        window.XMLHttpRequest.prototype.open = function (method, url) {
            this._ex_h5_url = url;
            return origOpen.apply(this, arguments);
        };
        window.XMLHttpRequest.prototype.send = function (body) {
            try {
                if (isInitialLoad() && typeof this._ex_h5_url === "string" && (this._ex_h5_url.indexOf("getH5Play") >= 0 || this._ex_h5_url.indexOf("/super/stream/") >= 0)) {
                    if (typeof body === "string") {
                        body = rewriteRate(body, currentBaseline);
                        _stats.rewrites++;
                    }
                }
            } catch (e) {}

            var xhr = this;
            try {
                if (!xhr._ex_qLadderBound) {
                    xhr._ex_qLadderBound = true;
                    xhr.addEventListener("load", function () {
                        try {
                            var xhrUrl = String(xhr._ex_h5_url || "");
                            if (!isInitialLoad()) return;
                            if (xhrUrl.indexOf("getH5Play") < 0 && xhrUrl.indexOf("/betard/") < 0) return;
                            var realText = xhr.responseType === "json" ? JSON.stringify(xhr.response) : xhr.responseText;
                            var d = JSON.parse(realText);
                            var ladder = readLadder(d);
                            if (ladder) {
                                _stats.ladderReads++;
                                targetRate(ladder);
                            }
                        } catch (e) {}
                    });
                }
            } catch (e) {}
            return origSend.call(this, body);
        };
    }

    function bootSeamlessQuality({ getValue, storage, locationObj, doc }) {
        if (!locationObj || locationObj.hostname !== "www.douyu.com") return false;
        let aliasMap = {};
        try { aliasMap = JSON.parse(storage.getItem(ALIAS_KEY) || "{}"); } catch {}
        let viewingState = null;
        try { viewingState = typeof getValue === "function" ? getValue("Ex_ViewingSettings", null) : null; } catch {}
        let legacyRaw = null;
        try { legacyRaw = storage.getItem("ExSave_HighestVideoQuality"); } catch {}

        const decision = resolveEarlyHighestQuality({
            pathname: locationObj.pathname,
            viewingState,
            aliasMap,
            legacyRaw,
        });
        const config = {
            enabled: decision.enabled,
            roomKey: decision.roomKey,
            baselineKey: BASELINE_KEY,
            baselineTtl: BASELINE_TTL,
            baselineMaxRooms: BASELINE_MAX_ROOMS,
            replayBudgetMs: REPLAY_BUDGET_MS,
            initialWindowMs: INITIAL_WINDOW_MS,
        };

        const inject = () => {
            const host = doc.head || doc.documentElement;
            if (!host) return false;
            try {
                const s = doc.createElement("script");
                s.textContent = "(" + pageWorldSeamlessQuality.toString() + ")(" + JSON.stringify(config) + ");\n//# sourceURL=DouyuEx.SeamlessQuality.js";
                host.appendChild(s);
                s.remove();
                return true;
            } catch {
                return false;
            }
        };

        if (!inject()) {
            let tries = 0;
            const timer = setInterval(() => {
                if (inject() || ++tries > 500) clearInterval(timer);
            }, 5);
        }
        return decision.enabled;
    }

    const api = {
        BASELINE_KEY,
        ALIAS_KEY,
        extractPathKey,
        resolveEarlyHighestQuality,
        rewriteRateBody,
        readLadderFromResponse,
        decideTargetRate,
        rememberRoomAlias,
        bootSeamlessQuality,
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    } else if (root) {
        root.douyuExSeamlessQuality = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this);

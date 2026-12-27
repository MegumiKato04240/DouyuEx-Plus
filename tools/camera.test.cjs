const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = ["Main/Camera.js", "Video/Camera.js", "index.js"]
    .map(file => fs.readFileSync(require.resolve(`../src/packages/VideoTools/Camera/${file}`), "utf8")).join("\n");

function element(id) {
    const events = new Map();
    return {
        id, style: {}, childNodes: [],
        addEventListener(type, fn) { events.set(type, fn); },
        removeEventListener(type, fn) { if (events.get(type) === fn) events.delete(type); },
        fire(type, target = this) { events.get(type)?.({ target, button: 0, stopPropagation() {} }); },
    };
}

function mount(replay, hidden = false) {
    let now = 1000;
    const intervals = new Map(), timeouts = new Map();
    const canvases = [], downloads = [], urls = [], revoked = [], gifs = [], png = [];
    const window = element(), player = element(), close = element("ex-camera-close");
    const nodes = { "js-player-dialog": player, "ex-camera-close": close };
    player.insertBefore = node => { nodes[node.id] = node; };
    const page = { video: { videoWidth: 1920, videoHeight: 1080, frame: 1 } };
    player.shadowRoot = { getElementById: id => id === "__video" && page.video };
    const anchor = { innerText: replay ? "回放" : "直播" };
    const document = {
        getElementById: id => nodes[id],
        getElementsByClassName: name => name === "Video" ? [player] : [],
        getElementsByTagName: name => name === "demand-video" ? [player] : [{ shadowRoot: { querySelector: () => anchor } }],
        body: { appendChild() {} },
        createElement(tag) {
            if (tag === "a") return { click() { downloads.push([this.href, this.download]); }, remove() {} };
            if (tag !== "canvas") return element();
            const canvas = {
                getContext() { return this; },
                drawImage(source) { this.frame = source.frame; },
                getImageData() { return { frame: this.frame }; },
                toDataURL(type) { png.push([type, this.width, this.height]); return `png:${this.frame}`; },
            };
            canvases.push(canvas);
            return canvas;
        },
    };
    class GIF {
        constructor(options) { this.options = options; this.frames = []; gifs.push(this); }
        addFrame(image, options) { this.frames.push([image.frame, options.delay]); }
        on(name, fn) { this[name] = fn; }
        render() {
            this.activeWorkers = [{ terminate() { this.done = true; } }];
            this.freeWorkers = [{ terminate() { this.done = true; } }];
        }
        abort() { this.activeWorkers.forEach(worker => worker.terminate()); }
        finish() {
            this.freeWorkers.push(...this.activeWorkers.splice(0));
            this.finished(new Blob(["gif"], { type: "image/gif" }));
        }
    }
    const ctx = vm.createContext({
        document, window, GIF, Blob, liveVideoNode: null,
        Date: class extends Date { static now() { return now; } },
        URL: { createObjectURL(blob) { return `blob:${urls.push(blob)}`; }, revokeObjectURL(url) { revoked.push(url); } },
        setInterval(fn, delay) { intervals.set(fn, delay); return fn; }, clearInterval: fn => intervals.delete(fn),
        setTimeout(fn, delay) { timeouts.set(delay, fn); return fn; }, clearTimeout() {},
        localStorage: { getItem: () => hidden ? "99999" : null }, confirm: () => false,
        douyuExMainVideo: () => page.video, getValidDom: selectors => selectors[0].startsWith(".Title") ? anchor : player,
        dateFormat: () => "时间", showMessage() {},
    });
    vm.runInContext('"use strict";\n' + source, ctx);
    function tick(delay) {
        now += delay;
        for (const [fn, ms] of intervals) if (ms === delay) fn();
    }
    if (replay) { ctx.initPkg_VideoTools_Camera_Video(); tick(1000); }
    else ctx.initPkg_VideoTools_Camera();
    const camera = nodes["ex-camera"];
    function down() { camera.fire("mousedown"); }
    function up(elapsed) { now += elapsed; camera.fire("mouseup"); }
    return Object.assign(page, { window, camera, close, down, up, tick, intervals, timeouts, canvases, downloads, urls, revoked, gifs, png });
}

test("发布脚本依赖独立的 var gifworkerStr 声明", () => {
    assert.match(source, /^var gifworkerStr\s*=/m);
});

for (const replay of [false, true]) {
    const mode = replay ? "回放" : "直播";
    test(`${mode}：初始化、隐藏、关闭按钮和无效视频不分配画布或 Worker`, () => {
        for (const hidden of [false, true]) {
            const p = mount(replay, hidden);
            p.camera.fire("mousedown", p.close);
            p.camera.fire("mouseup", p.close);
            if (!hidden) p.video.videoWidth = 0;
            p.down(); p.up(900);
            assert.deepEqual([p.canvases.length, p.urls.length, p.gifs.length, p.intervals.size, p.downloads.length], [0, 0, 0, 0, 0]);
        }
    });
    test(`${mode}：按下时保留原帧，短按只导出 PNG，复用画布并跟随视频替换`, () => {
        const p = mount(replay);
        p.down();
        assert.equal(p.canvases.length, 1);
        assert.equal(p.png.length, 0);
        p.video.frame = 2;
        p.up(60);
        p.video = { videoWidth: 1280, videoHeight: 720, frame: 3 };
        p.down(); p.up(45);
        assert.equal(p.canvases.length, 1);
        assert.deepEqual(p.downloads, [["png:1", `【${mode}】时间`], ["png:3", `【${mode}】时间`]]);
        assert.deepEqual(p.png, [["image/png", 1920, 1080], ["image/png", 1280, 720]]);
        p.down(); p.tick(83); p.up(716); // 799 ms
        assert.deepEqual([p.png.length, p.gifs.length, p.urls.length, p.intervals.size], [3, 0, 0, 0]);
    });
    test(`${mode}：800ms 包含开头，长按才创建编码器，复用脚本 URL 并清理 Worker`, async () => {
        const p = mount(replay);
        p.down();
        p.video.frame = 2; p.tick(83);
        p.video.frame = 3; p.tick(83);
        assert.equal(p.urls.length + p.gifs.length, 0);
        p.up(634);
        const gif = p.gifs[0];
        assert.deepEqual(gif.frames, [[1, 83], [2, 83], [3, 83]]);
        assert.deepEqual({ ...gif.options }, { width: 480, height: 270, workers: 5, quality: 3, workerScript: "blob:1" });
        assert.equal(p.urls[0].type, "application/javascript");
        assert.match(await p.urls[0].text(), /self\.onmessage/);
        gif.finish();
        assert.ok(gif.freeWorkers.every(worker => worker.done));
        assert.deepEqual(p.downloads, [["blob:2", `【${mode}】时间`]]);
        p.timeouts.get(1500)();
        assert.deepEqual(p.revoked, ["blob:2"]);
        p.video = { videoWidth: 320, videoHeight: 180, frame: 4 };
        p.down(); p.up(800); // 定时器被延后时也要能渲染
        const second = p.gifs[1];
        assert.equal(second.options.workerScript, "blob:1");
        assert.deepEqual([second.options.width, second.options.height], replay ? [80, 45] : [160, 90]);
        assert.deepEqual([p.canvases.length, p.png.length, p.intervals.size], [2, 0, 0]);
        p.window.fire("pagehide");
        assert.ok(second.activeWorkers[0].done && second.freeWorkers[0].done);
        assert.deepEqual(p.revoked, ["blob:2", "blob:1"]);
        second.finish();
        assert.equal(p.downloads.length, 1);
        p.down(); p.up(800);
        assert.equal(p.gifs[2].options.workerScript, "blob:3");
        p.close.fire("click");
        assert.ok(p.gifs[2].activeWorkers[0].done && p.gifs[2].freeWorkers[0].done);
        assert.deepEqual(p.revoked, ["blob:2", "blob:1", "blob:3"]);
    });
}

test("按钮外松手、失焦、页面离开和编码错误均停止采集，后续仍能截图", () => {
    const p = mount(false);
    for (const event of ["mouseup", "blur", "pagehide"]) {
        p.down(); p.tick(83); p.window.fire(event); p.up(800);
        assert.equal(p.intervals.size, 0);
    }
    assert.equal(p.urls.length + p.downloads.length, 0);
    p.down(); p.up(850);
    const gif = p.gifs[0];
    gif.activeWorkers[0].onerror();
    assert.ok(gif.activeWorkers[0].done && gif.freeWorkers[0].done);
    assert.deepEqual(p.revoked, ["blob:1"]);
    p.down(); p.up(40);
    assert.deepEqual(p.downloads, [["png:1", "【直播】时间"]]);
});

test("重新按下取消旧任务，过期回调及已断开的视频不能导出旧画面", () => {
    const p = mount(false);
    p.down(); p.up(900);
    const old = p.gifs[0];
    p.down();
    assert.ok(old.activeWorkers[0].done && old.freeWorkers[0].done);
    old.finish();
    p.video.isConnected = false;
    p.tick(83); p.up(900);
    assert.deepEqual([p.intervals.size, p.downloads.length], [0, 0]);
});

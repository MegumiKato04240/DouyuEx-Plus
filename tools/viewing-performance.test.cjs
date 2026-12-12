const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'viewing-performance.js'), 'utf8');
const pure = vm.runInNewContext(source + '\ndouyuExPlaybackSample;');

function ranges(entries) {
    return {length: entries.length, start: i => entries[i][0], end: i => entries[i][1]};
}
function video(extra = {}) {
    return Object.assign({
        currentSrc: 'live.flv', currentTime: 5, videoWidth: 1920, videoHeight: 1080,
        paused: false, ended: false, seeking: false, readyState: 4, error: null,
        buffered: ranges([[0, 10]]), quality: {totalVideoFrames: 100, droppedVideoFrames: 4},
        getVideoPlaybackQuality() { return this.quality; }
    }, extra);
}

test('first observation has no invented FPS; later samples report frame changes and cumulative drops', () => {
    const v = video();
    const first = pure(v, null, 0);
    assert.equal(first.fps, null);
    assert.equal(first.bufferSeconds, 5);
    assert.equal(first.width, 1920);
    v.quality = {totalVideoFrames: 160, droppedVideoFrames: 5};
    const second = pure(v, first, 1000);
    assert.equal(second.fps, 60);
    assert.equal(second.dropPercent, 3.125);
    assert.equal(second.droppedFrames, 5);
    assert.equal(second.status, '播放中');
    assert.equal(pure(v, second, 2000).fps, 0);
});

test('node replacement, source changes and frame counter resets establish a fresh baseline', () => {
    const v = video();
    const first = pure(v, null, 0);
    assert.equal(pure(video({quality: {totalVideoFrames: 200, droppedVideoFrames: 6}}), first, 1000).fps, null);
    v.currentSrc = 'replacement.flv';
    assert.equal(pure(v, first, 1000).fps, null);
    v.currentSrc = 'live.flv';
    v.quality = {totalVideoFrames: 5, droppedVideoFrames: 0};
    assert.equal(pure(v, first, 1000).fps, null);
});

test('pause, seeking, end and long sampling gaps never yield a misleading interval FPS', () => {
    for (const state of [{paused: true}, {seeking: true}, {ended: true}]) {
        const v = video();
        const first = pure(v, null, 0);
        Object.assign(v, state, {quality: {totalVideoFrames: 160, droppedVideoFrames: 5}});
        const second = pure(v, first, 1000);
        assert.equal(second.fps, null);
        v.paused = v.seeking = v.ended = false;
        assert.equal(pure(v, second, 2000).fps, null);
    }
    const v = video();
    const first = pure(v, null, 0);
    assert.equal(pure(v, first, 6000).fps, null);
    assert.equal(pure(v, first, -1000).fps, null);
});

test('buffer seconds use the current contiguous range rather than the distant final range', () => {
    const v = video({buffered: ranges([[0, 10], [100, 120]])});
    assert.equal(pure(v, null, 0).bufferSeconds, 5);
    v.currentTime = 50;
    assert.equal(pure(v, null, 0).bufferSeconds, 0);
    v.currentTime = 110;
    assert.equal(pure(v, null, 0).bufferSeconds, 10);
    v.buffered = ranges([]);
    assert.equal(pure(v, null, 0).bufferSeconds, 0);
});

test('unavailable and throwing browser metrics remain unavailable; invalid ratios are not invented', () => {
    const v = video({videoWidth: 0, videoHeight: 0, getVideoPlaybackQuality: undefined, buffered: undefined});
    const unknown = pure(v, null, 0);
    assert.equal(unknown.width, null);
    assert.equal(unknown.totalFrames, null);
    assert.equal(unknown.dropPercent, null);
    assert.equal(unknown.bufferSeconds, null);
    v.getVideoPlaybackQuality = () => { throw Error('not supported'); };
    v.buffered = {length: 1, start() { throw Error('range changed'); }, end() { return 10; }};
    assert.equal(pure(v, null, 0).bufferSeconds, null);
    assert.equal(pure(v, null, 0).droppedFrames, null);
    v.getVideoPlaybackQuality = () => ({totalVideoFrames: 0, droppedVideoFrames: 0});
    assert.equal(pure(v, null, 0).dropPercent, null);
    v.getVideoPlaybackQuality = () => ({totalVideoFrames: 1, droppedVideoFrames: 2});
    assert.equal(pure(v, null, 0).dropPercent, null);
    assert.equal(pure(null, null, 0).status, '等待播放器');
});

function panelFixture() {
    class Element {
        constructor(tag) {
            this.tagName = tag.toUpperCase(); this.style = {}; this.children = [];
            this.attributes = {}; this.listeners = new Map(); this.parentElement = null; this.hidden = false;
        }
        setAttribute(key, value) { this.attributes[key] = value; }
        appendChild(child) { child.remove(); this.children.push(child); child.parentElement = this; return child; }
        append(...children) { children.forEach(child => this.appendChild(child)); }
        remove() {
            if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this);
            this.parentElement = null;
        }
        addEventListener(type, handler) { this.listeners.set(type, handler); }
    }
    const handlers = new Map(), intervals = new Map();
    let time = 0, serial = 0;
    const document = {
        hidden: false, createElement: tag => new Element(tag),
        addEventListener: (name, handler) => handlers.set(name, handler),
        removeEventListener: (name, handler) => { if (handlers.get(name) === handler) handlers.delete(name); }
    };
    const create = vm.runInNewContext(source + '\ndouyuExCreatePerformancePanel;', {
        document, performance: {now: () => time},
        setInterval: handler => { intervals.set(++serial, handler); return serial; },
        clearInterval: id => intervals.delete(id)
    });
    return {create, document, handlers, intervals, host: new Element('div'), advance: value => { time = value; }};
}

test('panel is opt in, stops polling when closed or hidden, resumes with a fresh baseline, and cleans up', () => {
    const f = panelFixture(), v = video();
    const panel = f.create({getVideo: () => v, getHost: () => f.host});
    assert.equal(f.intervals.size, 0);
    assert.equal(f.host.children.length, 0);
    panel.setVisible(true);
    assert.equal(f.intervals.size, 1);
    assert.equal(f.host.children[0].hidden, false);
    v.quality.totalVideoFrames = 160;
    f.advance(1000);
    assert.equal(panel.sample().fps, 60);
    f.document.hidden = true;
    f.handlers.get('visibilitychange')();
    assert.equal(f.intervals.size, 0);
    f.document.hidden = false;
    f.advance(10000);
    f.handlers.get('visibilitychange')();
    assert.equal(f.intervals.size, 1);
    assert.equal(panel.sample().fps, null);
    panel.setVisible(false);
    assert.equal(f.intervals.size, 0);
    assert.equal(f.host.children[0].hidden, true);
    panel.destroy();
    assert.equal(f.handlers.size, 0);
    assert.equal(f.host.children.length, 0);
    panel.setVisible(true);
    assert.equal(f.intervals.size, 0);
});

test('close button consumes its click, invokes onClose, and never touches playback controls', () => {
    const f = panelFixture(), v = video();
    let closes = 0, prevented = 0, stopped = 0;
    const panel = f.create({getVideo: () => v, getHost: () => f.host, onClose: () => closes++});
    panel.setVisible(true);
    const close = f.host.children[0].children[0].children[1];
    assert.equal(close.attributes['aria-label'], '关闭播放性能面板');
    close.listeners.get('click')({preventDefault: () => prevented++, stopPropagation: () => stopped++});
    assert.equal(closes, 1);
    assert.equal(prevented, 1);
    assert.equal(stopped, 1);
    assert.equal(f.intervals.size, 0);
    assert.equal(v.currentTime, 5);
    assert.equal(v.paused, false);
    panel.destroy();
});

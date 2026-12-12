const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, 'viewing-recovery.js'), 'utf8');

class FakeVideo {
    constructor() {
        this.currentTime = 10;
        this.paused = false;
        this.ended = false;
        this.seeking = false;
        this.playbackRate = 1;
        this.volume = 0.13;
        this.muted = true;
        this.playCalls = 0;
        this.listeners = new Map();
        this.buffered = { length: 1, start: () => 0, end: () => 20 };
    }
    addEventListener(name, handler) {
        if (!this.listeners.has(name)) this.listeners.set(name, new Set());
        this.listeners.get(name).add(handler);
    }
    removeEventListener(name, handler) { this.listeners.get(name)?.delete(handler); }
    emit(name) { for (const handler of this.listeners.get(name) || []) handler(); }
    play() { this.playCalls++; return Promise.resolve(); }
}

function fixture(extra = {}) {
    let time = 0;
    const environment = { video: new FakeVideo(), visible: true, online: true, enabled: true, room: 'live' };
    const messages = [];
    let reloads = 0;
    const context = { console, setInterval: () => 7, clearInterval: () => {} };
    vm.runInNewContext(source, context);
    const recovery = context.douyuExCreatePlaybackRecovery({
        getVideo: () => environment.video,
        getRoomState: () => environment.room,
        isEnabled: () => environment.enabled,
        isVisible: () => environment.visible,
        isOnline: () => environment.online,
        now: () => time,
        autoStart: false,
        onStatus: text => messages.push(text),
        reloadPlayer: () => { reloads++; return true; },
        ...extra
    });
    function step(ms, progress = 0) {
        time += ms;
        if (environment.video) environment.video.currentTime += progress;
        recovery.tick();
    }
    recovery.tick();
    return { environment, recovery, messages, step, get reloads() { return reloads; } };
}
function played(f) { f.step(1000, 1); assert.equal(f.recovery.getState().observedPlayback, true); }

test('does not touch a player that has never advanced', () => {
    const f = fixture();
    f.step(120000);
    assert.equal(f.environment.video.playCalls, 0);
    assert.equal(f.reloads, 0);
    assert.equal(f.recovery.getState().status, 'warming-up');
});

test('recovers only after 12 seconds of observed stalled playback and reports real progress', () => {
    const f = fixture();
    played(f);
    f.step(11999);
    assert.equal(f.environment.video.playCalls, 0);
    f.step(1);
    assert.equal(f.environment.video.playCalls, 1);
    assert.equal(f.environment.video.currentTime, 19.8);
    assert.equal(f.reloads, 0);
    assert.equal(f.recovery.getState().consecutiveAttempts, 1);
    f.step(1000);
    assert.equal(f.recovery.getState().consecutiveAttempts, 1, 'the recovery seek is not proof of playing');
    f.step(1000, 0.5);
    assert.equal(f.recovery.getState().consecutiveAttempts, 0);
    assert.equal(f.messages.at(-1), '播放画面已恢复');
});

test('honors user pause and starts a fresh observation window after resume', () => {
    const f = fixture();
    played(f);
    f.environment.video.paused = true;
    f.environment.video.emit('pause');
    f.step(60000);
    assert.equal(f.environment.video.playCalls, 0);
    assert.equal(f.reloads, 0);
    f.environment.video.paused = false;
    f.environment.video.emit('play');
    f.step(60000);
    assert.equal(f.environment.video.playCalls, 0);
    f.step(11999);
    assert.equal(f.environment.video.playCalls, 0);
    f.step(1);
    assert.equal(f.environment.video.playCalls, 1);
});

for (const [key, blockedValue, activeValue] of [
    ['visible', false, true], ['online', false, true],
    ['room', 'offline', 'live'], ['room', 'unknown', 'live'],
    ['enabled', false, true]
]) {
    test(`does not recover while ${key}=${blockedValue} or immediately after the gap`, () => {
        const f = fixture();
        played(f);
        f.environment[key] = blockedValue;
        f.step(60000);
        assert.equal(f.environment.video.playCalls, 0);
        f.environment[key] = activeValue;
        f.step(60000);
        assert.equal(f.environment.video.playCalls, 0);
        f.step(1000, 1);
        f.step(12000);
        assert.equal(f.environment.video.playCalls, 1);
    });
}

test('does not intervene during seeking or count seeking time toward a stall', () => {
    const f = fixture();
    played(f);
    f.environment.video.seeking = true;
    f.environment.video.emit('seeking');
    f.step(40000);
    assert.equal(f.environment.video.playCalls, 0);
    f.environment.video.seeking = false;
    f.environment.video.emit('seeked');
    f.step(1000);
    f.step(11999);
    assert.equal(f.environment.video.playCalls, 0);
    f.step(1);
    assert.equal(f.environment.video.playCalls, 1);
});

test('never crosses a buffer gap or seeks into a different buffered range', () => {
    const f = fixture();
    f.environment.video.buffered = { length: 2, start: i => i ? 50 : 0, end: i => i ? 80 : 10.9 };
    played(f);
    f.step(12000);
    assert.equal(f.environment.video.currentTime, 11);
    assert.equal(f.environment.video.playCalls, 1);
});

test('waits 30 seconds before escalating and stops after three unsuccessful actions', () => {
    const f = fixture();
    played(f);
    f.step(12000);
    f.step(29999);
    assert.equal(f.reloads, 0);
    f.step(1);
    assert.equal(f.reloads, 1);
    f.step(30000);
    assert.equal(f.reloads, 2);
    f.step(12000);
    assert.equal(f.recovery.getState().blocked, true);
    f.step(600000);
    assert.equal(f.reloads, 2, 'a long unsuccessful stall does not retry forever');
    f.step(1000, 1);
    assert.equal(f.recovery.getState().blocked, false);
});

test('also enforces three actions within five minutes across separately recovered stalls', () => {
    const f = fixture();
    played(f);
    for (let attempt = 0; attempt < 3; attempt++) {
        f.step(attempt ? 30000 : 12000);
        assert.equal(f.environment.video.playCalls, attempt + 1);
        f.step(1000, 1);
    }
    f.step(30000);
    assert.equal(f.environment.video.playCalls, 3);
    assert.equal(f.recovery.getState().blocked, true);
});

test('keeps mute, volume and playback speed when a recovery refresh replaces the node', () => {
    const f = fixture();
    played(f);
    f.environment.video.playbackRate = 1.25;
    const original = f.environment.video;
    f.step(12000);
    f.step(30000);
    const replacement = new FakeVideo();
    replacement.volume = 1;
    replacement.muted = false;
    replacement.playbackRate = 1;
    f.environment.video = replacement;
    f.step(1000);
    assert.equal(replacement.muted, true);
    assert.equal(replacement.volume, 0.13);
    assert.equal(replacement.playbackRate, 1.25);
    assert.equal(original.listeners.get('pause').size, 0);
    f.step(1000, 1);
    assert.equal(f.messages.at(-1), '播放画面已恢复');
});

test('does not autoplay a paused replacement or restore settings after a deliberate pause', () => {
    const f = fixture();
    played(f);
    f.step(12000);
    f.step(30000);
    f.environment.video.paused = true;
    f.environment.video.emit('pause');
    const replacement = new FakeVideo();
    replacement.paused = true;
    replacement.volume = 0.8;
    replacement.muted = false;
    f.environment.video = replacement;
    f.step(1000);
    f.step(60000);
    assert.equal(replacement.playCalls, 0);
    assert.equal(replacement.volume, 0.8);
    assert.equal(replacement.muted, false);
});

test('a missing native refresh control stops retries without changing src or loading video', () => {
    const f = fixture({ reloadPlayer: () => false });
    played(f);
    f.step(12000);
    f.step(30000);
    assert.equal(f.recovery.getState().status, 'blocked');
    assert.match(f.messages.at(-1), /没有可用/);
    f.step(600000);
    assert.equal(f.environment.video.playCalls, 1);
});

test('destroy removes timers and listeners and makes future ticks inert', () => {
    const f = fixture();
    played(f);
    const original = f.environment.video;
    f.recovery.destroy();
    f.step(60000);
    assert.equal(original.playCalls, 0);
    assert.equal(f.recovery.getState().status, 'destroyed');
    assert.equal([...original.listeners.values()].reduce((sum, handlers) => sum + handlers.size, 0), 0);
});

test('the default scheduler runs once a second and is removed on destroy', () => {
    const scheduled = [], cleared = [];
    const context = {
        console, performance: { now: () => 0 },
        setInterval: (handler, interval) => { scheduled.push({ handler, interval }); return 23; },
        clearInterval: id => cleared.push(id)
    };
    vm.runInNewContext(source, context);
    const recovery = context.douyuExCreatePlaybackRecovery({
        getVideo: () => null, getRoomState: () => 'live', isEnabled: () => true
    });
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0].interval, 1000);
    scheduled[0].handler();
    recovery.destroy();
    recovery.destroy();
    assert.deepEqual(cleared, [23]);
});

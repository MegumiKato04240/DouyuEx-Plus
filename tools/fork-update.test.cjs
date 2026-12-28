// 用途：测试 tools/fork-update.js 的版本比对、Release 响应校验与缓存冷却逻辑；属于工具栏更新按钮优化。
const test = require("node:test");
const assert = require("node:assert/strict");
const {
    normalizeVersion,
    compareVersions,
    parseLatestRelease,
    parseVersionText,
    downloadLinks,
    readFreshCache,
} = require("./fork-update.js");

test("normalizeVersion strips leading v and rejects unsafe or malformed tags", () => {
    assert.equal(normalizeVersion("v2026.12.12.03"), "2026.12.12.03");
    assert.equal(normalizeVersion(" 2026.12.12.02 "), "2026.12.12.02");
    assert.equal(normalizeVersion("V2026.12.12.10"), "2026.12.12.10");
    assert.equal(normalizeVersion("v1.2<script>"), "");
    assert.equal(normalizeVersion("latest"), "");
    assert.equal(normalizeVersion("2026"), "");
    assert.equal(normalizeVersion(null), "");
});

test("compareVersions compares numeric segments accurately", () => {
    assert.equal(compareVersions("v2026.12.12.03", "2026.12.12.02"), 1);
    assert.equal(compareVersions("2026.12.12.10", "2026.12.12.09"), 1);
    assert.equal(compareVersions("v2026.12.12.02", "2026.12.12.02"), 0);
    assert.equal(compareVersions("2026.12.12.01", "2026.12.12.02"), -1);
    assert.equal(compareVersions("2026.12.12.02.1", "2026.12.12.02"), 1);
    assert.equal(compareVersions("bad", "2026.12.12.02"), 0);
});

test("parseLatestRelease accepts valid uploaded release and rejects draft, prerelease or missing asset", () => {
    const valid = JSON.stringify({
        tag_name: "v2026.12.12.03",
        draft: false,
        prerelease: false,
        assets: [{ name: "douyuex.user.js", state: "uploaded" }],
    });
    assert.deepEqual(parseLatestRelease(valid), {
        version: "2026.12.12.03",
        tagName: "v2026.12.12.03",
    });

    assert.equal(parseLatestRelease({ tag_name: "v2026.12.12.03", draft: true }), null);
    assert.equal(parseLatestRelease({ tag_name: "v2026.12.12.03", prerelease: true }), null);
    assert.equal(parseLatestRelease({ tag_name: "v2026.12.12.03" }), null);
    assert.equal(parseLatestRelease({ tag_name: "v2026.12.12.03", assets: [] }), null);
    assert.equal(parseLatestRelease({ tag_name: "v2026.12.12.03", assets: [{ name: "other.js", state: "uploaded" }] }), null);
    assert.equal(parseLatestRelease({ tag_name: "v2026.12.12.03", assets: [{ name: "douyuex.user.js", state: "starter" }] }), null);
    assert.equal(parseLatestRelease("{not json"), null);
});

const releases = "https://github.com/example/DouyuEx-Plus/releases";
const direct = releases + "/latest/download/douyuex.user.js";
const hrefs = html => Array.from(html.matchAll(/href="([^"]+)"/g), match => match[1]);

test("手动下载保留 GitHub 直连，GHProxy 和更新说明使用已发布的标签", () => {
    const html = downloadLinks(direct, "v2026.12.28.01");
    assert.deepEqual(hrefs(html), [
        direct,
        "https://gh-proxy.com/" + releases + "/download/v2026.12.28.01/douyuex.user.js",
        releases + "/tag/v2026.12.28.01",
    ]);
    assert.match(html, /GHProxy 加速/);
    assert.match(html, /第三方镜像/);
    assert.equal(html.match(/rel="noopener noreferrer"/g).length, 3);
});

test("检查失败、缓存或不可信标签使用 latest，不从响应拼入任意地址", () => {
    for (const tag of [undefined, null, 'v1.2"><img>', 'v1.2/other', 'v1.2?x=1']) {
        const html = downloadLinks(direct, tag);
        assert.deepEqual(hrefs(html), [direct, "https://gh-proxy.com/" + direct, releases + "/latest"]);
        assert.doesNotMatch(html, /<img/);
    }
    for (const url of ["", "none", direct.replace("github.com", "github.com.invalid"), direct + "?x=1"]) {
        assert.equal(downloadLinks(url), "");
    }
});

test("readFreshCache honors cooldown window and rejects stale or invalid cache", () => {
    const now = 1_700_000_000_000;
    assert.deepEqual(
        readFreshCache({ checkedAt: now - 10_000, latestVersion: "v2026.12.12.03" }, now, 60_000),
        { checkedAt: now - 10_000, latestVersion: "2026.12.12.03" }
    );
    assert.equal(readFreshCache({ checkedAt: now - 60_000, latestVersion: "2026.12.12.03" }, now, 60_000), null);
    assert.equal(readFreshCache({ checkedAt: now + 5_000, latestVersion: "2026.12.12.03" }, now, 60_000), null);
    assert.equal(readFreshCache({ checkedAt: now - 1_000, latestVersion: "<b>bad</b>" }, now, 60_000), null);
    assert.equal(readFreshCache(null, now, 60_000), null);
});

test("parseVersionText accepts plain version file and rejects HTML or oversized payloads", () => {
    assert.deepEqual(parseVersionText("2026.12.12.04\n"), {
        version: "2026.12.12.04",
        tagName: "v2026.12.12.04",
    });
    assert.equal(parseVersionText("<html>404 Not Found</html>"), null);
    assert.equal(parseVersionText("2026.12.12.04" + " ".repeat(80)), null);
});

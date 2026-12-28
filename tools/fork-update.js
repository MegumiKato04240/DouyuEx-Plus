// 用途：DouyuEx 适配版 GitHub Fork Release 更新检查、版本比对与缓存判定逻辑；属于工具栏更新按钮优化。
(function (root) {
    "use strict";

    const VERSION_RE = /^v?(\d+(?:\.\d+)+)$/i;
    const DEFAULT_COOLDOWN_MS = 30 * 60 * 1000;

    function normalizeVersion(raw) {
        if (typeof raw !== "string") return "";
        const m = raw.trim().match(VERSION_RE);
        return m ? m[1] : "";
    }

    function compareVersions(a, b) {
        const na = normalizeVersion(a);
        const nb = normalizeVersion(b);
        if (!na || !nb) return 0;
        const pa = na.split(".").map(Number);
        const pb = nb.split(".").map(Number);
        const len = Math.max(pa.length, pb.length);
        for (let i = 0; i < len; i++) {
            const va = pa[i] || 0;
            const vb = pb[i] || 0;
            if (va > vb) return 1;
            if (va < vb) return -1;
        }
        return 0;
    }

    function parseLatestRelease(payload, assetName = "douyuex.user.js") {
        let data = payload;
        if (typeof payload === "string") {
            try {
                data = JSON.parse(payload);
            } catch {
                return null;
            }
        }
        if (!data || typeof data !== "object") return null;
        if (data.draft === true || data.prerelease === true) return null;
        const version = normalizeVersion(data.tag_name);
        if (!version) return null;
        if (!Array.isArray(data.assets) || !data.assets.some(a => a?.name === assetName && a.state === "uploaded")) return null;
        return { version, tagName: data.tag_name.trim() };
    }

    function parseVersionText(text) {
        if (typeof text !== "string" || text.length > 64) return null;
        const version = normalizeVersion(text);
        if (!version) return null;
        return { version, tagName: "v" + version };
    }

    // 代理仅用于手动点击；版本检查和油猴自动更新仍走 GitHub。
    function downloadLinks(downloadURL, tagName = "") {
        const match = /^(https:\/\/github\.com\/[\w-]+\/[\w.-]+\/releases)\/latest\/download\/douyuex\.user\.js$/.exec(downloadURL);
        if (!match) return "";
        const releases = match[1];
        // 已确认发布的版本走固定标签，避免镜像的 latest 缓存滞后。
        const tag = normalizeVersion(tagName) ? tagName.trim() : "";
        const asset = tag ? `${releases}/download/${tag}/douyuex.user.js` : downloadURL;
        const notes = tag ? `${releases}/tag/${tag}` : `${releases}/latest`;
        const attrs = 'target="_blank" rel="noopener noreferrer"';
        return [
            `<a href="${downloadURL}" ${attrs}>GitHub 直连</a>`,
            `<a href="https://gh-proxy.com/${asset}" ${attrs} title="第三方镜像，仅用于本次下载；请核对发布页的 SHA-256">GHProxy 加速</a>`,
            `<a href="${notes}" ${attrs}>更新说明</a>`,
        ].join(" · ");
    }

    function readFreshCache(cache, now, cooldownMs = DEFAULT_COOLDOWN_MS) {
        if (!cache || typeof cache !== "object") return null;
        const checkedAt = Number(cache.checkedAt);
        const latestVersion = normalizeVersion(cache.latestVersion);
        if (!Number.isFinite(checkedAt) || !latestVersion) return null;
        if (now < checkedAt || now - checkedAt >= cooldownMs) return null;
        return { checkedAt, latestVersion };
    }

    const api = {
        DEFAULT_COOLDOWN_MS,
        normalizeVersion,
        compareVersions,
        parseLatestRelease,
        parseVersionText,
        downloadLinks,
        readFreshCache,
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    } else if (root) {
        root.douyuExForkUpdate = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this);

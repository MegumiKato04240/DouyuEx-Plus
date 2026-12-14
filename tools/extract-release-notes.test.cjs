// 用途：测试 tools/extract-release-notes.cjs 的标签校验、CHANGELOG 段落提取与 SHA-256 生成逻辑。
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeTagVersion,
  extractChangelogSection,
  buildReleaseNotes,
} = require("./extract-release-notes.cjs");

test("normalizeTagVersion validates release tag format strictly", () => {
  assert.equal(normalizeTagVersion("v2026.12.12.05"), "2026.12.12.05");
  assert.equal(normalizeTagVersion("2026.12.12.05"), "");
  assert.equal(normalizeTagVersion("v1.0.0"), "");
});

test("extractChangelogSection pulls only the matching release section", () => {
  const sample = [
    "# 更新日志",
    "",
    "## [v2026.12.12.05](https://example.com) - 2026-12-12",
    "",
    "### 优化",
    "- 消灭无上限定时器",
    "",
    "---",
    "",
    "## [v2026.12.12.04](https://example.com) - 2026-12-12",
    "",
    "- 旧版内容",
  ].join("\n");
  const sec = extractChangelogSection(sample, "v2026.12.12.05");
  assert.ok(sec.includes("消灭无上限定时器"));
  assert.ok(!sec.includes("旧版内容"));
  assert.equal(extractChangelogSection(sample, "v2099.01.01.01"), "");
});

test("buildReleaseNotes embeds changelog, download URL, and exact SHA-256", () => {
  const sample = "## [v2026.12.12.05](https://example.com) - 2026-12-12\n\n- 新增自动发版\n";
  const notes = buildReleaseNotes({
    tag: "v2026.12.12.05",
    owner: "MegumiKato04240",
    changelogText: sample,
    scriptBuffer: Buffer.from("hello-douyuex", "utf8"),
  });
  assert.ok(notes.includes("新增自动发版"));
  assert.ok(notes.includes("https://github.com/MegumiKato04240/DouyuEx-Plus/releases/latest/download/douyuex.user.js"));
  assert.ok(notes.includes("大小：13 字节"));
  assert.match(notes, /SHA-256：`[A-F0-9]{64}`/);
  assert.throws(() => buildReleaseNotes({ tag: "v2026.12.12.99", owner: "MegumiKato04240", changelogText: sample, scriptBuffer: Buffer.from("x") }), /Missing CHANGELOG/);
});

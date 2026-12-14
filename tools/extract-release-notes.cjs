// 用途：自动发版流水线辅助脚本——校验 Tag 与源码版本一致、从 CHANGELOG.md 提取本版说明并附带 SHA-256 与一键安装信息。
const crypto = require("node:crypto");
const fs = require("node:fs");

function normalizeTagVersion(tag) {
  const m = String(tag || "").trim().match(/^v(\d{4}\.\d{2}\.\d{2}\.\d{2})$/);
  return m ? m[1] : "";
}

function extractChangelogSection(changelogText, tag) {
  const normalized = String(changelogText || "").replace(/\r\n/g, "\n");
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const startRe = new RegExp(`^## \\[${escaped}\\][^\\n]*\\n`, "m");
  const startMatch = normalized.match(startRe);
  if (!startMatch) return "";
  const bodyStart = startMatch.index + startMatch[0].length;
  const rest = normalized.slice(bodyStart);
  const nextIdx = rest.search(/\n---\n|\n## \[/);
  return (nextIdx >= 0 ? rest.slice(0, nextIdx) : rest).trim();
}

function buildReleaseNotes({ tag, owner, changelogText, scriptBuffer }) {
  const version = normalizeTagVersion(tag);
  if (!version) throw new Error(`Invalid release tag: ${tag}`);
  if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(String(owner || ""))) {
    throw new Error(`Invalid GitHub owner: ${owner}`);
  }
  const section = extractChangelogSection(changelogText, tag);
  if (!section) {
    throw new Error(`Missing CHANGELOG section for ${tag}`);
  }
  const sha256 = crypto.createHash("sha256").update(scriptBuffer).digest("hex").toUpperCase();
  const downloadURL = `https://github.com/${owner}/DouyuEx-Plus/releases/latest/download/douyuex.user.js`;
  return [
    section,
    "",
    "## 📦 安装与升级",
    `- **一键安装 / 升级**：[douyuex.user.js](${downloadURL})（独立标识 \`DouyuEx-Plus\`，若此前装过旧版请先在 Tampermonkey 移除旧脚本再安装）`,
    "- **已安装 DouyuEx-Plus 的用户**：在 Tampermonkey 中点「检查更新」，或点击直播间工具栏最右侧蓝色云朵图标即可升级。",
    "",
    "## 🔐 校验信息",
    "- 文件名：`douyuex.user.js`",
    `- 大小：${scriptBuffer.length} 字节`,
    `- SHA-256：\`${sha256}\``,
    "",
  ].join("\n");
}

if (require.main === module) {
  const [tag, changelogPath, scriptPath, owner, outPath] = process.argv.slice(2);
  if (!tag || !changelogPath || !scriptPath || !owner || !outPath) {
    throw new Error("Usage: node tools/extract-release-notes.cjs <tag> <changelog> <script> <owner> <out>");
  }
  const version = normalizeTagVersion(tag);
  if (!version) throw new Error(`Tag must match vYYYY.MM.DD.NN, got: ${tag}`);
  const builtVersion = fs.readFileSync("dist/douyuex_version.txt", "utf8").trim();
  if (builtVersion !== version) {
    throw new Error(`Tag version (${version}) does not match built version (${builtVersion})`);
  }
  const notes = buildReleaseNotes({
    tag,
    owner,
    changelogText: fs.readFileSync(changelogPath, "utf8"),
    scriptBuffer: fs.readFileSync(scriptPath),
  });
  fs.writeFileSync(outPath, notes, "utf8");
  console.log(`Generated release notes for ${tag} (${notes.length} chars)`);
}

module.exports = {
  normalizeTagVersion,
  extractChangelogSection,
  buildReleaseNotes,
};

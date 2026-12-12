const assert = require("node:assert/strict");
const fs = require("node:fs");

const scriptPath = process.argv[2];
if (!scriptPath) throw Error("Pass the built userscript path");

const script = fs.readFileSync(scriptPath, "utf8");
const sourceVersion = fs.readFileSync("src/packages/Update/Update.js", "utf8")
  .match(/var curVersion = "([^"]+)"/)?.[1];
const metadata = key => script.match(new RegExp(`^// @${key}\\s+(.+)$`, "m"))?.[1].trim();

assert.ok(sourceVersion, "source version exists");
assert.equal(metadata("version"), sourceVersion, "userscript version matches source");
assert.equal(script.match(/var curVersion = "([^"]+)"/)?.[1], sourceVersion);
assert.equal(metadata("name"), "DouyuEx-斗鱼直播间增强插件");
assert.ok(metadata("namespace"));
assert.equal(metadata("downloadURL"), metadata("updateURL"));
assert.match(metadata("updateURL"), /^(none|https:\/\/github\.com\/[\w.-]+\/douyuEx\/releases\/latest\/download\/douyuex\.user\.js)$/);
assert.doesNotMatch(script, /fkbuff|CS饰品议价交流工具/i);
assert.ok(script.includes("ex-viewing-dialog"));
assert.match(script, /function Arena_enter\(/);

console.log(`Release checks passed for DouyuEx ${sourceVersion}`);

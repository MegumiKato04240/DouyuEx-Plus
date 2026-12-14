# 维护、构建与上游同步指南

本文档面向本项目（`MegumiKato04240/DouyuEx-Plus`，默认分支 `adapted`）的日常开发、构建验证、上游同步与版本发布。

## 环境要求

- Node.js 20+（CI 使用 Node.js 22 LTS）
- npm（随 Node.js 附带）

## NPM 脚本说明

| 命令 | 作用 |
| :--- | :--- |
| `npm run build:upstream` | 仅执行 `build.js`，从 `src/` 编译上游包体到 `dist/douyuex.js` 与 `dist/douyuex.user.js` |
| `npm run build` | 依次执行上游编译、应用 `tools/adapt-upstream-latest.cjs` 适配器、运行 `tools/check-release.cjs` 发布守卫 |
| `npm test` | 使用 `node --test` 运行全部单元测试（Arena 主队、观赛设置/恢复/性能面板、Fork 更新检查） |

## 环境变量

- `DOUYUEX_GITHUB_OWNER`：指定发布仓库的 GitHub 用户名（例如 `MegumiKato04240`）。
  - 设置后，构建产物会自动写入：
    - `@connect api.github.com`
    - `@downloadURL https://github.com/<owner>/DouyuEx-Plus/releases/latest/download/douyuex.user.js`
    - `@updateURL https://github.com/<owner>/DouyuEx-Plus/releases/latest/download/douyuex.user.js`
    - 工具栏云朵更新按钮与自动检查均指向该仓库的最新 Release。
  - 未设置时，生成纯本地版（`@updateURL none`），不请求 GitHub API。

## 适配器与发布守卫机制

适配逻辑集中在 `tools/` 下，尽量减少对 `src/` 的侵入，以降低同步上游 `master` 时的合并冲突：

- `tools/adapt-upstream-latest.cjs`：对 `dist/douyuex.js` 施加精确补丁；若上游修改了目标函数签名或推广模块结构，脚本会主动抛出错误并中止构建，避免静默失效。
- `tools/check-release.cjs`：构建后自动校验版本号一致性、元数据字段、无 FKBUFF 残留、无旧版 `douyuex.com` 更新地址残留、观赛与 Arena 关键入口存在。

## 同步上游与发布流程

1. 拉取上游 `master` 更新并合入 `adapted`：
   ```bash
   git fetch origin master
   git checkout adapted
   git merge origin/master
   ```
2. 若需递增适配版本号，同步更新两处版本号：
   - `src/main.js` 中的 `// @version`
   - `src/packages/Update/Update.js` 中的 `var curVersion`
3. 执行完整构建、语法检查与测试：
   ```bash
   DOUYUEX_GITHUB_OWNER=MegumiKato04240 npm run build
   node --check dist/douyuex.user.js
   npm test
   ```
4. 更新 `CHANGELOG.md`（添加对应的 `## [vYYYY.MM.DD.NN]` 章节），提交并推送 `adapted` 分支与标签：
   ```bash
   git tag -a v2026.12.12.xx -m "DouyuEx adapted 2026.12.12.xx"
   git push fork adapted
   git push fork v2026.12.12.xx
   ```
5. 推送 `v*` 标签后，`.github/workflows/release.yml` 会自动完成构建、全量单元测试、版本一致性校验、提取 `CHANGELOG.md` 说明与 SHA-256，并自动发布带 `douyuex.user.js` 附件的 GitHub Release。

## 归属与许可

本项目基于 [qianjiachun/douyuEx](https://github.com/qianjiachun/douyuEx)（MIT License）独立衍生维护，完整保留原始版权声明、上游提交历史与音频素材许可。`adapted` 分支由 [MegumiKato04240](https://github.com/MegumiKato04240) 维护，包含斗鱼 Next 新版兼容修复、WebGL 实时超分、CS 赛事音效、观赛增强工具与自动发布链路，不含 FKBUFF 推广、百度统计与周期求 Star 弹窗。

# 更新日志

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 风格记录适配版（`adapted` 分支）的主要变更。版本号延续上游 `yyyy.MM.dd.xx` 格式。

## [v2026.12.12.03](https://github.com/MegumiKato04240/douyuEx/releases/tag/v2026.12.12.03) - 2026-12-12

### 新增
- 新增 [tools/fork-update.js](tools/fork-update.js) 与单元测试 [tools/fork-update.test.cjs](tools/fork-update.test.cjs)，实现版本号规范比对、Release 资产校验及 30 分钟冷却缓存。
- 元数据自动注入 `@connect api.github.com`，避免油猴检查更新时触发额外跨域授权弹窗。

### 优化
- **工具栏云朵更新按钮（`.ex-update`）**：不再跳转已停用的原作者官网，改为实时检测本 Fork 的 GitHub Release；发现新版本时亮起红点并直接打开最新 `.user.js` 触发油猴更新，已是最新时提示并提供 Release 与重装入口，异常时提供直达兜底链接。
- **油猴菜单与启动自动检查**：全部对接本 Fork Release API，自动检查默认 30 分钟冷却，网络失败静默降级不打扰观赛。
- 加固 [tools/check-release.cjs](tools/check-release.cjs)，构建期拦截旧版 `douyuex.com` 更新地址回流。

---

## [v2026.12.12.02](https://github.com/MegumiKato04240/douyuEx/releases/tag/v2026.12.12.02) - 2026-12-12

### 新增
- **斗鱼新版（Next）布局适配**：兼容真实房号解析（如 6657 → 6979222）、新版主视频节点（`#js-player-video-first`）、新版聊天区/礼物栏/侧栏/标题控件挂载、隐藏礼物栏时播放器尺寸与全屏控制栏自动隐藏，以及未登录用户的接口容错。
- **五项观赛增强工具**：
  1. 一键观赛模式（隐藏礼物栏、右侧广告与活动挂件，保留视频、弹幕与输入框，退出后恢复原配置）；
  2. 主播放器卡顿自动恢复（播放时间停滞 12 秒先尝试缓冲区末端恢复，30 秒冷却后再尝试原生刷新，避开暂停/拖动/后台/断网/下播）；
  3. 按真实房号隔离保存设置（GM 键 `Ex_ViewingSettings`）；
  4. 可关闭的播放性能面板（分辨率、估算帧率、累计掉帧、掉帧比例、连续缓冲秒数与播放状态）；
  5. 纯视觉设置的备份与恢复（严格校验格式、大小与字段白名单，拒绝未知/原型污染字段，写入失败自动回滚，不包含账号、凭据或自动化配置）。
- **同步上游 `2026.12.10.01`（`349e4f1`）**：完整保留 Arena 场馆主队选择、主队分布、举队旗、互动语音与密集投掷批渲染优化。
- **自动化发布校验与测试**：补充 36 项单元测试与 `npm run build` 发布守卫。

### 移除
- 彻底移除工具栏独立推广模块 FKBUFF（`src/packages/Fkbuff/Fkbuff.js` 与 `initPkg_Fkbuff()`），并在适配器与发布校验中加入残留阻断。

<div align="center">
  <a href="https://github.com/MegumiKato04240/douyuEx">
    <img src="./assets/logo.svg" alt="DouyuEx Logo" width="96" height="96" />
  </a>

  <h1>DouyuEx · 斗鱼新版适配增强版</h1>

  <p>
    基于 <strong>DouyuEx</strong> 维护的斗鱼 Web 端（Next 新版布局）Tampermonkey 增强脚本<br />
    新版布局深度适配 · 五项观赛工具 · 移除推广入口 · 支持自动更新
  </p>

  <p>
    <a href="https://github.com/MegumiKato04240/douyuEx/actions/workflows/ci.yml">
      <img src="https://github.com/MegumiKato04240/douyuEx/actions/workflows/ci.yml/badge.svg?branch=adapted" alt="CI Status" />
    </a>
    <a href="https://github.com/MegumiKato04240/douyuEx/releases/latest">
      <img src="https://img.shields.io/github/v/release/MegumiKato04240/douyuEx?label=Release&color=2563eb" alt="Latest Release" />
    </a>
    <a href="https://github.com/MegumiKato04240/douyuEx/releases">
      <img src="https://img.shields.io/github/downloads/MegumiKato04240/douyuEx/total?label=Downloads&color=16a34a" alt="Downloads" />
    </a>
    <a href="./LICENSE">
      <img src="https://img.shields.io/github/license/MegumiKato04240/douyuEx?label=License&color=64748b" alt="MIT License" />
    </a>
  </p>

  <p>
    <strong>
      <a href="https://github.com/MegumiKato04240/douyuEx/releases/latest/download/douyuex.user.js">⬇️ 一键安装 / 更新脚本</a>
    </strong>
    &nbsp;·&nbsp;
    <a href="https://github.com/MegumiKato04240/douyuEx/releases">📦 Releases 发布页</a>
    &nbsp;·&nbsp;
    <a href="./CHANGELOG.md">📝 更新日志</a>
    &nbsp;·&nbsp;
    <a href="./README-ADAPTED.md">🛠️ 维护与构建指南</a>
  </p>
</div>

> [!NOTE]
> 本仓库是 [qianjiachun/douyuEx](https://github.com/qianjiachun/douyuEx) 的个人适配维护分支（Fork）。
> 默认分支 `adapted` 承载斗鱼新版页面适配、观赛功能与去推广构建；`master` 分支保持纯净，仅用于同步上游提交。

---

## ✨ 核心特性

### 1. 斗鱼新版（Next）页面适配与底层优化
- **协议级最高画质秒开**：脚本以 `@run-at document-start` 早期注入主世界，在 12 秒起播窗口内改写 `getH5Play` / `/super/stream/` 请求档位并记录每房间最高档基线（支持单次 2.2 秒预算补取与按房开关联动），尽量避免低清起播再二次切流黑屏；12 秒后完全放行手动切换清晰度。
- **新版自动网页全屏**：基于新版控制栏 SVG 图标签名（`M20 25h6v-6`）+ 进入状态校验，替代已失效的旧版类名盲点。
- **优雅 P2P 上传拦截**：使用符合规范的 `GracefulP2PBlocker`（以 `Object.defineProperties` 防御页面原型 getter 覆写），静默阻断 P2P 上传且不报 `TypeError` 或未处理 Promise 拒绝。
- **真实房号与 DOM 兼容**：自动解析真实房号（如 `6657` → `6979222`），优先绑定 `#js-player-video-first` 主视频节点；修复隐藏礼物栏时的播放器尺寸与全屏控制栏自动隐藏，以及未登录用户的接口容错。
- **体验与稳定性修复**：滚轮调音改为 300ms 防抖落盘、点击工具条外部自动收起、修复 6 处严格模式 / DOM 历史缺陷（弹幕预设反向删除、续牌与进场欢迎未声明变量、拖拽全局事件覆写、`ScriptHook` 返回值契约、开宝箱判空）。

### 2. 五项观赛增强工具
在工具栏点击 **「观赛设置」** 即可统一管理：

| 功能 | 说明 |
| :--- | :--- |
| **一键观赛模式** | 隐藏礼物栏、右侧广告、活动挂件与装饰元素，保留主视频、弹幕列表与聊天输入框；关闭后恢复个人原有设置。 |
| **卡顿自动恢复** | 默认开启。主播放器播放时间连续停滞 12 秒后，先尝试定位当前连续缓冲区末端并恢复播放；30 秒冷却后才尝试触发原生刷新。自动避开暂停、拖动、后台、断网与下播状态。 |
| **按直播间保存设置** | 基于真实房号隔离保存偏好（GM 键 `Ex_ViewingSettings`），不同直播间可独立记忆显示配置。 |
| **可关闭性能面板** | 默认关闭。按需显示分辨率、估算帧率、累计掉帧与比例、连续缓冲秒数及播放状态（注：缓冲秒数不等于端到端直播延迟）。 |
| **设置备份与恢复** | 导入/导出观赛与显示配置，严格校验字段白名单、房号格式与输入大小，写入失败自动回滚。 |

### 3. 纯净体验、CS 赛事音效、场馆优化与自动更新
- **内置 CS 赛事解说音效（6657 玩机器回放实测校准）**：移除旧版需额外安装的外部 Joysound 跳转入口，改为零外部依赖的纯原生 Web Audio DSP 音效引擎，在精灵球菜单提供 **6657 解说专调 / 深夜防爆麦护耳 / 枪声脚步细节 / 赛事现场氛围 / 原声直通** 切换、`-1 dBFS` 软限幅防破音保护与响度补偿滑块，不污染全局 `AudioContext` 且兼容切画质重建。
- **Arena 场馆零损提速与观赛手感升级**：同步上游 `2026.12.10.01` 场馆全部玩法，并在此基础上完成**不降画质的底层性能提速**（共享静态材质、冻结 93% 静态矩阵、看台分区剪枝、静看 30 FPS / 交互 60 FPS 无感节流、冷启动清晰度保护与自动回升）与**沉浸交互**（镜头阻尼、静止 4.5 秒自动淡出上下栏、双击大屏 / `F` 聚焦、`V` 视角切换、`R` 回正、`M` 静音观众声）。
- **移除推广与统计追踪**：彻底去除工具栏独立推广模块 FKBUFF 与后台百度统计代码（去除 `@antifeature tracking`），并在构建守卫中阻断残留回流。
- **抗限流双通道自动更新**：内置指向本仓库 Release 的 `@updateURL` / `@downloadURL`，工具栏最右侧蓝色云朵按钮与油猴菜单「检查更新」对接本 Fork Release API，并在遇到 GitHub 匿名 403 限流时自动回退至 `raw.githubusercontent.com` 版本文件兜底。

---

## 📦 安装与升级

### 首次安装 / 从旧本地版切换
1. 在浏览器中安装脚本管理器 [Tampermonkey](https://www.tampermonkey.net/)（Edge / Chrome / Firefox 均可）。
2. 在可访问 GitHub 的网络环境下，点击下方直链，由油猴自动拦截并确认安装：
   - **最新稳定版**：[douyuex.user.js](https://github.com/MegumiKato04240/douyuEx/releases/latest/download/douyuex.user.js)
3. 打开斗鱼直播间，点击功能入口即可使用。

> [!TIP]
> 适配版延续了原版的 `@name` 与 `@namespace`。从原版或早期本地适配版切换时，直接通过上方链接覆盖安装即可**原地保留你现有的全部设置**，不会出现重复脚本。

### 日常升级
装好本仓库 Release 版本后，后续发布新版本时可通过以下任一方式更新：
- **油猴管理器**：打开 Tampermonkey 面板或脚本设置页，点击 **检查更新**；
- **直播间工具栏**：点击工具栏最右侧的 **蓝色云朵图标**（发现新版本时图标右上角会亮红点，点击直接拉起油猴更新页）。

---

## 🗂️ 分支与目录结构

| 路径 / 分支 | 说明 |
| :--- | :--- |
| `adapted` 分支（默认） | 适配版开发与 Release 发布分支 |
| `master` 分支 | 纯净上游基线，用于拉取 `qianjiachun/douyuEx` 更新 |
| `src/` | DouyuEx 主体源码（已移除 `src/packages/Fkbuff`） |
| `tools/` | 新版兼容适配器、观赛增强模块、Fork 更新检查模块、发布守卫与单元测试 |
| `dist/` | 构建产物（`dist/douyuex.user.js` 与 Release 附件一致） |
| `assets/` | 仓库文档静态资源（如本地矢量 `logo.svg`） |

---

## 🛠️ 本地构建与测试

需要 Node.js 20+（推荐 22 LTS）。详见 [README-ADAPTED.md](./README-ADAPTED.md)。

**Windows PowerShell：**
```powershell
npm ci --ignore-scripts --no-audit --no-fund
$env:DOUYUEX_GITHUB_OWNER = "MegumiKato04240"
npm run build
npm test
```

**macOS / Linux：**
```bash
npm ci --ignore-scripts --no-audit --no-fund
DOUYUEX_GITHUB_OWNER=MegumiKato04240 npm run build
npm test
```

构建完成后，可安装脚本位于 `dist/douyuex.user.js`。若未设置 `DOUYUEX_GITHUB_OWNER`，构建产物将生成无远端更新源的纯本地版本（`@updateURL none`）。

---

## 🔒 隐私与安全边界

- **备份范围受控**：设置导入/导出仅包含观赛与视觉偏好，不包含斗鱼账号信息、Cookie、凭据、自动发言、送礼或签到配置。
- **最小网络访问**：已移除后台百度统计追踪；更新检查仅通过 `@connect api.github.com` / `raw.githubusercontent.com` 请求本仓库公开版本信息，默认 30 分钟冷却，网络异常静默降级。
- **无第三方推广**：构建校验脚本 `tools/check-release.cjs` 在每次打包与 CI 中强制拦截推广残留与失效旧源。

---

## 🙏 致谢与开源协议

- **原项目与原作者**：本项目的核心架构与基础功能归属于原作者 [qianjiachun](https://github.com/qianjiachun) 及其开源仓库 [qianjiachun/douyuEx](https://github.com/qianjiachun/douyuEx)。
- **社区优化参考致谢**：特别感谢 [xayahcore/DouyuEx-RL](https://github.com/xayahcore/DouyuEx-RL) 项目及其全体 [Contributors](https://github.com/xayahcore/DouyuEx-RL/graphs/contributors) 的优秀工程实践，本分支在以下方向参考并借鉴了其公开方案与缺陷排查思路：
  - 协议级最高画质拦截与房间档位基线设计；
  - 优雅 WebRTC P2P 拦截（`GracefulP2PBlocker`）思路；
  - 新版自动网页全屏 SVG 图标签名匹配与状态校验；
  - 严格模式 / 运行时历史缺陷排查、滚轮调音防抖写盘与点击工具条外部自动收起交互。
- **AI 协作贡献**：本分支的新版适配、观赛功能开发、测试与工程标准化由维护者与 **Google Gemini（Antigravity）** 协同完成。
- **开源协议**：本仓库代码遵循 [MIT License](./LICENSE) 开源。
- **音频素材许可**：脚本内嵌的 Arena 场馆互动音频素材沿用上游标注的原始许可（包含 CC BY-SA 等），完整声明保留在脚本文件头部与 `src/packages/Arena/assets/` 中。

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-plus1-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-plus1-light.svg" />
  <img src="./assets/hero-plus1-dark.svg" alt="DouyuEx-Plus · 快速加一弹幕 · 6657 无限接梗" width="100%" />
</picture>

<p>
  <a href="https://github.com/MegumiKato04240/DouyuEx-Plus/actions/workflows/ci.yml">
    <img src="https://github.com/MegumiKato04240/DouyuEx-Plus/actions/workflows/ci.yml/badge.svg?branch=adapted" alt="CI Status" />
  </a>
  <a href="https://github.com/MegumiKato04240/DouyuEx-Plus/releases/latest">
    <img src="https://img.shields.io/github/v/release/MegumiKato04240/DouyuEx-Plus?label=Release&color=2563eb&style=flat" alt="Latest Release" />
  </a>
  <a href="https://github.com/MegumiKato04240/DouyuEx-Plus/releases">
    <img src="https://img.shields.io/github/downloads/MegumiKato04240/DouyuEx-Plus/total?label=Downloads&color=10b981&style=flat" alt="Downloads" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/github/license/MegumiKato04240/DouyuEx-Plus?label=License&color=64748b&style=flat" alt="MIT License" />
  </a>
</p>

<p>
  <a href="https://github.com/MegumiKato04240/DouyuEx-Plus/releases/latest/download/douyuex.user.js">
    <img src="./assets/cta-install.svg" alt="一键安装 / 升级最新脚本" height="48" />
  </a>
</p>

<p>
  <a href="https://github.com/MegumiKato04240/DouyuEx-Plus/releases">📦 Releases 发布页</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="./CHANGELOG.md">📝 更新日志</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="./README-ADAPTED.md">🛠️ 维护与构建指南</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://github.com/MegumiKato04240/DouyuEx-Plus/issues">💬 反馈问题</a>
</p>

</div>

---

## ✨ 核心亮点 · 实测数据一览

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/bento-plus1-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/bento-plus1-light.svg" />
  <img src="./assets/bento-plus1-dark.svg" alt="快速加一弹幕 · 6657 无限接梗 · 四项观赛增强实测数据" width="100%" />
</picture>
</div>

> [!NOTE]
> 本项目由 [MegumiKato04240](https://github.com/MegumiKato04240) 基于 [qianjiachun/douyuEx](https://github.com/qianjiachun/douyuEx)（MIT License）独立衍生维护，保留完整上游提交历史与原始开源许可。
> 默认分支 `adapted` 承载斗鱼 Next 新版适配、WebGL 实时超分、CS 赛事音效、场馆优化与自动发版；`master` 分支保留纯净上游基线用于按需同步。

---

## 🤝 Contributors

<div align="center">
  <a href="https://github.com/qianjiachun">
    <img src="https://github.com/qianjiachun.png?size=96" width="72" height="72" alt="qianjiachun" /><br />
    <sub><b>qianjiachun</b></sub>
  </a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://github.com/MegumiKato04240">
    <img src="https://github.com/MegumiKato04240.png?size=96" width="72" height="72" alt="MegumiKato04240" /><br />
    <sub><b>MegumiKato04240</b></sub>
  </a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://openai.com/codex">
    <img src="https://img.shields.io/badge/GPT-OpenAI%20Codex-10a37f?style=for-the-badge" alt="GPT / OpenAI Codex" /><br />
    <sub><b>GPT（OpenAI Codex）</b></sub>
  </a>
</div>

<p align="center">
  <sub><a href="https://github.com/qianjiachun">qianjiachun</a>：原作者 · DouyuEx 核心架构与基础功能 &nbsp;|&nbsp; <a href="https://github.com/MegumiKato04240">MegumiKato04240</a>：DouyuEx-Plus 维护者 &nbsp;|&nbsp; GPT（OpenAI Codex）：超分画质优化、渲染调度与回归测试</sub>
</p>

---

## ⚡ 30 秒安装与升级

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（Edge / Chrome / Firefox 均可）。
2. 点击上方蓝色 **「一键安装 / 升级最新脚本」** 按钮（或直链 [douyuex.user.js](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/latest/download/douyuex.user.js)），在油猴页面确认安装。
3. 打开任意斗鱼直播间即可生效；后续更新只需点直播间工具栏最右侧的 **蓝色云朵按钮** 或油猴 **检查更新**。

> [!TIP]
> 自 `v2026.12.14.03` 起项目正式启用独立标识 **DouyuEx-Plus**（独立 `@name` / `@namespace`）。若你此前安装过旧版 `DouyuEx`，建议先在油猴面板移除旧脚本再安装新版；超分、CS 音效等本地偏好会自动保留，「观赛设置」可先导出备份再导入迁移。

---

## 🎯 重点功能速览

### 1. ✨ WebGL 实时超分与可拖拽分屏对比（6657 竞技增强 / CAS / FSR）

在播放器控制栏的精灵球菜单中打开第二项 **WebGL 实时超分**。默认推荐 **6657 竞技增强**：斜线抗锯齿、暗部降噪与远点微对比一体完成；小窗播放先过滤容易闪烁的细线，放大时可选择 FSR 重建边缘。各档均按亮度锐化并限制高反差过冲，减少字幕和准星周围的白边。

| 档位 | 算法原理 | 推荐场景 |
| :--- | :--- | :--- |
| **6657 竞技增强（核心推荐）** | 方向引导斜线抗锯齿 + 暗部保边降噪 + 远点局部微对比 + 17-tap 亮度防过冲锐化 | 6657 CS2 比赛枪线、烟雾与暗角远点识别 |
| **CAS 清晰锐化** | 显示像素自适应双尺度 AMD CAS 去糊锐化 + 软包络防白边 | 日常 1080p / 2K 直播去压缩发虚 |
| **FSR 边缘超分** | 12-tap 各向异性 Lanczos2 边缘重建 + RCAS 鲁棒锐化 | 低码率/蓝光流拉大屏观看 |
| **CS2 通透增强** | 双尺度 CAS 锐化 + 暗部轻提亮 + 自然鲜艳度 | CS2 暗角架枪与远点轮廓辨识 |
| **关闭（原画）** | 销毁渲染循环并隐藏画布，零 GPU 占用 | 原始画质直出 |

> 支持 `10%–100%` 强度滑块与 **可自由拖拽的左右分屏对比**（拖动画面分割手柄即时对比左侧超分 / 右侧原画，双击手柄居中）。

### 2. 🎧 内置 CS 赛事解说音效（直播间 + 回放页通用）

已移除旧版需额外安装的外部 Joysound 跳转入口，改为**零外部 CDN / 零 WASM** 的纯原生 Web Audio DSP 引擎（24 dB/oct 双级联高通 → 4 段校准 EQ → 动态压限 → `-1 dBFS` 软削波天花板），**直播间入口位于精灵球菜单第一项，`v.douyu.com` 回放页右下角亦提供轻量悬浮胶囊入口且跨子域同步偏好**：

| 预设档位 | 针对性调校 | 推荐场景 |
| :--- | :--- | :--- |
| **6657 解说专调（推荐）** | 切掉 `60–95Hz` 轰鸣（`-5.1 dB`）与 `550Hz` 桶味闷感，提亮 `2.8k/4.2kHz` 解说咬字并锁死 `+0.36 dBFS` 爆麦至 `0 削波` | 日常看玩机器 / CS2 赛事直播 |
| **深夜防爆麦护耳** | 强压 `17.6 → 7.1 dB` 动态落差、`60–95Hz` 再降 `-9.8 dB`、衰减 `5.8kHz` 闪光弹/喊麦尖刺 | 深夜 / 宿舍小音量看 Major / BO5 |
| **枪声脚步细节** | 保留 `85Hz` 枪声打击感，重点抬升 `2.3k / 4.2kHz` 脚步、切枪与拆包瞬态细节 | 偏爱听声辨位与战场临场细节 |
| **赛事现场氛围** | 温和增强场馆低频气势与 `8.5kHz` 空气感，同时保住解说中频穿透力 | 搭配 Arena 场馆模式观赛 |

> 支持一键开关、防爆麦限幅开关、输出响度补偿滑块（`70%–140%`）、自动播放防静音保护与切画质重建 `<video>` 自动跟进，**绝不污染全局 `AudioContext`**。

### 3. 🏟️ Arena 场馆零损提速与离线 0 卡顿

在**不降画质、不关抗锯齿、不减 9,800 观众**的前提下完成底层渲染与离线自由飞行重构（静态矩阵重算 `-93%`、独立材质 `-86%`、人物高模/织物/球衣/骨骼全链路共享缓存 + `O(1)` 增量近远景切换与分帧预算，6657 离线 8.3 秒 WASD 自由飞行 `>60ms` 卡顿 **`18 → 0`**；静看自动 `30 FPS` / 交互满血 `60 FPS`），新增沉浸操控：

| 快捷键 / 手势 | 功能说明 |
| :--- | :--- |
| **双击大屏** / `F` | 切换「聚焦大屏」与全景视角 |
| `V` | 切换第一人称 / 肩后视角 |
| `R` | 平滑阻尼回正视角 |
| `M` | 一键静音 / 开启观众欢呼声 |
| **静止 4.5 秒** | 自动淡出顶栏与底栏 HUD，移动鼠标或按键瞬间唤醒 |

### 4. 📺 五项观赛增强工具

在工具栏点击 **「观赛设置」** 统一管理：

| 功能 | 说明 |
| :--- | :--- |
| **一键观赛模式** | 隐藏礼物栏、右侧广告、活动挂件与装饰元素，保留主视频、弹幕列表与聊天框；关闭后恢复原设置。 |
| **卡顿自动恢复** | 连续停滞 `12 秒` 后先定位连续缓冲末端恢复，30 秒冷却后才尝试原生刷新；自动避开暂停/拖动/后台/下播。 |
| **按直播间保存设置** | 基于真实房号（如 `6657 → 6979222`）隔离记忆偏好（GM 键 `Ex_ViewingSettings`）。 |
| **可关闭性能面板** | 默认关闭，按需展示分辨率、估算帧率、累计掉帧与比例、当前连续缓冲秒数及播放状态。 |
| **设置备份与恢复** | 严格白名单校验的观赛配置导入/导出，写入失败自动回滚，绝不触碰账号与凭据。 |

---

## ⚙️ 进阶详情（点击展开）

<details>
<summary><strong>🔧 斗鱼新版（Next）底层适配与稳定性细节</strong></summary>

- **协议级最高画质秒开**：以 `@run-at document-start` 早期注入主世界，在 12 秒起播窗口内改写 `getH5Play` / `/super/stream/` 请求档位并记录每房间最高档基线（支持单次 2.2 秒预算补取与按房开关联动），12 秒后完全放行手动切画质。
- **新版自动网页全屏**：基于新版控制栏 SVG 图标签名（`M20 25h6v-6`）+ 进入状态校验，替代失效旧类名。
- **优雅 P2P 上传拦截**：`GracefulP2PBlocker` 以 `Object.defineProperties` 防御原型 getter 覆写，静默阻断 P2P 上传且零报错。
- **消灭 14 处僵尸轮询 & 滚轮调音升级**：全部旧版 DOM 等待型 `setInterval` 加上有界超时自动回收；滚轮调音动态获取主视频节点并 300ms 防抖落盘。
- **Next 新版全模块补齐**：同步修复新版布局下 `VideoZoom`（`Ctrl+滚轮` 缩放拖拽）、`Cinema`（2.39:1 影院比例）、`Camera`（悬浮截图/GIF）、`PictureInPictureControl` 低功耗隐藏项、`FollowList` 异常空态保护与 `VideoFilter` 重置崩溃及全局事件覆写缺陷（`VideoFilter` 画面滤镜模块已于 v2026.12.24.02 整体移除）。
- **历史缺陷修复**：修复 6 处严格模式/DOM 历史缺陷，点击工具条外部自动收起，未登录态接口静默容错。

</details>

<details>
<summary><strong>🗂️ 分支目录与本地构建 / 测试指南</strong></summary>

| 路径 / 分支 | 说明 |
| :--- | :--- |
| `adapted` 分支（默认） | 适配版开发与自动 Release 发布分支 |
| `master` 分支 | 纯净上游基线，用于同步 `qianjiachun/douyuEx` |
| `src/` | DouyuEx 主体源码（已移除推广 `Fkbuff`、百度统计与旧外部 `Joysound`） |
| `tools/` | 新版适配器、观赛模块、WebGL 超分引擎、CS 音效引擎、Arena 性能引擎、更新检查、发布守卫与 64 项单测 |
| `dist/` | 构建产物（`dist/douyuex.user.js` 与 Release 附件一致） |
| `assets/` | 仓库文档深/浅双主题液态玻璃矢量素材 |

本地构建与测试需要 Node.js 20+（推荐 22 LTS），详见 [README-ADAPTED.md](./README-ADAPTED.md)：

```powershell
# Windows PowerShell
npm ci --ignore-scripts --no-audit --no-fund
$env:DOUYUEX_GITHUB_OWNER = "MegumiKato04240"
npm run build
npm test
```

```bash
# macOS / Linux
npm ci --ignore-scripts --no-audit --no-fund
DOUYUEX_GITHUB_OWNER=MegumiKato04240 npm run build
npm test
```

</details>

<details>
<summary><strong>🔒 隐私与安全边界</strong></summary>

- **零推广、零追踪与无打扰**：彻底移除独立推广模块 FKBUFF、后台百度统计（移除 `@antifeature tracking`）及每周弹出的求 Star 提示窗，每次构建与 CI 由 `tools/check-release.cjs` 强制拦截回流。
- **最小网络访问**：移除 5 项失效/无引用旧 `@connect` 域名，更新检查仅通过 `@connect api.github.com` / `raw.githubusercontent.com` 查询本仓库公开版本信息（30 分钟冷却，遇匿名 403 限流自动回退 raw 文件兜底）。
- **备份范围受控**：设置导入/导出仅包含观赛与视觉偏好，绝不含账号、Cookie、凭据或自动发言/送礼/签到数据。

</details>

---

## 🙏 致谢与开源协议

- **原项目与原作者**：核心架构与基础功能源于原作者 [qianjiachun](https://github.com/qianjiachun) 及其开源项目 [qianjiachun/douyuEx](https://github.com/qianjiachun/douyuEx)（MIT License），本仓库完整保留全部上游提交历史、原始版权与许可声明。
- **当前维护者**：本独立衍生版由 [MegumiKato04240](https://github.com/MegumiKato04240) 持续适配维护。
- **社区优化参考致谢**：特别感谢 [xayahcore/DouyuEx-RL](https://github.com/xayahcore/DouyuEx-RL) 及其全体 [Contributors](https://github.com/xayahcore/DouyuEx-RL/graphs/contributors) 的优秀工程实践（协议级最高画质、优雅 P2P 拦截、SVG 网页全屏及严格模式缺陷排查参考）。
- **AI 协作贡献**：本项目的新版适配、观赛功能、WebGL 超分、CS 音效实测校准、场馆优化与工程标准化由维护者与 **Google Gemini（Antigravity）** 协同完成。**OpenAI Codex（GPT）** 参与了超分画质优化、渲染调度修复与回归测试。
- **开源协议**：代码遵循 [MIT License](./LICENSE) 开源；内嵌的 Arena 场馆互动音频素材沿用上游原始许可（含 CC BY-SA 等），完整声明保留在脚本头部与 `src/packages/Arena/assets/` 中。

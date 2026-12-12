<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg" />
  <img src="./assets/hero-dark.svg" alt="DouyuEx · 斗鱼观赛增强版" width="100%" />
</picture>

<p>
  <a href="https://github.com/MegumiKato04240/douyuEx/actions/workflows/ci.yml">
    <img src="https://github.com/MegumiKato04240/douyuEx/actions/workflows/ci.yml/badge.svg?branch=adapted" alt="CI Status" />
  </a>
  <a href="https://github.com/MegumiKato04240/douyuEx/releases/latest">
    <img src="https://img.shields.io/github/v/release/MegumiKato04240/douyuEx?label=Release&color=2563eb&style=flat" alt="Latest Release" />
  </a>
  <a href="https://github.com/MegumiKato04240/douyuEx/releases">
    <img src="https://img.shields.io/github/downloads/MegumiKato04240/douyuEx/total?label=Downloads&color=10b981&style=flat" alt="Downloads" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/github/license/MegumiKato04240/douyuEx?label=License&color=64748b&style=flat" alt="MIT License" />
  </a>
</p>

<p>
  <a href="https://github.com/MegumiKato04240/douyuEx/releases/latest/download/douyuex.user.js">
    <img src="./assets/cta-install.svg" alt="一键安装 / 升级最新脚本" height="48" />
  </a>
</p>

<p>
  <a href="https://github.com/MegumiKato04240/douyuEx/releases">📦 Releases 发布页</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="./CHANGELOG.md">📝 更新日志</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="./README-ADAPTED.md">🛠️ 维护与构建指南</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://github.com/MegumiKato04240/douyuEx/issues">💬 反馈问题</a>
</p>

</div>

---

## ✨ 核心亮点 · 实测数据一览

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/bento-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/bento-light.svg" />
  <img src="./assets/bento-dark.svg" alt="DouyuEx 四大核心亮点与实测数据" width="100%" />
</picture>
</div>

> [!NOTE]
> 本仓库为 [qianjiachun/douyuEx](https://github.com/qianjiachun/douyuEx) 的个人深度适配维护分支（Fork）。
> 默认分支 `adapted` 承载斗鱼 Next 新版适配、CS 赛事音效、场馆优化与自动发版；`master` 分支保持纯净仅同步上游。

---

## ⚡ 30 秒安装与升级

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（Edge / Chrome / Firefox 均可）。
2. 点击上方蓝色 **「一键安装 / 升级最新脚本」** 按钮（或直链 [douyuex.user.js](https://github.com/MegumiKato04240/douyuEx/releases/latest/download/douyuex.user.js)），在油猴页面确认安装。
3. 打开任意斗鱼直播间即可生效；后续更新只需点直播间工具栏最右侧的 **蓝色云朵按钮** 或油猴 **检查更新**。

> [!TIP]
> 适配版沿用原版 `@name` 与 `@namespace`，从旧版直接覆盖安装即可**原地保留全部个人设置**，不会产生重复脚本。

---

## 🎯 重点功能速览

### 1. 🎧 内置 CS 赛事解说音效（6657 玩机器回放实测校准）

已移除旧版需额外安装的外部 Joysound 跳转入口，改为**零外部 CDN / 零 WASM** 的纯原生 Web Audio DSP 引擎（24 dB/oct 双级联高通 → 4 段校准 EQ → 动态压限 → `-1 dBFS` 软削波天花板），**入口位于播放器控制栏精灵球菜单第一项**：

| 预设档位 | 针对性调校 | 推荐场景 |
| :--- | :--- | :--- |
| **6657 解说专调（推荐）** | 切掉 `60–95Hz` 轰鸣（`-5.1 dB`）与 `550Hz` 桶味闷感，提亮 `2.8k/4.2kHz` 解说咬字并锁死 `+0.36 dBFS` 爆麦至 `0 削波` | 日常看玩机器 / CS2 赛事直播 |
| **深夜防爆麦护耳** | 强压 `17.6 → 7.1 dB` 动态落差、`60–95Hz` 再降 `-9.8 dB`、衰减 `5.8kHz` 闪光弹/喊麦尖刺 | 深夜 / 宿舍小音量看 Major / BO5 |
| **枪声脚步细节** | 保留 `85Hz` 枪声打击感，重点抬升 `2.3k / 4.2kHz` 脚步、切枪与拆包瞬态细节 | 偏爱听声辨位与战场临场细节 |
| **赛事现场氛围** | 温和增强场馆低频气势与 `8.5kHz` 空气感，同时保住解说中频穿透力 | 搭配 Arena 场馆模式观赛 |

> 支持一键开关、防爆麦限幅开关、输出响度补偿滑块（`70%–140%`）、自动播放防静音保护与切画质重建 `<video>` 自动跟进，**绝不污染全局 `AudioContext`**。

### 2. 🏟️ Arena 场馆零损提速与观赛快捷键

在**不降画质、不关抗锯齿、不减 9,800 观众**的前提下完成底层渲染重构（静态矩阵重算 `-93%`、独立材质 `-86%`、静看自动 `30 FPS` / 交互满血 `60 FPS`、3.5 秒冷启动清晰度保护与 6 秒自动回升），新增沉浸操控：

| 快捷键 / 手势 | 功能说明 |
| :--- | :--- |
| **双击大屏** / `F` | 切换「聚焦大屏」与全景视角 |
| `V` | 切换第一人称 / 肩后视角 |
| `R` | 平滑阻尼回正视角 |
| `M` | 一键静音 / 开启观众欢呼声 |
| **静止 4.5 秒** | 自动淡出顶栏与底栏 HUD，移动鼠标或按键瞬间唤醒 |

### 3. 📺 五项观赛增强工具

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
- **历史缺陷修复**：修复 6 处严格模式/DOM 历史缺陷，点击工具条外部自动收起，未登录态接口静默容错。

</details>

<details>
<summary><strong>🗂️ 分支目录与本地构建 / 测试指南</strong></summary>

| 路径 / 分支 | 说明 |
| :--- | :--- |
| `adapted` 分支（默认） | 适配版开发与自动 Release 发布分支 |
| `master` 分支 | 纯净上游基线，用于同步 `qianjiachun/douyuEx` |
| `src/` | DouyuEx 主体源码（已移除推广 `Fkbuff`、百度统计与旧外部 `Joysound`） |
| `tools/` | 新版适配器、观赛模块、CS 音效引擎、Arena 性能引擎、更新检查、发布守卫与 58 项单测 |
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

- **零推广与零追踪**：彻底移除独立推广模块 FKBUFF 与后台百度统计（移除 `@antifeature tracking`），每次构建与 CI 由 `tools/check-release.cjs` 强制拦截回流。
- **最小网络访问**：更新检查仅通过 `@connect api.github.com` / `raw.githubusercontent.com` 查询本仓库公开版本信息（30 分钟冷却，遇匿名 403 限流自动回退 raw 文件兜底）。
- **备份范围受控**：设置导入/导出仅包含观赛与视觉偏好，绝不含账号、Cookie、凭据或自动发言/送礼/签到数据。

</details>

---

## 🙏 致谢与开源协议

- **原项目与原作者**：核心架构与基础功能归属于原作者 [qianjiachun](https://github.com/qianjiachun) 及其开源仓库 [qianjiachun/douyuEx](https://github.com/qianjiachun/douyuEx)。
- **社区优化参考致谢**：特别感谢 [xayahcore/DouyuEx-RL](https://github.com/xayahcore/DouyuEx-RL) 及其全体 [Contributors](https://github.com/xayahcore/DouyuEx-RL/graphs/contributors) 的优秀工程实践（协议级最高画质、优雅 P2P 拦截、SVG 网页全屏及严格模式缺陷排查参考）。
- **AI 协作贡献**：本分支的新版适配、观赛功能、CS 音效实测校准、场馆优化与工程标准化由维护者与 **Google Gemini（Antigravity）** 协同完成。
- **开源协议**：代码遵循 [MIT License](./LICENSE) 开源；内嵌的 Arena 场馆互动音频素材沿用上游原始许可（含 CC BY-SA 等），完整声明保留在脚本头部与 `src/packages/Arena/assets/` 中。

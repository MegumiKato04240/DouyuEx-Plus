# 更新日志

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 风格记录适配版（`adapted` 分支）的主要变更。版本号延续上游 `yyyy.MM.dd.xx` 格式。

## [v2026.12.28.01](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.28.01) - 2026-12-28

### 工具栏精简、下载加速与项目图标

- 移除「直播间工具」和「全站抽奖信息」，不再建立这两项的专用连接或定时查询抽奖。签到时才加载粉丝牌列表。
- 「在线弹幕助手」默认隐藏。在「观赛设置」切换「显示在线弹幕助手入口」立即生效，可按房间记忆。只有点击工具栏图标才会打开助手页面。
- 脚本菜单「检查更新」和直播间蓝色云朵按钮提供 GitHub 直连、GHProxy 加速和更新说明。检查失败时也可手动下载。
- 只有主动点击加速链接才使用第三方镜像。版本检查和油猴自动更新仍走 GitHub，不新增代理权限。
- 油猴、直播间工具栏、增强菜单、场馆引导和项目首页统一使用透明背景的蓝发头像。

## [v2026.12.27.02](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.27.02) - 2026-12-27

### 按需加载，降低启动开销

- 超分、CS 赛事音效和观赛设置首次展开才创建面板，保留快捷开关和已保存的自动启用设置。回放页关闭音效时不再定时扫描播放器。
- 右键菜单点击「主播配置信息」后才查询，直接读取直播流开头的配置，不再创建隐藏播放器。成功后复用结果，失败可重试。
- 直播与回放的截图画布按需分配，只有长按录制 GIF 才准备编码 Worker。
- 回放 Excel 导出库由油猴作为固定版本资源缓存，导出时通过 `GM_getResourceText` 读取，在独立 Worker 中执行，不再随直播间加载执行。

## [v2026.12.27.01](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.27.01) - 2026-12-27

### 超分播放与提示优化

- 超分仅在配置或布局变化时更新着色器参数与分屏控件，连续调节锐化强度时合并同一帧内的重绘，不改变画质预设。
- 切入场馆或后台时隐藏超分画布和分屏线，停止渲染和定时唤醒，返回时按播放或暂停状态恢复。关闭超分后解除播放器监听。
- 「支持项目」入口随菜单和工具条挂载，不再单独轮询。后台标签不计入 7 天提示周期，手动打开后本页不再重复自动弹出，已有对话框打开时不叠加提示。
- 固定构建文件的拼接顺序，统一脚本换行，修复空 `dist` 目录首次构建及跨平台产物差异。

## [v2026.12.24.03](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.24.03) - 2026-12-24

### 项目 Star 提示弹窗

- 新增「给项目点 Star」提示弹窗：首次使用弹出一次，之后每 7 天提示一次；文案为「喜欢本项目，有条件的可以给我点点 Star，谢谢 desuwa！」，主按钮直接打开 [DouyuEx-Plus 仓库](https://github.com/MegumiKato04240/DouyuEx-Plus)，「知道了」或 Esc 关闭。
- 状态优先存油猴存储（`GM_setValue`），不可用时回退 `localStorage`；展示成功才记录时间戳，脏数据按首次使用处理，时钟回拨不会刷屏。
- 弹窗顶部加入主视觉表情（WebP 内联，约 7 KB），卡片改为居中排版；原图是不透明白底，统一放进圆角白底小卡片。
- 精灵球菜单与 DouyuEx 工具条新增「支持项目」入口（图标为内联 WebP，约 3 KB，已抠除原图白底改为透明）：点击可随时手动打开弹窗，不受 7 天间隔限制，也不会改写自动提示时间。
- 弹窗新增「不再提醒」勾选项（勾选立即生效，自动提示永久关闭，两个「支持项目」按钮仍可手动打开），提示文字补充「（可以按支持项目按钮弹出）」。

## [v2026.12.24.02](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.24.02) - 2026-12-24

### 超分面板减负与布局读取缓存

- 超分面板与分屏标签去掉叠在直播画面上的 `backdrop-filter` 模糊，改用更不透明的纯色底并精简阴影层，避免每帧对 1080p 画面重新模糊合成、与超分争抢 GPU。
- 超分不再每帧读取 `clientWidth/clientHeight/offsetLeft/offsetTop`：布局改为「脏标记（ResizeObserver、窗口缩放、全屏切换、视频尺寸变化）+ 每秒一次兜底轮询」读取，常规帧直接复用缓存。
- 场馆状态改为缓存判定，去掉分屏覆盖层每帧的 `document.querySelector`；窗口缩放与全屏切换会主动标脏并按 `requestAnimationFrame` 合并重绘。
- 移除「画面滤镜」模块与工具栏菜单入口（CSS 亮度/对比度/饱和度滤镜与镜像/旋转/全景）：与 WebGL 超分叠加时没有实际收益，反而会给视频层多加一层合成开销。

## [v2026.12.24.01](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.24.01) - 2026-12-24

### 6657 竞技增强与 GPU 渲染优化

- 新增核心推荐档位「6657 竞技增强」（`cs-6657`）：方向引导斜线抗锯齿抹平枪管/栏杆阶梯，暗部边缘保持降噪减少烟雾与墙面压缩颗粒，远点局部微对比提升人物轮廓，并对准星与比分白字收紧防过冲。
- 纹理上传与绘制解耦：同一视频帧只上传一次纹理；拖动分屏、调节锐化滑块或切换尺寸只更新 uniform 并重绘，不再重复 `texImage2D`。
- 分屏拖动按 `requestAnimationFrame` 合并重绘并缓存手柄几何；锐化滑块持久化改为 220ms 防抖，减少拖动期间的同步磁盘写入。
- 暂停保留增强画面并停止帧循环；页面后台或进入场馆自动休眠，切回前台自动恢复。
- 支持 WebGL 上下文丢失自动回退原画并在恢复后重建着色器继续渲染；模式开启失败时明确提示原因。
## [v2026.12.23.01](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.23.01) - 2026-12-23

### WebGL 超分画质优化

- 缩小窗口时先过滤高频细节，减少细线和栅栏闪烁。FSR 只在放大时启用 12 点重建，原尺寸直接采样。
- CAS 与 FSR 按亮度锐化，对准星、字幕等高反差边缘限制过冲，减少白边、彩边和暗部噪点。CS2 通透模式保留纯黑。
- 缓存画布布局与着色器参数，修复更换视频节点和纹理上传失败后残留的帧回调。

---

## [v2026.12.14.03](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.14.03) - 2026-12-14

### 正式更名为 DouyuEx-Plus（完全独立品牌与脚本标识）
- **项目与仓库更名**：仓库正式更名为 [MegumiKato04240/DouyuEx-Plus](https://github.com/MegumiKato04240/DouyuEx-Plus)，全仓构建脚本、自动发版流水线、更新检查源、raw 兜底源、`package.json`、深/浅双主题头图、文档与 Issue 模板全部同步切换至 `DouyuEx-Plus`（完整保留原 `LICENSE` 双版权声明、上游提交历史与底部 MIT 致谢）。
- **独立油猴脚本标识**：
  - `@name` 更新为 `DouyuEx-Plus - 斗鱼观赛增强版`；
  - `@namespace` 更新为 `https://github.com/MegumiKato04240/DouyuEx-Plus`。
- **升级提示**：因本次启用独立 `@name` / `@namespace`，此前安装过旧版 `DouyuEx` 的用户请先在 Tampermonkey 面板删除旧版脚本再安装新版；超分、CS 音效与页面过滤等 `localStorage` 偏好会自动保留，「观赛设置」可先导出 JSON 再一键导入迁移。

---

## [v2026.12.14.02](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.14.02) - 2026-12-14

### 项目独立维护化与体验净化（严格遵守 MIT License）
- **脚本与仓库元数据规范化**（[src/main.js](src/main.js)、[package.json](package.json)、[tools/check-release.cjs](tools/check-release.cjs)）：
  - 在完整保留原 `LICENSE` 双版权声明、上游提交历史与 `@name` / `@namespace` 原地覆盖兼容性的前提下，更新 `@author` 为 `MegumiKato04240 (based on DouyuEx by qianjiachun)`，新增 `@homepageURL`、`@supportURL` 指向本仓库及 Issues 页，并声明 `@license MIT`；
  - 精简重写脚本 `@description`，补充 `package.json` 的 `author`、`contributors` 与 `keywords`，更新弹幕 ASS 导出头签名（[ASS.js](src/require/ASS/ASS.js)）。
- **关闭周期求 Star 弹窗**：停用原版每 7 天弹出一次的 `WeeklyPanel` 提示窗（经 Tree Shake 自动剔除打包体），并在发布守卫加入校验，观赛体验更纯粹无打扰。
- **首页与文档同步**：更新深/浅主题液态玻璃头图（`assets/hero-*.svg`）、[README.md](README.md) 与 [README-ADAPTED.md](README-ADAPTED.md) 的独立衍生项目定位与原作者致谢声明。

---

## [v2026.12.14.01](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.14.01) - 2026-12-14

### 新增与体验升级
- **WebGL 实时超分可拖拽分屏对比**（[tools/video-sr.js](tools/video-sr.js) + [VideoSR.js](src/packages/VideoTools/VideoSR/VideoSR.js)）：
  - 开启「左右分屏实时对比」后，画面新增可自由拖拽的分屏手柄（`8%–92%` 区间平滑滑动并自动记忆，双击手柄居中）及左侧档位名 / 右侧「原画」轻角标，其余画面区域保持点击穿透不阻挡弹幕与原生交互；
  - 新增 `splitPos` 钳位与模式切换保持单元测试（全量单测增至 **63 项通过**）。
- **CS 赛事解说音效延伸支持回放页**（[src/routers/router.js](src/routers/router.js) + [CsAudio.js](src/packages/VideoTools/CsAudio/CsAudio.js)）：
  - 在 `v.douyu.com/show/*` 录播回放页右下角挂载轻量悬浮胶囊入口，兼容新版 ShadowRoot `<video>` 自动绑定；
  - 新增 `localStorage + GM_getValue` 跨子域配置同步，在 `www.douyu.com` 直播间调好的 6657 专调预设可在回放页无缝复用。

### 修复（斗鱼 Next 新版布局补齐）
- **局部缩放与拖拽**（[VideoZoom.js](src/packages/VideoTools/VideoZoom/VideoZoom.js)）：适配 `#js-player-video-case` / `#js-player-video-first` 等新版容器并新增 `VideoZoom_reset()`，恢复 `Ctrl + 滚轮` 缩放与拖拽。
- **影院比例**（[Cinema.js](src/packages/VideoTools/Cinema/Cinema.js)）：改为实时读取视频渲染宽度并覆盖新版视频容器选择器，恢复 2.39:1 剪裁/拉伸模式。
- **浮窗截图 / GIF 相机**（[Camera.js](src/packages/VideoTools/Camera/Main/Camera.js)）：适配新版播放器节点与动态 `douyuExMainVideo()`，补充初始分辨率回退与空节点保护。
- **增强画中画低功耗模式**（[PictureInPictureControl.js](src/packages/VideoTools/PictureInPictureControl/PictureInPictureControl.js)）：低功耗隐藏名单补充新版非视频干扰区域（`#js-player-barrage`、`.BarrageBanner`、`#js-room-activity`、`.ToolbarGiftArea-container`），不影响主视频捕获流解码。
- **关注列表与滤镜面板容错**（[FollowList.js](src/packages/FollowList/FollowList.js)、[VideoFilter.js](src/packages/VideoTools/VideoFilter/VideoFilter.js)）：关注列表改为接口成功后再隐藏原生列表并补 `.catch()` 与无开播空态提示；修复滤镜面板点「重置」在新版下抛 `TypeError`，并将 `document.onmousemove` / `onmouseup` 改为作用域 `addEventListener` 消除全局事件覆盖。
- **构建产物严格模式缺陷修复**（[build.js](build.js)、[tools/check-release.cjs](tools/check-release.cjs)）：为 UglifyJS Tree Shake 显式关闭 `merge_vars: false`，彻底修复历史版本中 `var gifworkerStr` 被合并复用已删除顶层 `var url` 导致严格模式脚本管理器抛 `ReferenceError: url is not defined` 及泄漏全局 `window.url` 的隐患，并在发布守卫新增回归断言。

### 瘦身与文档同步
- **脚本内联资源瘦身与无效域名清理**：保留 39 帧透明通道与帧时长无感重压 [super-rocket.webp](src/packages/Arena/assets/super-rocket.webp)（`653 KB → 292 KB`，缩减 Base64 脚本体积约 `481 KB`）；清理 [src/main.js](src/main.js) 中 5 项失效/无引用 `@connect`（`122.51.5.63`、`bojianger.com`、`greasyfork.org`、`shadiao.pro`、`toubang.tv`）并写入发布守卫防回流。
- **首页液态玻璃视觉同步**：同步更新 [README.md](README.md) 及深浅双主题液态玻璃矢量图（`assets/hero-*.svg`、`assets/bento-*.svg`），完整呈现 WebGL 实时超分、直播/回放通用 CS 音效、Arena 离线 0 卡顿与 63 项单测最新实测数据。

---

## [v2026.12.13.01](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.13.01) - 2026-12-13

### 新增
- **WebGL 实时超分与双尺度锐化正式上线**（[tools/video-sr.js](tools/video-sr.js) + [src/packages/VideoTools/VideoSR/VideoSR.js](src/packages/VideoTools/VideoSR/VideoSR.js)）：
  - 在播放器控制栏精灵球菜单第二项新增 **「超分锐化」**（支持一键开关、展开左侧设置面板并与音效/滤镜互斥）；
  - 提供 **CAS 清晰锐化**（显示像素自适应双尺度去糊锐化，防白边软包络）、**FSR 边缘超分**（12-tap 抗振铃边缘重建 + RCAS 锐化）、**CS2 通透增强**（CAS + 暗部轻提亮 + 自然鲜艳度）及原画直通；
  - 支持 `10%–100%` 强度滑块、**左右分屏实时对比**（左增强 / 右原画）、按 `object-fit: contain` 精确对齐视频画面且严格位于弹幕层下方（`z-index: 0`、`pointer-events: none`）；
  - 仅通过 `requestVideoFrameCallback` 在视频出新帧时渲染（关闭时零画布、零开销，进入场馆模式自动休眠），6657 实测单帧耗时仅 **`0.12–0.14 ms`**；
  - 新增 3 项单元测试（[tools/video-sr.test.cjs](tools/video-sr.test.cjs)，全量单测增至 **62 项通过**）。

### 提示
- 直播画面发糊的常见根因是服务端码率较低（例如 `2560×1440 @ 60fps` 仅 `4.44 Mbps` 时会损失细节）；本功能可显著优化边缘利落度与局部对比度，但无法凭空恢复压缩丢掉的纹理，建议配合 `50%–75%` 强度按需开启。

---

## [v2026.12.12.08](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.12.08) - 2026-12-12

### 修复与优化
- **彻底解决 Arena 场馆离线模式（9,800 人）自由 WASD 飞行每隔几秒卡顿 & 换装卡顿问题**（零画质损失、不减人数）：
  - **人物高模与贴图全链路共享缓存**（[ArenaAvatar.js](src/packages/Arena/ArenaAvatar.js)、[ArenaFigures.js](src/packages/Arena/ArenaFigures.js)）：预烘焙共享织物底纹 Canvas（用 1 次 `drawImage` 替代每人 1,971 次 `fillRect`）；缓存 1024×512 人脸贴图与 `ShaderMaterial`、男女 2 套球衣几何、坐/站姿腿鞋几何、荧光棒几何以及手臂骨骼几何模板与共享蒙皮材质。
  - **O(1) 增量近/远景观众切换 + 分帧预算**（[ArenaScene.js](src/packages/Arena/ArenaScene.js)、[arena-perf.js](tools/arena-perf.js)）：自由镜头移动触发 `rebuildCrowd(true)` 时改为增量尾部交换/追加，告别每飞 4 米全量重扫重传全部 9,800 名观众的 7 个 GPU 顶点缓冲；并限制单帧最多新建 2 名近景高模观众（未轮到的平滑由远景精灵顶替，零闪烁）。
  - **精细座椅分帧细化**：`updateDetail()` 限制自由飞行期每帧最多构建 1 块 `part.makeFine()`，消除飞进新看台区域时多块并发拼接引发的主线程长帧。
- **6657 静音压测前后实测对比**：
  - 自由镜头 + WASD/Space/C 8.3 秒巡航：`>60ms` 卡顿 **`18 次 → 0 次`**，`>35ms` 抖动 **`39 次 → 2 次`**（-95%），`maxDt` **`140 ms → 50 ms`**；
  - 我的形象换装（含 3 次随机形象）：`>60ms` 卡顿 **`8 次 → 2 次`**（3 次随机切换均 `≤ 30 ms`）；
  - 二次入馆 `>60ms` 卡顿 **`12 次 → 3 次`**，全量单测增至 **59 项通过**（新增 `planNearCrowdDiff` 单测）。

---

## [v2026.12.12.07](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.12.07) - 2026-12-12

### 新增
- **内置 CS 赛事解说音效引擎（玩机器丶Machine 6657 回放实测校准）**（[tools/cs-audio.js](tools/cs-audio.js) + [src/packages/VideoTools/CsAudio/CsAudio.js](src/packages/VideoTools/CsAudio/CsAudio.js)）：
  - 基于玩机器（6657）两场近期直播回放（`2026-12-11` 与 `2026-12-04`，48 kHz 850 帧实测频谱）针对性校准，纯原生 Web Audio API 零外部 CDN/WASM 依赖，不污染全局 `AudioContext`；
  - 提供 4 档 CS 赛事预设 + 无损原声直通：**6657 解说专调**（24 dB/oct 115 Hz 高通切 `60–95 Hz` 低频轰鸣、`-3.2 dB @ 550 Hz` 去桶味闷感、`+3.6 dB @ 2.8 kHz` 提亮解说、`+1.5 dB @ 8.5 kHz` 补回斗鱼 AAC 高频滚降 + 动态压限与 `-1.0 dBFS` 软限幅防爆麦）、**深夜防爆麦护耳**（强压残局嘶吼/大狙与 `5.8 kHz` 闪光尖刺）、**枪声脚步细节**（强化 `2.3k / 4.2kHz` 脚步与拆包细节）、**赛事现场氛围**；
  - 播放器控制栏精灵球菜单新增「CS 赛事音效」入口：开关支持一键启停，点击菜单项向左侧视频区展开紧凑 2×2 毛玻璃预设面板（与画面滤镜互斥），支持防爆麦限幅开关、输出响度补偿滑块（`70%–140%`）与本地记忆；
  - 内置自动播放防静音保护与 `<video>` 重建自动跟进；回放 A/B 实测：原声 `+0.36 dBFS` 爆麦削波（`8/180` 帧）降至 `0/180` 帧（`-1.51 / -5.27 dBFS`），动态落差从 `17.64 dB` 收敛至 `9.92 / 7.08 dB`，`60–95 Hz` 低频轰鸣直降 `5.1–9.8 dB`。
- 新增 5 项 CS 音效 DSP 参数、软限幅曲线与持久化单元测试（[tools/cs-audio.test.cjs](tools/cs-audio.test.cjs)，全量单测增至 58 项通过）。

### 移除
- 彻底移除旧版外部 `Joysound` 联动入口（`src/packages/VideoTools/Joysound/` 及对 `src.douyuex.com/src/joysound.user.js` 的跳转引用），并在 `tools/check-release.cjs` 加入防回流校验。

---

## [v2026.12.12.06](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.12.06) - 2026-12-12

### 新增
- **Arena 场馆性能与手感引擎**（[tools/arena-perf.js](tools/arena-perf.js) + [tools/arena-perf.test.cjs](tools/arena-perf.test.cjs)）：补充 4 项单元测试（总计 53 项通过）。
- **场馆观赛快捷操作与沉浸 HUD**：
  - 鼠标静止 4.5 秒自动淡出顶栏与底栏 HUD（打开面板/悬停/飞行时保持显示），移动鼠标或按键瞬间唤醒；
  - 新增 **双击大屏** / `F` 切换聚焦画面、`V` 切换第一人称/肩后视角、`R` 视角平滑回正、`M` 一键静音/开启观众声音（输入框聚焦或弹窗打开时自动屏蔽）。

### 优化
- **零画质损失底层性能提速**（不关 MSAA、不降清晰度、不减 9,800 观众人数与近景 3D 人物）：
  - **共享静态材质**：合并 `ArenaModel.js` 中 180+ 个参数一致的静态建筑与看台材质（实测 6657 可见独立材质 `215 → 30`，-86%），并在 `Arena_disposeObject` 中保护共享材质防止二次进场馆被误销毁；
  - **冻结静态建筑矩阵**：冻结非动画建筑与看台节点的 `matrixAutoUpdate`（实测每帧矩阵重算对象 `408 → 28`，-93%）；
  - **WebGL 与 DOM 冗余消除**：渲染器显式启用 `powerPreference: "high-performance", stencil: false`，消除 `projectScreens` CSS 变量重复写入与每帧临时 `Vector3` 分配；
  - **空间分区精确剪枝**：`rebuildCrowd` 查找近景观众时按看台分区包围球距离下界排序剪枝（与暴力全表扫 9,800 人 100% 数学等价，大幅降低飞行/切视角 CPU 抖动）；
  - **交互满血 60 FPS / 静看自动 30 FPS 无感节流**：拖拽/缩放/飞行/互动动画 0ms 满血 60 FPS，静坐看大屏时背景 WebGL 自动降频至 30 FPS 减半 GPU 负载（直播大屏 `<video>` 独立维持原生 60 FPS）；
  - **镜头阻尼**：为鼠标拖拽与滚轮缩放加入约 120ms 平滑阻尼插值。

### 修复
- 修复 `ArenaScene.updateRenderQuality` 刚入场受初始化抖动误降清晰度且降质后永久无法恢复清晰的问题：新增 3.5 秒冷启动保护期，并在画面持续流畅 6 秒后平滑自动回升像素比与细节等级。

---

## [v2026.12.12.05](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.12.05) - 2026-12-12

### 新增
- **GitHub Actions 自动发版工作流**（[.github/workflows/release.yml](.github/workflows/release.yml) + [tools/extract-release-notes.cjs](tools/extract-release-notes.cjs)）：推送 `vYYYY.MM.DD.NN` 标签后自动校验版本号一致、执行构建与全部单元测试、从 `CHANGELOG.md` 提取本版说明并自动附带 SHA-256 发布 GitHub Release 与 `douyuex.user.js`。
- 新增 3 项发版说明提取单元测试（总计 49 项通过）。

### 优化
- **消灭无上限 DOM 等待型僵尸定时器**：为 `VolumeMouseScrolling`、`BarragePanel`、`DanmakuCollect`、`FollowList`、`ImageDanmaku`、`BarrageSendCheck`、`RemoveAD`、`Shield`、`DyVideoDownload`、`DyVideoBarrageLine`、`VideoTime`、`Camera/Video` 及 `router` 中共 14 处初始化 `setInterval` 加上有界超时自动清理，消除斗鱼新版页面因旧类名变更造成的后台永久空转。
- **新版滚轮调音升级**：支持新版控制栏音量前缀兜底选择器，每次滚轮动态获取当前主视频节点（播放器刷新重建后不失效），保留 300ms 防抖批量落盘并即时同步滑块 UI。

### 修复
- 修复 `ImageDanmaku.js`、`BarrageSendCheck.js` 与 `router.js` 中 `typeof document.getElementById(...) != "undefined"` 对 `null` 恒为真的历史判空错误。
- 修复 `FollowList.js` 在未找到 `.Header-follow-content` 时误挂 `DomHook` 的潜在异常，并为视频页 shadowRoot 查询补齐可选链防护。

---

## [v2026.12.12.04](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.12.04) - 2026-12-12

> 本次版本多项底层优化与缺陷排查思路参考并致谢 [xayahcore/DouyuEx-RL](https://github.com/xayahcore/DouyuEx-RL) 及其全体 [Contributors](https://github.com/xayahcore/DouyuEx-RL/graphs/contributors)。

### 新增
- **协议级最高画质秒开**（[tools/seamless-quality.js](tools/seamless-quality.js)）：脚本升级为 `@run-at document-start`，在 12 秒起播窗口内早期拦截 `getH5Play` / `/super/stream/` 与首流函数、记录房间最高档基线并支持 2.2 秒预算内单次补取替换响应；完全兼容本分支「按直播间保存设置」（通过 `Ex_ViewingSettings` 与房间别名映射在 `document-start` 即时判定开关状态）。
- **更新检查抗限流兜底源**：新增 `@connect raw.githubusercontent.com` 与 `parseVersionText()` 校验；当 `api.github.com` 遇到匿名 403 限流或失败时自动回退读取 `raw.githubusercontent.com/.../dist/douyuex_version.txt`。
- 新增 6 项单元测试（总计 46 项通过）。

### 优化
- **新版自动网页全屏重写**：改用新版控制栏 SVG 图标签名（`M20 25h6v-6`）+ `is-fullScreen` 状态校验与防重复点击机制，并移至控制栏就绪后执行。
- **优雅 P2P 拦截（`GracefulP2PBlocker`）**：替代原有粗暴覆写 `return undefined` 并修正 `msRTCPeerConnection` 拼写；使用 `Object.defineProperties` 免疫斗鱼页面脚本往原型注入只读 getter 引发的严格模式报错。
- **滚轮调音防抖写盘**：视频音量即时调整，`localStorage` 落盘改为 300ms 防抖批量写入。
- **点击工具条外部自动收起**：点击二级工具条与弹窗外部任意位置立即关闭工具条。
- **`document-start` 全链路空 DOM 防护**：为 `StyleHook_set`、`initStyles`、`showMessage`、`douyuExCurrentRoomId`、`init()`（`initPkg_Safe` 隔离）及第三方 iframe 域名守卫补齐早期容错。

### 修复
- 修复 `BarrageLoop.js` 删除弹幕预设时过滤条件写反（`===` → `!==`）导致误清空其他预设的问题。
- 修复 `FansContinue.js` 中 `let conut = 0` 拼写错误导致严格模式下一键续牌报 `ReferenceError` 的问题。
- 修复 `LiveTool/Enter/Enter.js` 导入配置把数组变为对象导致崩溃，以及未声明 `reply` 在严格模式报错的问题。
- 修复 `ExpandTool_Treasure.js` 裸调 `unsafeWindow.socketProxy.socketStream.subscribe` 未判空的问题。
- 修复 `ScriptHook.js` 改写 `Node.prototype.appendChild` / `insertBefore` 返回 `DocumentFragment` 违反 DOM 规范的问题。
- 修复 `PopupPlayer.js` 与 `Vote.js` 拖拽时粗暴覆写全局 `document.onmousemove` / `onmouseup` 的问题，改为成对事件监听。

### 移除
- 物理删除后台百度统计追踪模块 `src/packages/Statistics/Statistics.js`、移除 `initPkg_Statistics()` 调用与 `@antifeature tracking` 元数据，并在 `tools/check-release.cjs` 加入防回流守卫。

---

## [v2026.12.12.03](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.12.03) - 2026-12-12

### 新增
- 新增 [tools/fork-update.js](tools/fork-update.js) 与单元测试 [tools/fork-update.test.cjs](tools/fork-update.test.cjs)，实现版本号规范比对、Release 资产校验及 30 分钟冷却缓存。
- 元数据自动注入 `@connect api.github.com`，避免油猴检查更新时触发额外跨域授权弹窗。

### 优化
- **工具栏云朵更新按钮（`.ex-update`）**：不再跳转已停用的原作者官网，改为实时检测本 Fork 的 GitHub Release；发现新版本时亮起红点并直接打开最新 `.user.js` 触发油猴更新，已是最新时提示并提供 Release 与重装入口，异常时提供直达兜底链接。
- **油猴菜单与启动自动检查**：全部对接本 Fork Release API，自动检查默认 30 分钟冷却，网络失败静默降级不打扰观赛。
- 加固 [tools/check-release.cjs](tools/check-release.cjs)，构建期拦截旧版 `douyuex.com` 更新地址回流。

---

## [v2026.12.12.02](https://github.com/MegumiKato04240/DouyuEx-Plus/releases/tag/v2026.12.12.02) - 2026-12-12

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

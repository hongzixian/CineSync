# CineSync 项目文档

> 版本：1.4.17  
> 适用项目：`cinesync/`（Node.js 22 + Express + Socket.IO + ffmpeg，Docker 部署，适配 fnOS）  
> 文档范围：项目原理、架构、部署与使用方式、配置项、安全边界、注意事项和排障。  
> 最后更新：2026-12-14

---

## 1. 项目概览

CineSync 是一个面向两人或小群体的**同步观影 Web 应用**：多人进入同一个放映室看同一部影片，任意一方暂停、继续播放或拖动进度，其他终端的播放状态会立刻跟随，并每隔几秒由服务端权威时钟做一次漂移校准。

项目坚持“**只在容器里运行**”：NAS / 宿主机只需要 Docker（或 Podman）与两个挂载目录，不需要安装 Node、ffmpeg 等运行时依赖。前端没有构建步骤，由原生 ESM、CSS 和本地 vendored `hls.js` 组成。

### 1.1 核心能力

| 能力 | 实现概要 |
| --- | --- |
| 账号与权限 | 首次访问初始化管理员；可用环境变量预置/更新管理员或触发忘记密码重置；后续注册需管理员审核；支持分享码访客 |
| 媒体库 | 扫描 `/media`（递归 3 层），也支持网页上传；ffprobe 读取分辨率、编码、时长、音轨与内嵌字幕轨 |
| 原画直连 | 浏览器可播的 MP4/MOV/WebM 通过 HTTP Range 直接播放，服务端零转码 CPU |
| 实时 / 预转码 | `live` 模式按当前进度边转边看；`vod` 模式整片生成 HLS 阶梯；H.264/AAC 支持原画直接封装 |
| 硬件加速 | Intel VAAPI（`/dev/dri`）解码 / 编码；失败或未开启时使用 libx264 软编 |
| Firefox 兼容 | 浏览器缺少 H.264 解码能力时自动切入 VP8 + Opus 的 WebM 实时流 |
| 同步放映 | 服务端权威房间时钟 + Socket.IO 事件；暂停 / 播放 / 拖动即时同步，周期校准可配置时差 |
| 字幕 | 本地文件、NAS 目录、同目录侧车扫描、内嵌字幕提取、在线字幕搜索下载；统一转 WebVTT |
| 音轨 | 解析内嵌音轨，实时模式下可按观众切换音轨（仅影响本人） |
| 封面 | 优先使用影片同目录 poster/folder/cover 图片；否则按需从豆瓣抓取并落盘缓存 |
| 分享 | 房间分享链接（7 天有效）；5 位数字分享码（可设 1–100 人、有效期、停用、清除历史） |
| 管理后台 | 注册审核、站点文案与主题、分享码、播放同步参数、IP 封禁解锁、转码缓存清理 |
| 安全 | scrypt 密码、HttpOnly Cookie、Origin/WebSocket 校验、接口禁止缓存、访问路径与访客范围限制 |

### 1.2 技术栈

- 运行时：Node.js 22（容器镜像 `node:22-alpine`），ESM。
- 后端：Express 4、Socket.IO 4。
- 媒体处理：ffmpeg / ffprobe、libx264、libvpx、AAC、Opus；可选 VAAPI。
- 前端：原生 JavaScript + 原生 CSS + `public/vendor/hls.min.js`（由 `scripts/vendor.mjs` 从 npm 依赖复制，离线可用）。
- 数据：JSON 文件（`data/store.json`）+ 磁盘缓存；无数据库、无 Redis、无前端构建工具。
- 测试：Node 内置 `node:test` + `socket.io-client`。

---

## 2. 快速开始与日常使用

### 2.1 部署前准备

1. 安装 Docker（含 Docker Compose v2）或 Podman。
2. 规划两个持久化目录：
   - 数据目录：账号、房间、字幕元数据、封面、转码缓存等（例：`./data` → 容器 `/data`）。
   - 媒体目录：电影文件所在目录（例：`./media` → 容器 `/media`）。
3. 容器内默认以 UID `1000`（`node` 用户）运行，请确保数据目录和媒体目录对该 UID 可读写；也可在 compose 中设置 `user: "<uid>:<gid>"`。
4. 选择宿主机端口：fnOS 自身占用 80/443/5666/5667，请使用高位端口（例如 `8090`）。

### 2.2 Docker Compose 部署

```bash
cd cinesync
cp .env.example .env          # 按需调整端口、画质上限等
mkdir -p data media
# 可先把影片放入 media/，也可以启动后在网页上传
docker compose up -d --build
```

打开 `http://<主机IP>:<端口>`，默认端口映射为 `8080`。健康检查地址：

```bash
curl http://127.0.0.1:8080/api/health
# 返回 {"ok":true,"uptime":...,"version":"1.4.17"}
```

首次使用流程：

1. 打开首页会进入初始化向导，填写昵称、账号、密码，创建管理员账号。
2. 上传影片，或把影片放入 `media/` 后在首页点击「刷新媒体库」。
3. 点击「创建放映室」，选择影片并进入房间。
4. 点击「分享」生成邀请链接发给朋友；对方登录后打开链接即可自动进入同一放映室。
5. 也可以由管理员在后台生成 5 位数字分享码，对方在登录页「分享码」标签中输入，无需注册即可观看。

> 首次初始化接口在尚无用户时可公开访问。**不要在完成初始化前把服务直接暴露到公网**，否则可能被他人抢先创建管理员。

### 2.3 fnOS 部署要点

1. 在 fnOS 应用中心安装并启动 Docker，确认内置 Docker Compose v2 可用。
2. 在存储空间建立项目目录，例如 `/vol2/cinesync/`；将项目文件（或仅 `docker-compose.yml` 与本机构建的镜像）放在该目录。
3. Docker → Compose → 新建项目，路径选择该目录，粘贴 `docker-compose.yml` 内容；将端口改为 `8090:8080` 之类的高位端口。
4. 挂载关系示例：
   - 数据：`./data` → `/data`
   - 媒体：`./media`（或你的 NAS 媒体目录）→ `/media`
   - 数据与媒体都使用你规划的存储空间目录，并确保容器 UID 可读写。
5. Intel 核显加速需将 `/dev/dri` 挂载进容器，并配置适当 `group_add`（NAS 上常见 `video=44`、`render=105`；不同机器用 `getent group render video` 核对），环境变量设置 `HWACCEL=vaapi`、`H264_ENCODER=h264_vaapi`。
6. 使用 HTTPS 时由独立反向代理（Lucky / Nginx Proxy Manager / 1Panel / Nginx 等）终止 TLS，并设置 `TRUST_PROXY=1`、`SECURE_COOKIES=1`。示例见 `deploy/nginx-cinesync.conf.example`。
7. 不要把容器映射到 80/443，避免与 fnOS 系统面板冲突；更换 Docker 存储位置不会自动迁移已有镜像/容器，请提前规划。

### 2.4 注册、审核与登录

- 登录页有「分享码 / 登录 / 注册」三个入口，并显示当前主页链接，可一键复制发给朋友。
- 新用户注册后状态为 `pending`，**不能立即登录**；管理员在「管理 → 用户审核」通过后才能登录，拒绝后状态为 `rejected`。
- 密码框支持切换明文查看。
- 管理员账号可由环境变量创建/更新；`USER_ADMIN_STATUS=0` 时进入忘记密码状态，登录接口返回 `ADMIN_RESET_REQUIRED`，页面改为「重新设置管理员账号」，重置成功后自动恢复登录（详见 2.4 节后的环境变量说明）。
- 同一 IP 连续输错密码达到 `LOGIN_MAX_FAILURES`（默认 5 次）会触发自动封禁。
- 管理员可在后台「登录封禁」中手动解锁；若管理员使用正确密码登录，会自动解除本机封禁（该解锁尝试同样有限速，防止借机爆破）。
- 重置/停用账号、修改密码目前没有专门的后台界面；账号数据以 `data/store.json` 为准。

#### 管理员账号环境变量与忘记密码重置

可选环境变量（修改后重启容器生效）：

| 环境变量 | 说明 |
| --- | --- |
| `USER_ADMIN_USERNAME` | 管理员登录账号，需符合 2–24 位账号规则 |
| `USER_ADMIN_PASSWORD` | 管理员密码，6–128 位；明文存放在 `.env`，注意保密 |
| `USER_ADMIN_DISPLAY_NAME` | 管理员昵称（可选；创建管理员时默认使用账号名） |
| `USER_ADMIN_STATUS` | `1`（默认）=管理员正常登录；`0`=管理员忘记密码，进入重置流程 |

启动同步规则：

1. **首次部署**同时提供有效的 `USER_ADMIN_USERNAME` 与 `USER_ADMIN_PASSWORD` 时，自动创建管理员，跳过初始化向导；未同时提供时仍走首次初始化向导。
2. **已有管理员 + `USER_ADMIN_STATUS=1`**：按环境变量更新账号、昵称、密码（只填写的字段会更新；用户名与其他账号冲突时跳过并打印 `[admin-env]` 警告），并确保账号状态为 `active`。
3. **`USER_ADMIN_STATUS=0`**：管理员账号变为 `reset_required`，所有登录请求返回 403 `ADMIN_RESET_REQUIRED`；访问任意页面都会显示「重新设置管理员账号」，可设置新的昵称、账号和密码。重置成功后写入数据目录、自动登录，管理员状态恢复 `active`。
4. **重置后重启**：同一 `USER_ADMIN_STATUS=0` 配置再次启动不会重复锁定（记录 `envResetDone`）；在页面完成重置后，未变化的环境变量旧凭据不会覆盖新密码——只有修改环境变量中的账号或密码后，环境变量才会接管。建议重置完成后将 `USER_ADMIN_STATUS` 改回 `1`。
5. **状态 0 且没有管理员**：若同时提供了有效的账号与密码，会创建处于重置状态的管理员；否则保持首次初始化向导。
6. 密码只在启动时读取并计算 scrypt 哈希，运行中不会热更新；日志不会打印密码。

> 安全提示：`USER_ADMIN_STATUS=0` 期间，重置页面是公开接口（`POST /api/admin/reset`），任何能访问站点的人都可以完成重置。只应在可信网络/临时维护窗口启用，重置完成后改回 `1`；`.env` 中包含明文 `USER_ADMIN_PASSWORD`，请勿提交或泄露。

### 2.5 分享码与访客

管理员在「管理 → 分享码」中：

1. 选择放映室；
2. 选择有效期（界面提供 1 / 7 / 30 天，接口允许 1–90 天）；
3. 设置可用人数（1–100，默认 1）；
4. 点击「生成分享码」，得到 5 位数字码（`00000`–`99999`）。

使用规则：

- 未登录用户在登录页输入分享码，会创建一个访客账号并直接进入对应放映室。
- 每兑换一次消耗一个名额；同一已登录账号重复兑换同一个码不会重复占名额，也不会再扣名额。
- 已登录且状态正常的已审核账号也可以兑换，此时码会绑定到该账号。
- 访客会话最长 24 小时（且不超过全局会话有效期），**只能访问绑定的那一个放映室，看不到媒体库**，也不能生成邀请链接。
- 访客可以在绑定影片范围内选择 / 上传本地字幕、从当前影片目录（同名字幕）导入、在线搜索字幕、提取内嵌字幕、切换音轨；不能越权操作其他影片。
- 访客删除字幕仍遵守规则：只有上传者本人或管理员可以删除。
- 管理员可随时「停用」分享码；停用已使用的码会同时结束相关访客会话。
- 「清除历史」会删除所有已用完 / 已过期 / 已停用的码，保留未使用码。
- 新建分享码时若总数超过 20 条，会自动清理最旧的已用完 / 已过期 / 已停用码，可用码不会自动删除。
- 删除放映室会让该房间所有未停用分享码失效，并结束相关访客会话。

兑换接口限流：同一 IP 每分钟最多 10 次尝试；10 分钟内失败 10 次会被临时封禁 10 分钟。

### 2.6 日常观影操作

**首页**

- 顶部显示站点标题 / 副标题、影片库入口、管理入口（管理员）、当前用户与退出按钮。
- 首页展示影片统计、放映中房间、在线观看人数、放映室列表和影片库。
- 「上传影片」走浏览器 XHR，带进度显示；「刷新媒体库」会强制重新扫描磁盘文件。
- 放映室卡片显示房主与当前观看人数；房主或管理员可删除房间；管理员可编辑首页标题、说明文字和主题。
- 影片卡片显示封面、分辨率、时长、文件大小、视频编码以及是否支持直连。

**放映室**

- 播放 / 暂停：播放键或空格；任意一方操作都会立即广播。
- 拖动：进度条拖动或 `seeked` 事件触发同步；`-10s` / `+10s` 与键盘左右方向键（每次 5 秒）用于本地跳转。
- 全屏：全屏按钮或 `F` 键。
- 「对齐」按钮：强制把本地播放位置对齐到最近一次服务端广播的权威进度。
- 在线观众：显示头像、昵称、在线人数；同一用户多标签页只计一次观众身份。
- 顶部状态条显示同步状态、画质、当前播放状态和时间。
- 浏览器限制自动播放时，会显示「点击继续同步播放」遮罩，点击一次后恢复同步，这是浏览器策略而非同步失败。

**画质与音轨**

- 播放路径会按源文件、浏览器能力和转码模式自动选择，用户也可在「画质」菜单中手动切换：
  - 原画直连；
  - 原画（直接封装，H.264 视频复制，不重新编码；音频 AAC/MP3 复制，否则转 AAC）；
  - 实时转码档位或 VOD 已就绪档位；
  - Firefox 兼容的 WebM 实时流。
- 「音轨 / 内嵌字幕」面板展示 ffprobe 解析到的音轨与字幕轨。
  - 实时模式下切换音轨会从当前播放进度重新起流，只影响自己的播放。
  - 直连模式若存在多条音轨，会改走 HLS 实时流以便切换音轨。
  - VOD 预转码模式只使用默认音轨，界面提示不可切换内嵌音轨。
  - 内嵌文本字幕可提取为 WebVTT 并同步显示；PGS / VobSub 等图片字幕显示「图片字幕，暂不支持」，无法转文本。

**字幕**

- 支持格式：`.srt`、`.ass`、`.ssa`、`.vtt`；服务端自动识别 UTF-8、UTF-16、GB18030、Big5 并统一转成 WebVTT。
- 入口：
  - 「上传本地字幕」：选择本地字幕文件（iOS 使用原生 `label for` 关联文件输入，避免程序化点击被拦截）；
  - 「从 NAS 选择」：浏览媒体库目录并导入；
  - 「扫描同目录」：自动导入与影片同名或同名加语言后缀的侧车字幕，例如 `电影名.srt`、`电影名.zh.srt`、`电影名.cht.ass`；
  - 「在线搜索」：按片名或发布名从 TheSubtitleDB 搜索并下载，支持中文、繁体、英、日、韩及全部语言；
  - 内嵌字幕：在「音轨 / 内嵌字幕」中选择后提取。
- 每个观众可独立选择字幕、开关字幕和微调延迟（±0.5 秒按钮，累计范围 ±30 秒），选择与偏移量按影片保存在各自浏览器 `localStorage` 中，互不影响。
- 字幕按**影片绝对进度**渲染，因此直连、实时 HLS、WebM 回退下的字幕都能对齐；拖动和暂停无需重新加载字幕。
- 限制：单条字幕最大 5 MB；单部影片最多保留 100 条字幕；单次扫描目录最多导入 30 条；单次内嵌字幕提取超时 30 秒。

### 2.7 管理后台

管理员点击顶部「管理」进入后台：

| 面板 | 功能 |
| --- | --- |
| 用户审核 | 查看待审核注册申请，通过或拒绝；通过后立即生效 |
| 站点与主题 | 修改站点标题、副标题、首页小标题、首页主标题（保留换行）、说明文字，切换主题（香槟金 / 午夜蓝 / 森林绿 / 玫瑰红） |
| 分享码 | 选择房间、有效期、人数生成分享码；复制；停用；清除历史；达到 20 条自动清理历史 |
| 播放同步 | 设置「允许时差（秒）」0–600 与「字幕检查间隔（毫秒）」50–2000；保存后立即对所有在线客户端广播 |
| 登录封禁 | 查看被封禁 IP、失败次数、最近失败时间与账号，手动解锁 |
| 转码缓存 | 查看当前占用、缓存影片数、TTL、容量上限、自动清理间隔、上次清理结果；点击「立即清理」 |

**播放同步参数说明**

- 「允许时差（秒）」默认 `2`，可设 `0–600`，接口按 0.1 秒精度保存。填 `60` 表示允许各终端进度相差 ±1 分钟。
- 该参数只用于**周期性自动校准**的容忍度；超过才静默 seek 纠偏，减少频繁跳转带来的卡顿。
- 手动暂停 / 继续播放 / 拖动仍会立即广播并对齐，不受时差参数影响。
- 前端实际生效下限为 1.2 秒，即设置为 `0` 时仍按约 1.2 秒执行，避免时钟抖动导致频繁校准。
- 参数保存在 `data/store.json` 的 `playback` 字段中，容器重启后保留；修改后通过 Socket.IO 广播 `playback:settings` 实时生效。

**字幕检查间隔说明**

- 控制前端定时检查当前字幕条目的频率，默认 200 ms，范围 50–2000 ms。
- 改小更跟手，改大更省电；修改后已在放映室内的 PC / 手机端即时生效，无需刷新。

### 2.8 移动端与浏览器支持

- 页面为响应式布局，适配 PC / iOS / Android；播放器使用 `playsinline` / `webkit-playsinline` 内联播放。
- iOS / Safari 优先使用系统原生 HLS；Android Chrome / Edge / 桌面 Firefox 等使用 `hls.js`。
- Firefox 若没有 H.264 解码器，会自动切换到 VP8 + Opus 的 WebM 实时流，并隐藏「原画」选项；桌面其它 Chromium / Safari 不受影响。
- iOS 全屏策略：
  - 未开启字幕时优先尝试原生 `video.webkitEnterFullscreen()`；
  - 已开启字幕时使用 CSS 伪全屏，保留自定义字幕层与控制条；
  - 原生全屏失败会在 1.2 秒内自动回退到伪全屏。
- 建议使用最新版 Chrome / Edge / Safari / Firefox；过于陈旧的浏览器可能不支持 MSE / HLS 或 VP8/Opus。

---

## 3. 系统架构与实现原理

### 3.1 总体结构

单个 Node.js 进程同时承担 HTTP API、静态资源、Socket.IO 实时通信与 ffmpeg 子进程管理：

```text
浏览器（PC / iOS / Android）
  │  HTTPS/HTTP：页面、REST API、Range 视频、HLS/WebM 流
  │  WebSocket/Polling：房间同步、观众、进度、设置广播
  ▼
┌────────────────────────────────────────────────────────────┐
│ Node.js 容器（Express + Socket.IO）                         │
│                                                            │
│  app.js ── 路由、鉴权、Origin 校验、访客边界、管理接口        │
│    ├─ auth.js        密码哈希、会话、Cookie、登录限流        │
│    ├─ store.js       store.json 加载/迁移/原子写入           │
│    ├─ hub.js         房间权威时钟、观众列表、同步事件        │
│    ├─ media.js       扫描、ffprobe 元数据、Range 直连、上传   │
│    ├─ live.js        实时 HLS / WebM 转码与进程回收          │
│    ├─ transcode.js   VOD 阶梯转码队列与状态持久化            │
│    ├─ cache.js       HLS 缓存 TTL / 容量 / 保护清理          │
│    ├─ subtitles.js   字幕解码、转 WebVTT、NAS / 侧车 / 内嵌   │
│    ├─ online-subtitles.js  在线字幕搜索与下载                │
│    └─ posters.js     本地封面优先 + 豆瓣封面抓取与缓存        │
└────────────────────────────────────────────────────────────┘
  │                              │
  ▼                              ▼
挂载目录 /media               挂载目录 /data
  影片、上传目录                   store.json、probe-cache.json
                                posters/、subtitles/、transcodes/
                                live/
```

容器入口使用 `tini` 作为 PID 1 回收子进程，Node 收到 `SIGTERM/SIGINT` 时关闭 HTTP、Socket.IO、清空定时器并终止 ffmpeg；Docker 健康检查请求 `/api/health`。

### 3.2 模块职责

| 文件 | 职责 |
| --- | --- |
| `src/server.js` | 启动入口、监听端口、优雅退出、未处理 Promise 拒绝日志 |
| `src/config.js` | 环境变量解析、默认值、目录初始化 |
| `src/admin-env.js` | 按 `USER_ADMIN_*` 环境变量创建/更新管理员、处理 `USER_ADMIN_STATUS=0` 重置状态与重置后凭据保护 |
| `src/app.js` | 所有 REST 路由、中间件、Socket.IO 鉴权与事件、定时广播时钟 |
| `src/auth.js` | scrypt 密码哈希与校验、内存会话表、Cookie、登录限流器、字段校验 |
| `src/store.js` | JSON 存储、旧数据迁移、原子写、用户/房间/分享码/字幕/IP 失败记录方法 |
| `src/hub.js` | 房间权威状态、在线观众去重、`room:join/leave`、`sync:*`、`sync:clock`、关闭房间 |
| `src/media.js` | 目录递归扫描、ffprobe 探测与缓存、直连判定、Range/HEAD 流、上传落盘 |
| `src/live.js` | 实时 HLS 会话、H.264/AAC 原画复制封装、WebM 管道、并发门限、空闲回收 |
| `src/transcode.js` | VOD 画质阶梯、串行转码队列、进度解析、状态持久化、取消/删除 |
| `src/cache.js` | 转码缓存统计与清理策略、媒体不可用保护、定时清理 |
| `src/subtitles.js` | 字幕编码识别、SRT/ASS/SSA/VTT 解析与转换、路径限制、侧车扫描、内嵌提取 |
| `src/online-subtitles.js` | TheSubtitleDB 搜索、排序、下载与大小/格式校验 |
| `src/posters.js` | 本地 poster/folder/cover 复制、豆瓣搜索匹配、图片下载缓存 |
| `public/app.js` | 无构建 SPA：路由、页面渲染、播放器、Socket 同步、字幕/画质/管理 UI |
| `public/styles.css` | 布局、主题、响应式与全屏样式 |
| `public/index.html` | 页面骨架、错误兜底、加载 hls.js 与 Socket.IO 客户端 |
| `scripts/vendor.mjs` | 构建镜像时把 `hls.js` 复制到 `public/vendor/hls.min.js` |
| `test/` | 43 个 `node:test` 测试用例与辅助工具 |

### 3.3 数据目录与持久化

```text
/data/
├── store.json            # 核心数据（JSON，原子写入）
├── probe-cache.json      # ffprobe 结果缓存，键为 relPath|size|mtime
├── posters/<mediaId>.jpg # 抓取或复制的影片封面
├── subtitles/<mediaId>/<id>.vtt # 已转换的统一 WebVTT 字幕
├── transcodes/<mediaId>/<height>/index.m3u8 + seg_*.ts + state.json
└── live/<sessionId>/index.m3u8 + seg_*.ts（实时会话临时目录）

/media/
├── ...                   # 用户放入的影片目录（递归扫描最多 3 层）
└── uploads/              # 网页上传的影片
```

`store.json` 主要字段：

| 字段 | 内容 |
| --- | --- |
| `users` | 用户列表：`id`、`username`、`displayName`、`passwordHash`、`role`（`admin`/`member`/`guest`）、`status`（`pending`/`active`/`rejected`）、`guestRoomId`、时间戳等 |
| `rooms` | 放映室：`id`、`name`、`mediaId`、`ownerId`、`createdAt` |
| `invites` | 房间邀请 token：`token`、`roomId`、`createdBy`、`expiresAt` |
| `shareCodes` | 分享码：`code`、`roomId`、`expiresAt`、`maxUses`、`usedCount`、`redemptions`、`revokedAt` 等 |
| `subtitles` | 字幕元数据：`id`、`mediaId`、`label`、`lang`、`format`、`source`、`sourcePath`、`embeddedIndex`、`uploadedBy` 等 |
| `site` | 站点标题、副标题、主题、首页文案 |
| `playback` | `{ toleranceSeconds, subtitleCheckMs }` |
| `ipAttempts` | IP 登录失败与封禁记录（最多约 5000 条） |

持久化与内存状态边界：

- `store.json` 使用“写临时文件 + `rename`”原子替换，避免写入中断损坏数据。
- 账号、房间、分享码、邀请、字幕元数据、站点与播放同步设置**持久化**。
- **会话表（Sessions）、登录/分享码限流计数、房间权威播放状态、在线观众、实时转码会话、VOD 转码队列、PV 缓存、封面失败冷却**都在进程内存中。
- 容器重启后：
  - 所有用户（含访客）需要重新登录；访客会话失效，如分享码名额已用完，需要管理员重新生成分享码；
  - 房间仍在（持久化），但播放进度、暂停状态和观众列表会重置；
  - 未完成的 VOD 任务不会自动续跑，可在下次请求时继续/重试；`live` 临时目录启动时清理孤儿目录；
  - 已完成的转码缓存、封面、字幕文件仍在磁盘上。

### 3.4 认证、会话与权限原理

**密码与会话**

- 密码使用 Node `crypto.scrypt` 加盐哈希：`N=16384, r=8, p=1, keylen=64`，格式 `scrypt$N$r$p$salt$key`，校验使用 `timingSafeEqual`。
- 会话 ID 为 32 字节随机值的 base64url；仅保存在内存 `Map` 中。
- Cookie 名称 `cinesync_sid`，属性 `Path=/; HttpOnly; SameSite=Lax; Max-Age=...`，HTTPS 部署且 `SECURE_COOKIES=1` 时附加 `Secure`。
- 会话采用滑动过期：每次读取会话刷新过期时间，默认有效期 `SESSION_TTL_DAYS=30` 天；访客会话额外限制最长 24 小时。
- 停止/重启容器会清空会话；修改密码/账号等没有后台 UI，需要操作持久化数据并重启（或扩展实现）。

**首启初始化与注册**

- `GET /api/bootstrap` 返回 `setupRequired = users.length === 0`。
- `POST /api/setup` 仅在无用户时可创建管理员，使用 `setupInProgress` 内存锁避免并发创建两个管理员。
- `POST /api/register` 仅提交申请，状态 `pending`；同名注册使用 `pendingRegistrations` 集合防并发重复；管理员通过后才可登录。
- `syncEnvAdmin()` 在应用启动时按 `USER_ADMIN_*` 环境变量创建或更新唯一管理员；`USER_ADMIN_STATUS=0` 时把管理员状态设为 `reset_required`，登录前直接拒绝（不消耗密码错误次数），并由 `POST /api/admin/reset` 在并发锁保护下完成重置。重置状态和基准凭据信息保存在用户记录内部字段（`envResetDone`、`envResetOverride`、`envBaseline`），不会通过公开接口返回。

**登录封禁**

- 每次密码错误按 IP 调用 `recordLoginFailure` 累加 `ipAttempts`；达到 `LOGIN_MAX_FAILURES` 后写入 `bannedAt`。
- 被封禁 IP 的登录请求默认直接返回 403；唯一例外是活跃管理员账号输入正确密码可自动解锁，且该路径受 `bannedLoginLimiter`（5 次 / 5 分钟）限速。
- 管理员可在后台通过 `DELETE /api/admin/bans/:id` 清除封禁记录。
- IP 获取受 `TRUST_PROXY` 影响：若在反向代理后部署却未设置 `TRUST_PROXY=1`，所有用户可能共享代理 IP，导致封禁互相影响；反之直接暴露且乱信代理头会有伪造 IP 风险。

**角色与访问边界**

- `admin`：全部权限，含管理后台与任意房间管理。
- `member`：已审核普通用户，可管理媒体、创建房间、生成邀请、上传字幕、使用全部影片。
- `guest`：分享码访客，绑定 `guestRoomId` 与单一影片：
  - 列表只返回绑定的房间；
  - 除视频/字幕/封面相关接口外，媒体库列表、扫描、上传、创建房间、生成邀请均被 `denyGuest` 拒绝；
  - 媒体相关接口通过 `guestCanUseMedia(user, mediaId)` 校验是否为绑定影片；
  - NAS 字幕浏览/导入限制在影片所在目录，且只允许同名侧车字幕；
  - 音频、字幕上传/在线/内嵌等只作用于绑定影片。

**跨站请求防护**

- 所有非 GET/HEAD/OPTIONS 的 HTTP 请求都会校验 `Origin` 与期望来源（协议 + Host，考虑 `TRUST_PROXY` 下的 `X-Forwarded-*`）；不匹配返回 403。无 `Origin` 的非浏览器客户端（如测试脚本）放行。
- Socket.IO 握手同样校验 `Origin`，且必须登录有效会话。
- API 响应设置 `Cache-Control: no-store`、`Pragma: no-cache`。
- 响应头包含 `X-Content-Type-Options: nosniff`、`Referrer-Policy: same-origin`、`X-Frame-Options: SAMEORIGIN`；隐藏 `X-Powered-By`。
- 静态资源中间件之前拦截 `.bak/.tmp/.swp/.log` 与 `~` 结尾路径，返回 404，避免备份文件泄露。

### 3.5 媒体库扫描、探测与直连

**扫描**

- 每次扫描从 `MEDIA_DIR` 递归遍历，`depth > 3` 停止，跳过点开头的文件/目录。
- 支持的扩展名：`mp4, m4v, mkv, webm, mov, avi, ts, m2ts, mpg, mpeg, flv, wmv`。
- 媒体 ID：相对路径的 SHA-1 前 12 位十六进制（`mediaIdFor(relPath)`）。文件改名/移动会生成新的媒体 ID，相关房间、字幕元数据与封面缓存不会自动迁移。
- 列表结果按文件修改时间倒序；`media.list()` 有 5 秒内存缓存，并合并并发扫描请求。
- ffprobe 最多 4 个并发；缓存键为 `relPath|size|mtime`，文件大小或 mtime 变化才重新探测。旧缓存缺少 `audioTracks` 会重新探测。
- 探测内容：时长、宽高、视频编码、首选音频编码、像素格式、容器、码率、音频轨列表（index、语言、标题、声道、是否默认）、字幕轨列表（index、编码、语言、标题、默认/forced、是否文本字幕）。
- `POST /api/media/scan` 强制刷新扫描并返回最新列表。

**原画直连判定**

`media.js` 中的 `directPlay`：

- 必须存在视频编码且属于 `h264 / vp8 / vp9 / av1`；
- 音频编码必须属于 `aac / mp3 / opus / vorbis / none`；
- 容器为 `.mp4/.m4v/.mov` 时，仅允许 `h264` 视频 + `aac/mp3/none` 音频；
- 容器为 `.webm` 时，允许 `vp8/vp9/av1` 视频；
- 其它容器（如 MKV）不直连，交给 HLS。

前端在这基础上还有约束：

- 当前浏览器不能解 H.264 时不直连；
- 音频轨多于 1 条时不直连，统一走 HLS 以便切换音轨；
- 实际仍可手动在画质菜单切换；若直连播放解码失败，会标记 `h264Broken` 并切换到 WebM 兼容流。

直连通过 `/api/media/:id/stream` 提供 Range 流（`Accept-Ranges: bytes`、206 分片、HEAD 支持、后缀范围 `bytes=-N`），`Cache-Control: private, max-age=0, must-revalidate`。

**上传**

- 接口：`PUT /api/media/upload?filename=...`，流式写入 `/media/uploads/`；中间件不解析 JSON，按原始请求体流式读取。
- 文件名只保留基名并过滤非法字符；同名文件自动追加时间戳；先写 `.part` 再原子 rename。
- 超过 `MAX_UPLOAD_MB`（默认 8192 MB）会被拒绝；上传完成后强制刷新媒体库并返回媒体项。
- 注意：目前没有全站/用户总量配额或上传频率限制（见安全边界）。

### 3.6 播放与转码原理

**播放路径选择**

```text
媒体项 media
  ├─ canDirectPlay()（源文件 directPlay + 浏览器可解 + 单音轨）
  │    └─ 原画直连：/api/media/:id/stream（HTTP Range）
  ├─ TRANSCODE_MODE=live
  │    ├─ 浏览器需要 H.264？ ── 否 → WebM/VP8+Opus 实时流
  │    └─ 是 → 实时 HLS：
  │              ├─ 若 copy 可用且选择原画复制 → -c:v copy（H.264）
  │              └─ 否则按请求画质单路转码（VAAPI 或 libx264）
  └─ TRANSCODE_MODE=vod
       └─ 整片 HLS 阶梯（480/720/1080/1440/2160 按源与上限裁剪）
```

**实时模式（`live`，compose 默认）**

- 每个观众、每部影片对应一路 ffmpeg：
  - 同一用户对同一影片重新起流时会先停掉上一路；
  - 全局实时会话数达到 `LIVE_MAX_SESSIONS`（默认 4）时，会停止 `lastAccess` 最旧的会话腾位；
  - 从指定进度 `-ss` 开始转码，HLS 使用 `EVENT` 播放列表（`hls_list_size 0`），生成首个切片即可播放；
  - 切片长度 `LIVE_SEGMENT_SECONDS`（默认 2 秒），输出位于 `data/live/<sessionId>/`；
  - 会话启动等待播放列表生成，超时 `LIVE_START_TIMEOUT_SECONDS`（默认 30 秒）；
  - 无请求超过 `LIVE_IDLE_MINUTES`（compose 默认 5 分钟）后由定时器回收；启动时清理不属于当前会话的孤儿目录；容器优雅退出时停止全部 ffmpeg。
- 拖动 / 切画质 / 切音轨由客户端重新请求 `/api/media/:id/live` 起新流；若 hls.js 遇到 404/410 或致命媒体错误，会自动重启实时流或切换 WebM。
- **原画直接封装（copy）**：
  - 条件：视频编码 `h264`，像素格式为 `yuv420p` / `yuvj420p` 或未知；前端还需当前浏览器支持 H.264；
  - 视频 `-c:v copy` 不重新编码；音频为 AAC/MP3 时 `-c:a copy`，否则转 AAC `128k/48kHz/立体声`；
  - 输出档位取源分辨率高度（对 H.264/AAC 的 MKV 等容器可接近零转码 CPU，拖动时从新位置重新封装）；
  - 开头失败时前端自动回退实时转码。

**WebM 兼容流**

- 入口：`GET /api/media/:id/live-webm?position=...&height=...&audioIndex=...`。
- 触发：`live` 模式下浏览器不支持 H.264，或前端 H.264 解码失败 / 直连解码失败。
- 编码：`libvpx` VP8 + `libopus` Opus，分辨率按画质阶梯缩放，码率取对应档位；通过 HTTP 管道输出实时 WebM，浏览器原生 `<video>` 播放。
- 客户端断开时通过 `res` 的 `close` 事件杀掉 ffmpeg（不是 `req.close`，避免 GET 请求体读完即误杀）。
- 并发限制：`reserveWebm()` 在启动 ffmpeg 前占位，全局最多 `LIVE_MAX_SESSIONS` 条、每用户最多 1 条，超限返回 429；连接关闭或结束释放占位。
- 拖动、切画质、切音轨或流中断会重新请求并按新的进度/参数起流。

**VOD 模式（`vod`）**

- 通过 `/api/media/:id/hls/start` 启动整片转码，任务进入**单进程串行队列**，避免多任务同时压垮 NAS CPU。
- 画质阶梯 `buildLadder()`：
  - 候选高度 `[480, 720, 1080, 1440, 2160]`；
  - 仅生成不超过源分辨率且不超过 `HLS_MAX_HEIGHT` 的档位；
  - 若源/上限不是候选高度且上限 ≥ 480，会追加按上限取偶数的最高档；
  - 宽度按源宽高比计算并取偶数；
  - 码率按 `width * height * 24 * 0.1 / 1000` kbps 估算，并夹在 400–20000 kbps。
- 每档 `ffmpeg` 输出独立目录 `<data>/transcodes/<mediaId>/<height>/index.m3u8` 与 `seg_*.ts`，状态写入 `state.json`；`state.json` 被 `/hls` 静态路由显式禁止访问。
- 进度从 ffmpeg `-progress pipe:1` 的 `out_time_us/out_time_ms` 读取并持久化，约每 800 ms 通过 Socket.IO `hls:progress` 广播。
- 单档失败记录 `error`；全部成功为 `done`，部分失败为 `partial`，全部失败为 `error`。删除/重试通过 `DELETE /api/media/:id/hls`，取消任务并删除该媒体转码目录。
- OSD 打开未直连影片时前端可自动调用 `hls/start`；首个可用档位就绪后自动加载并开始播放。

**硬件加速（Intel VAAPI）**

- 启用条件：`HWACCEL=vaapi` 且 `H264_ENCODER=h264_vaapi`。
- 需要容器挂载 `/dev/dri` 且进程有权限访问 `VAAPI_DEVICE`（默认 `/dev/dri/renderD128`）。
- 实时与 VOD 转码均使用：
  - 解码：`-hwaccel vaapi -hwaccel_device <device> -hwaccel_output_format vaapi`
  - 缩放：`scale_vaapi=w=-2:h=<height>`
  - 编码：`h264_vaapi`，质量用 `-qp <TRANSCODE_CRF>`，GOP 按切片时长 × 30 估算
- 未启用或编码器不是 `h264_vaapi` 时使用 libx264：
  - 实时：`-preset <TRANSCODE_PRESET> -tune zerolatency -profile:v high -crf <CRF>`，并设置 maxrate/bufsize、强制关键帧；VOD 不启用 zerolatency。
  - 音频统一 AAC 128k、双声道、48 kHz。
- 注意：NAS 软编 4K 通常慢于实时，所以 compose 默认 `HLS_MAX_HEIGHT=1080`；需要 4K 转码时提高上限并依赖核显硬编或更强 CPU。HDR / 10-bit 源目前不做 tone mapping，直接转 8-bit SDR 可能发灰，建议原画直连或外部先转 SDR。

**音轨与内嵌字幕**

- 音轨列表来自 ffprobe；默认音轨优先 `default` 标记，否则第一条。请求传入的 `audioIndex` 是 ffmpeg 流 index（`0:<index>`），未传则 `0:a:0?`。
- 实时 HLS 与 WebM 都会按该映射选音轨；切换即重起当前用户的流，不改变其他人的音轨。
- 内嵌文本字幕通过 ffmpeg `-map 0:<streamIndex> -c:s webvtt -f webvtt -` 提取，结果作为 `source=embedded` 的字幕导入并启用；重复提取同一轨会复用已有文件。
- 图片字幕轨（`track.text === false`，如 PGS/VobSub/dvdsub）不支持转文本，接口返回 400。

**转码缓存清理（`cache.js`）**

清理对象是 `data/transcodes/<mediaId>/`（实时 `live/` 会话由 `live.js` 自己按空闲/退出清理）。定时器与规则：

- 启动后首次延迟 `min(60 秒, SWEEP_MINUTES)` 执行，之后每 `TRANSCODE_CACHE_SWEEP_MINUTES`（默认 60 分钟）执行；设为 0 关闭定时器，管理员仍可手动清理。
- 保护集合（不删除）：
  - 正在转码、排队中的媒体；
  - 当前有观众的房间所对应的媒体；
  - 最近 `TRANSCODE_CACHE_PROTECT_MINUTES`（默认 30 分钟）内访问过 `/hls/...` 的媒体；
- 媒体目录不可读或媒体扫描失败时，整轮跳过，避免把全部缓存误判为孤儿删除；
- 删除原因：
  - `orphan`：媒体库中已不存在该 mediaId；
  - `ttl`：超过 `TRANSCODE_CACHE_TTL_HOURS`（默认 168 小时 = 7 天）未使用（`0` 表示不按时间清理）；
  - `quota`：总大小超过 `TRANSCODE_CACHE_MAX_GB`（默认 20 GB），按最后使用时间从旧到新淘汰（`0` 表示不限制）；
- 统计结果缓存 15 秒；`sweep` 同时只运行一轮。

### 3.7 同步放映原理

**服务端权威状态（`hub.js`）**

每个房间在内存中维护：

```js
{
  playback: { paused, position, updatedAt, rate: 1 },
  viewers: Map<socketId, { userId, name, color, joinedAt }>,
  duration,
  lastAction
}
```

- 当播放中时，任意时刻的权威进度为：

  ```text
  position = playback.position + (Date.now() - playback.updatedAt) / 1000 * rate
  ```

  暂停时直接返回 `playback.position`；有 `duration` 时位置会夹在片长内。
- 加入房间（`room:join`）时：
  - 校验房间存在及访客绑定；
  - 检查房间人数上限（`ROOM_MAX_VIEWERS`，默认 8；观众按 `userId` 去重，同一用户重复连接不占新人数；已在本房间内的连接重新 join 不会因满员被拒）；
  - 加入 Socket.IO 房间与媒体广播组，更新在线观众并广播 `viewers`；
  - 返回房间快照：房间信息、媒体项（含音轨/字幕轨）、最新 playback、观众、VOD HLS 状态或 live 信息。
- 最后一位观众离开后，权威时钟自动暂停在当前位置，避免空房间继续“播放”到片尾。
- 手动操作：Socket 事件 `sync:play` / `sync:pause` / `sync:seek` 携带 `{ roomId, position }`：
  - 校验 socket 当前绑定房间（防止跨房间操作）；
  - 位置非负、有限并夹在时长内，保留 3 位小数；
  - 更新 `paused`、`position`、`updatedAt`、`lastAction`；
  - 向**房间内其他 socket** 广播 `sync:state`（不发给操作者自己）；
  - 返回的 payload 包含动作、操作者信息与 `serverTime`。
- 定时器每 5 秒遍历有观众的房间，向房间内所有人广播 `sync:clock`（`position`、`paused`、`serverTime`）。

**客户端同步逻辑（`public/app.js`）**

- 本地 `video` 的 `play` / `pause` / `seeked` 事件触发 `emitSync`，但会跳过：
  - 切换信号源期间（`suppressUntil` 窗口）；
  - 拖动进度条过程中（`scrubbing`）；
  - 播放自然结束时的 pause。
- 收到远程 `sync:state` 时（忽略自己发出的）：
  - 更新 `P.serverPaused` 与 `P.lastServerPosition`，顶部状态条短暂显示“某某暂停/继续/调整了进度”；
  - `applyPlayback()`：
    - 设置 1.5 秒抑制窗口，避免本地对齐动作回环广播；
    - 先按位置阈值对齐（无论手动操作为暂停或播放）：直连 / VOD 场景偏差 > 0.4 秒 seek；实时 HLS 可寻址范围内偏差 > 0.4 秒直接改 `currentTime`，可寻址范围外偏差 > 0.8 秒重新起流；WebM 偏差 > 0.8 秒重新起流；
    - 再应用播放状态：暂停状态暂停本地视频；播放状态且本地处于暂停时自动 `safePlay()`。若被浏览器自动播放策略拦截，显示点击遮罩并暂停后续自动同步，直到用户点击；
    - 手动暂停 / 继续 / 拖动是离散用户动作，因此不受后台“允许时差”参数影响。
- 收到 `sync:clock` 时（每 5 秒）：
  - 暂停状态：仅当本地仍在播放且与服务端位置差 > 0.8 秒时暂停本地，不强行改暂停位置；
  - 播放状态：只有**播放中的本地进度与服务端进度差超过容许时差**才静默 seek / 重启实时流；
  - 有效阈值：`max(1.2, toleranceSeconds)`，其中 `toleranceSeconds` 来自后台设置，默认 2 秒，允许 0–600 秒；设置为 0 时实际按 1.2 秒生效。
  - 处于切换源、拖动、自动播放被拦截、抑制窗口内或视频未就绪时跳过本轮校准。
- 实时 HLS / WebM 的绝对进度为 `P.live.base + video.currentTime`：流内时间从 0 开始，`base` 记录起流时的影片绝对秒数；流元数据就绪后前端会用实际 `currentTime` 校准 `base`。因此字幕、进度条、同步都使用影片绝对进度，不依赖流内偏移。
- 重连：Socket 重新连接后自动重新 `room:join`，以服务端快照 `applyPlayback(..., { force: true })` 恢复播放状态与进度。
- 手动「对齐」按钮直接调用 `seekAbsolute(lastServerPosition, { forceRestart: true, autoplay: !serverPaused })`，强制按服务端状态重新加载 / 起流。

**同步事件一览**

| 方向 | 事件 | 载荷 |
| --- | --- | --- |
| 客户端 → 服务端 | `room:join` | `{ roomId }`，ack 返回 `{ ok, snapshot }` 或错误 |
| 客户端 → 服务端 | `room:leave` | 无 |
| 客户端 → 服务端 | `sync:play` / `sync:pause` / `sync:seek` | `{ roomId, position }` |
| 服务端 → 客户端 | `sync:state` | `{ paused, position, updatedAt, serverTime, action, by }` |
| 服务端 → 客户端 | `sync:clock` | `{ position, paused, serverTime }` |
| 服务端 → 客户端 | `viewers` | `{ count, viewers: [{ id, name, color }] }` |
| 服务端 → 客户端 | `hls:progress` | 媒体、状态、各档位进度/错误/URL |
| 服务端 → 客户端 | `playback:settings` | `{ toleranceSeconds, subtitleCheckMs }` |
| 服务端 → 客户端 | `subtitles:changed` | `{ mediaId }` |
| 服务端 → 客户端 | `room:closed` | `{ roomId }` |

### 3.8 字幕处理原理

**来源与流程**

1. **本地上传**：前端 `PUT /api/media/:id/subtitles?filename=...` 发送原始二进制，Express 对该路由使用 `express.raw({ type: '*/*', limit: '6mb' })`，业务层限制 5 MB；接收后 `importBuffer()`。
2. **NAS 浏览导入**：
   - `GET /api/media/:id/subtitles/browse?path=...` 列出媒体库中的字幕文件；
   - 使用 `realpath` 解析真实路径，并验证位于 `MEDIA_DIR` 内，防止符号链接/`..` 越出媒体库；
   - 访客额外限制在**当前影片所在目录**，且只显示与影片同名的侧车字幕，隐藏目录层级；
   - `POST /api/media/:id/subtitles/import` 同样做真实路径和范围校验，按 `sourcePath` 去重复用。
3. **扫描同目录侧车**：
   - 匹配规则：文件名等于 `<影片名><字幕扩展名>`，或以下划线/点等开头的 `<影片名>.*`；
   - 按文件大小限制跳过超大文件，单次最多导入 30 条，已有 `sourcePath` 不重复导入。
4. **内嵌字幕提取**：
   - 仅 `track.text === true` 的轨道允许；
   - ffmpeg 转 WebVTT 并限制 5 MB、30 秒超时；
   - 复用同一 `embeddedIndex` 或 `sourcePath=embedded:<index>` 的已有字幕。
5. **在线字幕**：见下文。

**解析与转换**

- 编码识别顺序：UTF-8 BOM → UTF-16LE BOM → UTF-16BE BOM（交换字节后按 LE 解码）→ 严格 UTF-8 → GB18030 → Big5 → 兜底 UTF-8。
- SRT：按空行分块，找含 `-->` 的行解析起止时间，清理 HTML/ASS 样式标签、`\N` 换行、`\h` 空格、HTML 实体。
- ASS/SSA：只解析 `[Events]` 段 `Format`/`Dialogue`，时间按 `H:MM:SS.cc`；文本清理样式与标签。
- 统一去重、按开始/结束时间排序，输出标准 `WEBVTT`；没有任何有效 cue 返回 400。
- 文件保存为 `data/subtitles/<mediaId>/<randomId>.vtt`，权限 0600；元数据进入 `store.json`。
- 语言由文件名推断（`zh / cht / en / ja / ko` 等），标签优先 `track.title` / 传入 label，否则语言名或文件名。

**前端渲染与同步**

- 读取 `/api/subtitles/:id/file` 获取 WebVTT 文本，`parseVtt()` 解析最多 5000 条 cue。
- 不把字幕挂到 `<track>`，而是用专门的 `#subtitle-layer` DOM 层：每次按 `currentPosition() + subtitleOffset` 过滤 `start <= position < end` 的 cue，用 `textContent` 渲染。
- 定时器间隔由后台 `subtitleCheckMs` 控制（50–2000 ms，默认 200 ms），在 `seeked`、字幕切换、延迟调整时立即刷新。
- 延迟调整步长 0.5 秒，范围 ±30 秒；按影片保存到 `localStorage`（键包含 mediaId）。
- 字幕选择同样按媒体保存在 `localStorage`，重新进入同一影片自动恢复；切换影片/源不会重置字幕。
- 删除字幕：`DELETE /api/subtitles/:id`，要求访客先通过绑定媒体校验，且必须是上传者本人或管理员；删除后广播 `subtitles:changed`。
- 字幕变化（上传/导入/在线/内嵌/扫描/删除）都会向全站广播 `subtitles:changed`，房间内前端只在自己媒体匹配时刷新列表，不需要手动刷新。

**在线字幕（`online-subtitles.js`）**

- 数据源：`SUBTITLE_ONLINE_BASE`，默认 `https://api.thesubtitledb.org`；请求带 `client=cinesync` 与 User-Agent。
- 搜索 `GET /api/media/:id/subtitles/search?q=&lang=&limit=...`：
  - 默认按文件名移除扩展名后请求 `/v1/by-releasename`，多取结果后按发布名 token 重合度与格式排序；
  - 指定自定义查询时请求 `/v1/by-title`；无结果时回退到片名（拉丁标题/清理后的标题）搜索；
  - 语言参数清洗为字母/连字符，支持 `zh/zt/en/ja/ko/any`，结果按语言过滤（`any` 不过滤）；
  - 响应包含匹配影片信息、总数与条目列表；单次超时 12 秒。
- 下载 `POST /api/media/:id/subtitles/online`：按数字 ID 请求 `GET /get/<id>`，跟随重定向，超时 30 秒，限制 5 MB，根据 MIME 或文件头识别 SRT/ASS/VTT 格式，再交给 `importBuffer()` 转 WebVTT；同一在线来源已有字幕会复用。
- 限流（按用户或 IP）：搜索 30 次/分钟；下载 12 次/分钟。
- 隐私提示：搜索会把片名/文件名发送给第三方公共服务；下载内容版权与准确性由使用者自行确认。

### 3.9 封面抓取原理

- 每个影片封面缓存到 `data/posters/<mediaId>.jpg`，通过 `/api/media/:id/poster` 读取（需要登录，访客仅能读绑定影片的封面）。
- 首页渲染后前端最多触发两轮 `POST /api/media/posters`，每轮服务端最多尝试 6 部影片、总时限 12 秒，避免阻塞首页。
- **本地优先**：
  - 按影片同目录查找 `<影片名>.jpg/.jpeg`、`-poster.jpg`、`.poster.jpg`、`_poster.jpg`、`-cover.jpg`、`.cover.jpg`；
  - 若该目录只包含一部影片，还查找 `poster.jpg`、`folder.jpg`、`cover.jpg` 及其 jpeg 版本和文件名含 poster/folder/cover/海报/封面的 jpg；
  - 校验文件大小 ≤ 8 MB 且开头是 JPEG 魔数 `FF D8 FF`，通过后复制到封面缓存；不访问网络。
- **豆瓣抓取**（缺失时）：
  - 片名清洗：去掉分辨率/编码/音轨/字幕/网站等噪声、年份提取，中文片段优先搜索；
  - 请求 `https://movie.douban.com/j/subject_suggest?q=...`，使用随机 `bid` Cookie、浏览器 UA、Referer，7 秒超时；全局 `dns.setDefaultResultOrder('ipv4first')` 减少 IPv6 空响应问题；
  - 匹配评分：标题精确/前缀/包含等打分 + 年份相同加 15、相差 > 1 年减 20，低于 40 分放弃；
  - 先下大图 `/l_ratio_poster/`，失败回退原图；图片响应大小 ≤ 8 MB，先写 `.tmp` 再 rename；
  - 串行请求，间隔约 1.8–2.5 秒避免豆瓣限流；失败影片在内存中冷却 15 分钟；同一时刻只运行一轮刷新。
- 本地图片与封面缓存只读/写 `data` 与 `media`，不删除原图。

### 3.10 安全设计与已知残余风险

**已实现的安全措施**

- 密码 scrypt 加盐哈希 + 恒定时间比较；会话 Cookie `HttpOnly`、`SameSite=Lax`，HTTPS 可加 `Secure`。
- 登录失败按 IP 自动封禁，管理员解锁路径限速；初始化与同名注册并发锁。
- 分享码兑换 IP 限流与失败锁；访客仅能访问绑定房间/媒体；停用分享码或关闭房间会注销访客会话。
- 非 GET 请求 Origin 校验 + Socket.IO Origin 校验；API 禁止缓存。
- `/hls` 路径先重复解码、拒绝 `..`/编码穿越/反斜杠/NUL，再强制目标位于 `data/transcodes/<mediaId>/` 内，校验访客媒体权限后才交给静态中间件；禁止访问 `state.json`。
- `/live` 只允许会话所属用户或管理员访问，校验访客媒体绑定；WebM 实时流有全局与单用户并发上限。
- 字幕：单文件 5 MB、单媒体 100 条、在线搜索/下载限流、文本提取超时与大小限制；NAS 浏览/导入使用 `realpath` 限定媒体库，访客限定当前影片目录与同名字幕。
- 上传文件名清洗、流式写 `.part` 原子替换、单文件大小限制；JSON body 限制 256 KB；Socket 最大包 1 MB。
- 响应安全头、备份/临时文件静态访问拦截；上传/字幕/封面文件名与路径均做转义或路径约束。
- 容器以非 root `node` 运行，compose 启用 `no-new-privileges:true`。

**已知残余风险与部署建议**

1. **明文 HTTP 与 Cookie**：默认 compose 不启用 HTTPS，`SECURE_COOKIES=0`、`TRUST_PROXY=0`。公网或不可信网络必须套 HTTPS 反向代理并设置两者；不要把 8090 直接暴露公网。反向代理需正确传递 WebSocket Upgrade 与 `X-Forwarded-*`。
2. **上传配额/限速**：当前只有单文件上限，没有全站/用户总量配额、剩余磁盘检查或上传频率限制。成员账号可反复上传大文件耗尽磁盘；只审核可信用户，必要时在外部加配额或反向代理限制。
3. **缺少 CSP**：已有输出基本经过 `esc()`/`textContent`，但未设置 `Content-Security-Policy`，且 `openModal` 接受原始 HTML，后续新增未转义插值可能引入 XSS。修改前端时务必转义外部数据；可考虑增加 CSP（注意 `index.html` 内联启动脚本）。
4. **外部下载重定向**：封面与在线字幕下载跟随外部重定向，未做私有 IP/主机允许列表，存在上游被篡改或 DNS 劫持时的 SSRF 线索。若部署在敏感内网，考虑代理/出口限制。
5. **5 位数字分享码**：仅 10 万种组合，虽有单 IP 限流，但分布式来源仍可消耗码空间；面向公网可改为更长字母数字码或增加全局失败预算（会改变交互）。
6. **初始化接口公开**：某个新实例在无用户时，任何能访问 `/api/setup` 的人都可以创建管理员；首次初始化前只在本机/可信局域网开放。
7. **凭据管理**：不要把账号密码、SSH 信息或 `.env` 里的密钥提交进仓库/聊天记录；共享部署文档时注意脱敏。
8. **环境变量重置窗口**：`USER_ADMIN_STATUS=0` 时 `POST /api/admin/reset` 是公开接口，用于找回管理员密码；应只在可信网络或临时维护窗口启用，重置后改回 `1`。环境变量中的管理员密码为明文，`.env` 需妥善保管且不要打包进镜像/仓库。

---

## 4. 配置项参考

### 4.1 环境变量表

| 环境变量 | 代码默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8080` | 容器内 HTTP 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址（Dockerfile 固定设置） |
| `DATA_DIR` | 本地 `data`；镜像 `/data` | 数据目录，必须持久化 |
| `MEDIA_DIR` | 本地 `media`；镜像 `/media` | 媒体目录 |
| `HLS_MAX_HEIGHT` | 代码 `2160`；compose 默认 `1080` | 转码最高档位，按源分辨率裁剪 |
| `HLS_SEGMENT_SECONDS` | `4` | VOD HLS 切片秒数 |
| `MAX_UPLOAD_MB` | `8192` | 单文件上传上限（MB） |
| `TRANSCODE_PRESET` | `veryfast` | libx264 预设 |
| `TRANSCODE_CRF` | `21` | x264 CRF；VAAPI 模式下作为 `-qp` |
| `TRANSCODE_THREADS` | `0` | 单 ffmpeg 线程数，0=自动 |
| `H264_ENCODER` | `libx264` | 编码器；Intel 核显设 `h264_vaapi` |
| `HWACCEL` | 空 | 设为 `vaapi` 启用核显解码/编码 |
| `VAAPI_DEVICE` | `/dev/dri/renderD128` | VAAPI 渲染节点 |
| `AUTO_TRANSCODE` | `1` | 当前代码中已解析但尚未参与逻辑；VOD 房间创建和前端打开需转码影片时仍会自动触发预热 / 转码请求 |
| `TRANSCODE_MODE` | 代码 `vod`；compose 默认 `live` | `live`=边转边看；`vod`=整片预转码 |
| `LIVE_SEGMENT_SECONDS` | `2` | 实时 HLS 切片秒数 |
| `LIVE_MAX_SESSIONS` | `4` | 实时 HLS 会话与 WebM 流全局并发上限 |
| `LIVE_IDLE_MINUTES` | 代码 `10`；compose 默认 `5` | 实时会话无请求回收时间（分钟） |
| `LIVE_START_TIMEOUT_SECONDS` | `30` | 实时流等待播放列表启动超时 |
| `TRANSCODE_ENABLED` | `1` | 关闭后只允许原画直连 |
| `ROOM_MAX_VIEWERS` | `8` | 单房间观众上限（按用户去重） |
| `LOGIN_MAX_FAILURES` | `5` | 同一 IP 连续密码错误封禁阈值 |
| `USER_ADMIN_USERNAME` | 空 | 管理员登录账号；首次启动同时提供账号与密码时自动创建管理员 |
| `USER_ADMIN_PASSWORD` | 空 | 管理员密码（明文环境变量，6–128 位）；仅启动时生效 |
| `USER_ADMIN_DISPLAY_NAME` | 空 | 管理员昵称，可选 |
| `USER_ADMIN_STATUS` | `1` | `1`=管理员正常登录；`0`=忘记密码，进入页面重置流程 |
| `SESSION_TTL_DAYS` | `30` | 登录会话有效期（滑动刷新，天） |
| `SUBTITLE_ONLINE` | `1` | 是否启用在线字幕搜索/下载 |
| `SUBTITLE_ONLINE_BASE` | `https://api.thesubtitledb.org` | 在线字幕接口地址（可改代理） |
| `TRANSCODE_CACHE_TTL_HOURS` | `168` | VOD 缓存未使用保留小时数，0=不按时间清理 |
| `TRANSCODE_CACHE_MAX_GB` | `20` | VOD 缓存总量上限（GB），0=不限制 |
| `TRANSCODE_CACHE_SWEEP_MINUTES` | `60` | 自动清理间隔（分钟），0=关闭定时清理 |
| `TRANSCODE_CACHE_PROTECT_MINUTES` | `30` | 最近访问缓存保护分钟数 |
| `SECURE_COOKIES` | `0` | HTTPS 下应设为 `1`，Cookie 加 `Secure` |
| `TRUST_PROXY` | `0` | 反向代理后设为 `1`，信任 `X-Forwarded-*` 并用于限流 IP/链接协议 |
| `LOG_REQUESTS` | `0` | 打印 HTTP 请求日志（排障用） |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `ffmpeg` / `ffprobe` | 可执行文件路径 |
| `TZ` | Dockerfile/compose `Asia/Shanghai` | 时区 |

> 注意：`docker-compose.yml` 只透传了上表中的一部分环境变量。若你在 `.env` 中设置 `TRANSCODE_ENABLED`、`SESSION_TTL_DAYS`、`LOG_REQUESTS`、`TRANSCODE_CACHE_PROTECT_MINUTES`、`SUBTITLE_ONLINE_BASE`、`TRANSCODE_CRF`、`HLS_SEGMENT_SECONDS` 等未在 compose `environment` 中列出的变量，**必须在 `docker-compose.yml` 的 `environment` 中补上对应条目**，否则这些值不会进入容器。

### 4.2 端口、挂载与权限

- `.env` 中 `CINESYNC_PORT` 只影响宿主机端口映射（compose 的 `${CINESYNC_PORT:-8080}:8080`），容器内始终监听 `8080`。
- 持久化至少挂载 `data` 与 `media`；媒体目录默认支持子目录递归 3 层。
- 以 UID 1000 运行时，挂载目录需要有读写权限；若宿主机用户不同，可用 compose `user` 或调整目录属主。
- 挂载 `/dev/dri` 才可使用 VAAPI；不同 NAS 的 `render`/`video` GID 可能不同，需同步调整 `group_add`。

---

## 5. API 与 Socket 速查

### 5.1 HTTP 接口

除 `/api/health`、`/api/site`、`/api/bootstrap`、`/api/setup`、`/api/register`、`/api/login`、`/api/logout`、`/api/share/redeem` 外，其它 API 均需要有效登录会话 Cookie；带“管理员”的接口还要求 `role=admin`；带“访客限制”的接口拒绝 `role=guest` 或限制其访问范围。

| 分类 | 方法与路径 | 说明 |
| --- | --- | --- |
| 基础 | `GET /api/health` | 健康检查：`{ ok, uptime, version }` |
| 基础 | `GET /api/site` | 站点公开配置（文案/主题） |
| 基础 | `GET /api/bootstrap` | 初始化状态、`adminResetRequired`、`adminReset`（重置时的当前账号/昵称）、当前用户、待审核数（管理员）、站点、playback、前端配置、版本 |
| 认证 | `POST /api/setup` | 首次创建管理员（仅无用户时） |
| 认证 | `POST /api/register` | 提交注册申请（`202 pending`） |
| 认证 | `POST /api/login` | 登录，含 IP 封禁逻辑 |
| 认证 | `POST /api/logout` | 注销当前会话并清 Cookie |
| 认证 | `GET /api/me` | 当前登录用户 |
| 认证 | `POST /api/admin/reset` | 管理员忘记密码重置：仅当 `USER_ADMIN_STATUS=0` 且管理员处于 `reset_required` 时可调用；校验账号/昵称/密码并自动登录 |
| 媒体 | `GET /api/media` | 媒体列表（含封面 URL；访客限制） |
| 媒体 | `POST /api/media/scan` | 强制刷新扫描（访客限制） |
| 媒体 | `GET /api/media/:id` | 单媒体详情与 VOD HLS 状态（访客限制） |
| 媒体 | `PUT /api/media/upload?filename=` | 原始流上传视频（访客限制） |
| 媒体 | `POST /api/media/posters` | 触发一轮封面刷新（访客限制） |
| 媒体 | `GET /api/media/:id/poster` | 读取封面；访客需绑定媒体 |
| 播放 | `GET /api/media/:id/stream` | 原画直连 Range 流；访客需绑定媒体 |
| 播放 | `GET /api/media/:id/hls` | 获取 VOD 各档状态；访客需绑定媒体 |
| 播放 | `POST /api/media/:id/hls/start` | 请求启动 VOD 转码（仅 VOD 模式） |
| 播放 | `DELETE /api/media/:id/hls` | 取消并删除 VOD 转码（访客限制） |
| 播放 | `POST /api/media/:id/live` | 创建实时 HLS 会话（仅 live 模式） |
| 播放 | `GET /api/media/:id/live-webm` | 实时 WebM/VP8+Opus 管道 |
| 播放 | `DELETE /api/media/:id/live` | 停止当前用户在该媒体的实时会话 |
| 静态流 | `GET /hls/:mediaId/...`、`GET /live/:sessionId/...` | 需登录、权限与路径校验；片段缓存 60 秒、m3u8 不缓存 |
| 字幕 | `GET /api/media/:id/subtitles` | 字幕列表 |
| 字幕 | `GET /api/media/:id/subtitles/search` | 在线搜索（30 次/分钟） |
| 字幕 | `POST /api/media/:id/subtitles/online` | 下载在线字幕（12 次/分钟） |
| 字幕 | `GET /api/media/:id/subtitles/browse` | 浏览 NAS 字幕目录 |
| 字幕 | `POST /api/media/:id/subtitles/import` | 从 NAS 导入字幕 |
| 字幕 | `POST /api/media/:id/subtitles/embedded` | 提取内嵌文本字幕 |
| 字幕 | `PUT /api/media/:id/subtitles?filename=` | 上传本地字幕（原始二进制，≤5 MB） |
| 字幕 | `POST /api/media/:id/subtitles/scan` | 扫描同目录侧车字幕 |
| 字幕 | `GET /api/subtitles/:id/file` | 读取 WebVTT |
| 字幕 | `DELETE /api/subtitles/:id` | 删除（上传者或管理员） |
| 房间 | `GET /api/rooms` | 房间列表（访客只返回绑定房间） |
| 房间 | `POST /api/rooms` | 创建房间（访客限制） |
| 房间 | `GET /api/rooms/:id` | 房间详情与初始快照 |
| 房间 | `POST /api/rooms/:id/invite` | 生成 7 天邀请链接（访客限制） |
| 房间 | `POST /api/join/:token` | 兑换邀请获取房间 ID（访客限制） |
| 房间 | `DELETE /api/rooms/:id` | 删除房间（房主或管理员） |
| 管理 | `GET /api/admin/overview` | 待审核用户、用户、房间、分享码、封禁、站点、播放设置、缓存统计 |
| 管理 | `POST /api/admin/users/:id/approve`、`.../reject` | 审核注册申请 |
| 管理 | `POST /api/admin/codes` | 创建分享码 |
| 管理 | `DELETE /api/admin/codes/:id` | 停用分享码并结束相关访客会话 |
| 管理 | `POST /api/admin/codes/clear` | 清除历史；body `{ scope: 'history'\|'all' }`（UI 使用 history） |
| 管理 | `DELETE /api/admin/bans/:id` | 解除 IP 封禁 |
| 管理 | `PUT /api/admin/playback` | 修改 `toleranceSeconds` / `subtitleCheckMs` 并广播 |
| 管理 | `PUT /api/admin/site` | 修改站点文案与主题 |
| 管理 | `POST /api/admin/cache/sweep` | 立即清理转码缓存 |
| 分享码 | `POST /api/share/redeem` | 公开兑换分享码：body `{ code }`，返回 `roomId` / `mode` / 访客信息 |
| 页面 | `GET /`、`/login`、`/join/:token`、`/room/:id` | 返回 SPA `index.html` |

未匹配的 `/api/*` 返回 JSON 404；其它未知路径返回 SPA 页面（方便前端路由）；未捕获异常返回 JSON 500 且不泄露堆栈给客户端。

### 5.2 Socket.IO

- 连接地址为同源 Socket.IO；`io.use` 校验 Origin 与 Cookie 会话，未登录返回 `unauthorized`，跨站返回 `forbidden`。
- 连接建立后服务端立即推送当前 `playback:settings`。
- 事件方向与载荷见 3.7 节同步事件表，以及：
  - `room:join` 由服务端通过 ack 回调返回快照，失败时 `{ ok: false, error }`；
  - 只有加入房间后才能发 `sync:*`，服务端始终以 socket 当前绑定的 `roomId` 为准，忽略跨房间伪造；
  - 房间关闭时服务端广播 `room:closed` 并让相关 socket 离开房间。

---

## 6. 运维、测试与备份

### 6.1 日志与健康检查

- 容器健康检查：每 30 秒请求 `http://127.0.0.1:8080/api/health`。
- 查看容器日志：

  ```bash
  docker compose logs -f cinesync
  ```

- 排障时可临时设置 `LOG_REQUESTS=1`（需在 compose 中透传）打印每条 HTTP 请求的方法、路径、状态码与耗时。
- 媒体探测失败会输出 `[media] ffprobe 不可用...`；转码失败会输出 `[transcode]`、`[live]`、`[live:webm]` 日志；缓存清理会输出 `[cache]` 日志。

### 6.2 测试

```bash
cd cinesync
npm install --include=dev
npm test
```

- 测试框架：`node --test --test-concurrency=1 test/*.test.js`，共 47 个用例。
- 宿主机环境（无 ffmpeg/libx264 时）运行结果：**47 项，42 通过、5 跳过、0 失败**；跳过项为需要 libx264 的实时转码、复制封装、VOD 转码、转码关闭降级（需要 ffmpeg）、Firefox WebM 流测试。
- 容器内（或安装带 libx264/ffmpeg 的环境）可跑满全部转码用例：

  ```bash
  docker run --rm -v "$PWD:/app" -w /app node:22-alpine sh -c \
    "apk add --no-cache ffmpeg && npm install --include=dev && npm test"
  ```

- 覆盖范围：初始化与注册审核、环境变量管理员创建/更新/状态 0 重置/重置后凭据保护、登录/封禁/解锁、房间与分享链接、分享码人数与历史清理、首页房间删除、站点文案、访客权限边界、媒体扫描/Range/上传、字幕上传/转换/侧车/NAS/访客边界、内嵌音轨字幕、在线字幕搜索下载、双人暂停/拖动/人数/关房、实时转码/复制/停止、Firefox WebM、VOD 阶梯与清理、缓存 TTL/容量/保护、Origin 与 WebSocket 防护、API 禁缓存、并发锁、播放时差与字幕间隔广播、HLS 路径穿越、WebM 并发门限、封面匹配与本地优先。

### 6.3 备份与恢复

- **必须备份**：`data/store.json`（账号、房间、分享码、字幕元数据、站点与同步设置）；建议一并备份 `data/probe-cache.json` 与 `data/posters/`（可选，可重建）。
- **按需备份**：`data/subtitles/`（已导入字幕的 WebVTT 文件，丢失后元数据会指向不存在的文件）；`media/` 按你的媒体库策略备份。
- **无需备份**：`data/transcodes/`、`data/live/`（临时缓存，可重新生成）。
- 备份前建议先停容器或复制 `store.json` 的稳定快照，避免正好处于写入瞬间；恢复时保持目录属主 UID 1000 可读写。
- 恢复后需要重新登录（会话在内存中）。

### 6.4 升级与回滚

- 代码升级后重新构建镜像并 `docker compose up -d --build`。
- 镜像内已 vendor `hls.js`，构建过程会执行 `scripts/vendor.mjs`；升级依赖后需保证 `npm install --include=dev` 或镜像构建中的 `npm ci --omit=dev` 能取到 `hls.js`（它是生产依赖）。
- 若需回滚代码，请使用既有 `.bak-<时间>` 快照或备份目录还原对应源码/文档，然后重新构建；只回滚代码通常不会破坏 `data/store.json`，存储层带有向前兼容的迁移逻辑（补齐缺失字段、旧分享码字段等）。

---

## 7. 常见问题与排障

| 现象 | 可能原因 | 处理方式 |
| --- | --- | --- |
| 登录后马上需要重新登录 | 容器重启导致内存会话清空；或 Cookie 被代理/域名切换影响 | 重新登录；检查访问域名/端口是否与 Cookie 设置一致；HTTPS 下确认 `SECURE_COOKIES=1` 与代理配置 |
| 注册后无法登录 | 账号处于 `pending` 等待审核，或已被拒绝 | 管理员进入「管理 → 用户审核」通过；拒绝的账号需重新注册 |
| 登录提示 IP 被封禁 | 同一 IP 连续输错达到阈值 | 管理员在后台「登录封禁」解锁，或活跃管理员用正确密码直接登录自动解锁 |
| 页面一直要求重新设置管理员账号 | `USER_ADMIN_STATUS=0` 且重置尚未完成；或切回状态 1 后再次设为 0 触发新一轮重置 | 在重置页面保存新账号密码；恢复后在 `.env` 中把 `USER_ADMIN_STATUS` 设为 `1` 并重启 |
| 环境变量设置的管理员账号/密码没有生效 | 修改环境变量后未重启；首次创建缺账号或密码；值不符合校验规则；账号与环境变量中的其他用户名冲突；当前 `USER_ADMIN_STATUS=0` | 检查容器是否传入变量（compose 已透传 `USER_ADMIN_*`）并重启；查看 `[admin-env]` 警告日志；重置后如需环境变量接管，请修改账号/密码值再重启 |
| 重置后设置 `USER_ADMIN_STATUS=1`，密码变回旧值 | 修改了环境变量中的账号/密码，启动时按状态 1 的环境变量接管 | 属预期：环境变量是状态 1 时的权威配置；请把 `USER_ADMIN_PASSWORD` 更新为新密码，或清空环境变量中的管理员凭据 |
| 分享码提示不存在/已用完/已过期/已停用 | 码输错、名额耗尽、超过有效期或被停用；也可能对应房间已删除 | 管理员查看分享码状态并重新生成；删除房间后相关码必然失效 |
| 分享码尝试失败过多被锁 | 10 分钟内失败 10 次 | 等待 10 分钟或更换网络；管理员生成新码 |
| 对方打不开邀请链接 | 链接超过 7 天、房间已关闭；或对方未登录/是访客 | 重新生成邀请链接；对方先登录普通账号（访客不能使用邀请链接） |
| 页面显示「点击继续同步播放」 | 浏览器自动播放策略阻止了无用户手势的 `play()` | 点击一次遮罩即可继续，之后保持同步；不是同步故障 |
| 原画播放黑屏/报错、Firefox 无声或无法起播 | 浏览器不支持源编码/H.264 解码器缺失 | 切换画质为 480p/720p 触发服务端 HLS；Firefox 会自动回退 WebM；检查浏览器版本与系统解码器 |
| 画质菜单没有「原画直连」 | 源容器/编码不满足直连条件、多音轨或浏览器不支持 | 使用「原画（直接封装）」（H.264 复制）或实时/VOD 转码档位 |
| 切换音轨无效或提示不可用 | VOD 模式仅支持默认音轨；直连模式在切换时需改走 HLS | 将 `TRANSCODE_MODE` 设为 `live`；直连多音轨会自动走实时流 |
| 转码失败或长时间等待 | libx264 缺失、源文件损坏、CPU 不足、VAAPI 权限/GID 错误 | 查看容器日志中的 ffmpeg 退出信息；在容器内确认 `ffmpeg -encoders` 含 libx264；核显检查 `/dev/dri` 挂载、`group_add`、`VAAPI_DEVICE`；降低 `HLS_MAX_HEIGHT` 或改用 direct/copy |
| VAAPI 启动失败 | 设备未挂载、GID 不匹配、驱动不支持 | 核对 `getent group render video`、compose `group_add`、`HWACCEL=vaapi`、`H264_ENCODER=h264_vaapi`；必要时临时回退 `libx264` 验证 |
| 实时流 429 或提示并发上限 | 实时会话或 WebM 并发达到 `LIVE_MAX_SESSIONS`，或同一用户已有 WebM 流 | 等待旧会话空闲回收（默认 5 分钟）或调大 `LIVE_MAX_SESSIONS`；关闭多余标签页/重复连接 |
| 实时流切画质/拖动慢 1–3 秒 | 实时模式按新进度重启 ffmpeg，属设计行为 | 正常现象；需要频繁拖动时可改用 `vod` 预转码模式（需等待整片生成并占缓存） |
| 字幕不显示 | 字幕为图片格式（PGS 等）、文件超过 5 MB/100 条上限、解析无有效 cue、所选字幕未启用 | 换文本字幕；查看接口报错；确认在字幕下拉框中已选择；图片字幕需外部转换成 SRT/ASS |
| 访客看不到某些 NAS 字幕或目录 | 访客被限制在当前影片目录，且仅显示同名侧车字幕 | 由普通账号从媒体库根目录导入，或使用上传/在线字幕 |
| 封面不显示 | 本地无图且豆瓣搜索失败/被限流、目录无权限 | 在影片目录放 `<片名>-poster.jpg`/`poster.jpg` 后重试；失败 15 分钟后重试；查看 `[poster]` 日志 |
| 删除房间后仍有人可看？ | 访客会话应在删除房间时被注销；浏览器可能保留旧页面 | 删除房间会广播 `room:closed` 并注销访客；强制刷新页面，确认相关分享码已失效 |
| 设置 `toleranceSeconds=0` 仍会纠偏 | 前端为防抖把有效下限设为 1.2 秒 | 属预期行为；若要放宽漂移，设置更大值（如 60） |
| 修改 `.env` 不生效 | compose 未把该变量列在 `environment` 中 | 在 `docker-compose.yml` 的 `environment` 增加对应项后重新 `docker compose up -d` |

---

## 8. 已知限制

- 会话、同步权威时钟、房间观众、实时转码会话均为内存状态，容器重启会丢失；重启后需要重新登录，播放进度重置。
- VOD 转码是单队列串行执行；实时模式每个活跃观众各占一路 ffmpeg，NAS 较弱时需要限制人数或画质。
- 不做 HDR → SDR tone mapping；HDR/10-bit 源转码可能偏灰，建议原画直连或先转 SDR。
- 内嵌图片字幕（PGS/VobSub 等）不支持转为文本；只支持文本字幕轨。
- VOD 模式不支持切换内嵌音轨；多音轨直连会被前端改走实时 HLS。
- 在线字幕依赖 TheSubtitleDB 公共接口，可能因网络、接口变化或上游限流不可用；搜索会把片名/发布名发送给第三方。
- 豆瓣封面抓取可能被上游限流或改版，失败会自动跳过并冷却重试；本地封面优先完全离线。
- 没有弹幕、聊天、播放列表、HDR 处理、用户自助改密/管理界面、全站上传配额等扩展功能；如需要请在现有路由与存储结构上扩展。
- 分享码为 5 位数字，面向公网时安全性有限；分享链接 token 默认 7 天有效。
- 浏览器自动播放策略可能要求用户点击一次才能开始同步播放。

---

## 9. 许可与使用边界

本项目仅用于个人 / 家庭自建观影与学习交流；请确保片源、字幕等内容来源合法，并自行承担公网部署的安全与合规责任。

本项目基于 [MIT License](../LICENSE) 开源。

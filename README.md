# CineSync · 同屏影院

两个人（或一小群人）**真正同步**地看同一部电影：任意一方暂停、拖动进度条，其他人的画面会立刻跟上。支持 480p – 4K 画质、实时在线人数、分享链接，PC / iOS / Android 自适应，一条 `docker compose up` 即可在 fnOS 等 NAS 上运行。

> 本项目**只在容器里运行**：宿主机（以及 fnOS）不需要安装 Node、ffmpeg 或任何系统包，只需要 Docker/Podman 和两个挂载目录。开发与验证全部在 rootless 容器沙盒中完成，不会向物理机写入运行时依赖。

> 完整项目文档（原理、使用方式、配置项、注意事项与排障）：[docs/PROJECT_GUIDE.md](docs/PROJECT_GUIDE.md)

---

## 功能对照

| 需求 | 实现 |
| --- | --- |
| 两人同步观看电影 | Socket.IO 房间 + 服务端权威时钟，暂停 / 播放 / 拖动实时广播，每 5 秒自动校准漂移 |
| 首次进入设置用户、账号、密码 | 首次访问强制进入初始化向导，创建管理员（昵称 + 账号 + 密码）；之后可注册新账号或登录 |
| 管理员环境变量与找回密码 | 可用环境变量自动创建或更新管理员账号密码；`USER_ADMIN_STATUS=1` 正常登录，`=0` 进入忘记密码重置页面 |
| 480p – 4K 解码 | 浏览器原生直连（零 CPU）+ 服务端实时 HLS（480p / 720p / 1080p / 1440p / 2160p，按源分辨率裁剪），可手动切换画质 |
| 实时转码 | 打开需转码的影片时从当前进度起流，边转边看，不再等整片转完；拖动 / 切画质时从新位置重新起流 |
| 原画直接封装 | H.264/AAC 的 MKV 不重新编码，直接复制封装成 HLS，画质等同原片且几乎不占 CPU |
| 核显加速 | Intel 核显通过 VAAPI 解码/编码（`/dev/dri`），NAS 转码 CPU 占用显著下降 |
| Firefox 兼容 | Firefox 无 H.264 解码时自动切 VP8/Opus WebM 实时流，禁用无法播放的「原画」 |
| 任意一方暂停/拖动同步 | `sync:pause` / `sync:play` / `sync:seek` 事件 + 断线重连后的状态恢复 |
| 实时观看人数、分享链接 | 在线观众头像与人数实时推送；分享链接带有时效 token，登录后一键加入 |
| 字幕 | 每个放映室可上传本地 SRT / ASS / SSA / VTT，也可从 NAS 媒体目录浏览选择；自动转 WebVTT，支持扫描影片同目录侧车字幕、字幕延迟微调，按播放绝对进度同步 |
| 内嵌音轨/字幕 | ffprobe 解析视频内的音轨与文本字幕轨；音轨可切换，内嵌字幕可提取为 WebVTT 后同步显示（PGS 等图片字幕暂不支持转文本） |
| 在线字幕 | 按发布名/片名从 TheSubtitleDB 公共接口搜索，支持中文、繁体、英日韩等语言；可一键下载最佳匹配或选择结果，自动转 WebVTT 并同步 |
| 分享码（可设人数） | 管理员生成 5 位数字分享码，可设置 1–100 个使用名额；支持一键清除已用完/过期/停用的历史记录；新建码时若总数超过 20 条，自动清理最旧历史，未使用码保留 |
| 主页分享 | 登录/初始化页面直接显示当前主页链接，可一键复制发给朋友 |
| 首页管理 | 管理员可编辑站点标题、副标题、首页主标题和说明文字；首页可删除自己的放映室（管理员可删任意房间） |
| 字幕检查间隔 | 后台可设置字幕时间与视频进度的检查频率（50–2000 毫秒，默认 200）；修改后 PC / 手机端即时生效 |
| 播放时差容许 | 后台可设置各终端的进度允许误差（秒，0–600）；默认 2 秒，填 60 表示允许 ±1 分钟，超出才自动校准，手动暂停/拖动仍立即同步 |
| 界面 | 暖黑底 + 香槟金单一强调色，衬线标题 / 等宽元信息，2:3 海报与 12 栏式留白；午夜蓝 / 森林 / 玫瑰主题会同步切换标题框、顶栏、卡片和面板底色；豆瓣封面优先 IPv4 并带 bid cookie 自动抓取；本地 poster/folder 图片优先，不受豆瓣限流影响 |
| 安全边界 | HLS 静态文件按媒体目录校验；WebM 实时流有全局限流；分享码访客只能浏览/导入当前影片目录中的同名字幕 |
| 登录安全 | 密码框可切换明文查看；同一 IP 连续输错 5 次自动封禁，管理员后台可手动解锁 |
| 注册需管理员审核 | 注册只提交申请（pending），管理员在「管理 → 用户审核」通过后才能登录 |
| 转码缓存自动清理 | 默认 7 天未使用或超过 20GB 自动回收，播放/转码中的缓存跳过；管理后台可查看占用并手动清理 |
| PC / iOS / Android | 响应式布局 + `playsinline` 内联播放 + iOS 原生 HLS / 其他浏览器 hls.js；手机控制条自动压缩，全屏键始终可见；iPhone 优先原生视频全屏，不支持或开启字幕时使用 CSS 伪全屏，保留自定义控件与字幕 |
| Docker 部署、兼容 fnOS | 多阶段无需构建的前端 + `Dockerfile` / `docker-compose.yml`，fnOS 应用中心 Compose 可直接导入 |

---

## 快速开始（沙盒 / 任意 Docker 主机）

```bash
cd cinesync
cp .env.example .env          # 按需修改端口、画质上限
mkdir -p data media
# 把电影放进 media/（也可以启动后通过网页上传）
docker compose up -d --build
```

打开 `http://<主机IP>:8080`：

1. 首次进入 → 设置昵称、账号、密码（成为管理员）；
2. 上传影片，或把影片放进 `media/` 后在首页点「刷新媒体库」；
3. 「创建放映室」→ 选影片 → 把分享链接发给对方；
4. 对方注册/登录后打开链接，自动进入同一个房间。

构建时默认使用 `registry.npmmirror.com` 加速 npm 依赖、`mirrors.aliyun.com` 加速 Alpine 包；如在海外或使用私有源：

```bash
docker build --build-arg NPM_REGISTRY=https://registry.npmjs.org -t cinesync:1.4.17 .
```

使用 Podman 时命令等价：

```bash
podman build -t cinesync:1.4.17 .
podman run -d --name cinesync -p 8080:8080 \
  -v "$PWD/data:/data:Z" -v "$PWD/media:/media:Z" \
  -e HLS_MAX_HEIGHT=1080 -e TRANSCODE_MODE=live cinesync:1.4.17
```

> `:Z` 仅 SELinux 主机需要；fnOS 基于 Debian，不需要。

---

## 账号审核与分享码

**注册审核**：新用户注册后状态为「待审核」，无法登录；管理员打开顶部「管理」→「用户审核」点击通过/拒绝，通过后立即生效。

**分享码**：

1. 管理员在「管理 → 分享码」选择放映室、有效期和可用人数（1–100），生成 **5 位数字分享码**（如 `48291`）；
2. 每个码最多可绑定管理员设置的人数，每兑换一次消耗一个名额；同一个已登录账号重复兑换不会重复占名额；
3. 访客无需注册，在登录页「分享码」中输入即可进入对应放映室观看（访客只能看这一个房间，看不到媒体库）；
4. 已登录的已审核账号也可以兑换，此时码会绑定到该账号；
5. 管理员可随时「停用」分享码；停用已使用的码会同时结束所有相关访客会话；「清除历史」可批量删除已用完/过期/停用的码，未使用的码保留；新建分享码时若总数超过 20 条，会自动清理最旧的已用完 / 过期 / 停用码，可用码不会被自动删除。

> 访客会话默认最长 24 小时，仅可观看分享码绑定的放映室。分享码为 5 位数字（00000–99999），兑换接口带 IP 限流，避免暴力枚举。

### 管理员账号环境变量

可选环境变量（修改后需重启容器生效）：

| 环境变量 | 说明 |
| --- | --- |
| `USER_ADMIN_USERNAME` | 管理员登录账号 |
| `USER_ADMIN_PASSWORD` | 管理员密码（明文放在 `.env`，注意不要提交到仓库） |
| `USER_ADMIN_DISPLAY_NAME` | 管理员昵称（可选；创建时默认使用账号） |
| `USER_ADMIN_STATUS` | `1`=管理员可正常登录（默认）；`0`=管理员忘记密码，进入重置流程 |

- 首次部署时同时提供有效的账号与密码会自动创建管理员，跳过初始化向导；未提供时仍使用首次初始化向导。
- 已有管理员且 `USER_ADMIN_STATUS=1` 时，启动会按环境变量更新账号 / 昵称 / 密码。
- `USER_ADMIN_STATUS=0` 时管理员账号进入 `reset_required` 状态，不能登录，页面会进入「重新设置管理员账号」；重置后立即恢复并自动登录。
- 页面重置后，未变化的环境变量旧凭据不会覆盖新密码；如需改用环境变量接管，请修改环境变量中的账号或密码后再重启。建议重置完成后把 `USER_ADMIN_STATUS` 调回 `1`。

## 在 fnOS 上部署

fnOS 自带 Docker 应用（首次需在应用中心安装并开启），支持 Compose 项目：

1. 应用中心 → 安装 **Docker** → 打开并开启服务；
2. 在存储空间里建目录，例如 `/vol2/cinesync/`，把本项目放进去（或只放 `docker-compose.yml`，镜像用本机构建）；
3. Docker → **Compose → 新建项目**（需要 Docker Compose v2；fnOS Docker 应用内置）：项目名 `cinesync`，路径选择上一步创建的目录，来源选「创建 docker-compose.yml」，粘贴本仓库的 compose 内容；
4. 建议把 `ports` 改成 `8090:8080` 之类的高位端口——fnOS 自身占用 80/443，HTTP 管理端口是 5666、HTTPS 是 5667；
5. 启动后访问 `http://<NAS IP>:8090`。

注意事项：

- **权限**：镜像以 UID `1000`（`node` 用户）运行，fnOS 默认管理员也是 `1000:1000`，因此把 `data/`、`media/` 建成管理员可读写即可。若你的媒体目录属主不同，可在 compose 里加 `user: "<uid>:<gid>"`。
- **HTTPS**：fnOS 的系统证书只作用于它自己的 Web，Docker 端口是独立监听。要让分享链接走 HTTPS，请另装反向代理（Lucky / Nginx Proxy Manager / 1Panel），并设置容器环境变量 `TRUST_PROXY=1`、`SECURE_COOKIES=1`。参考 `deploy/nginx-cinesync.conf.example`。
- **不要映射 80/443**，会和系统面板冲突。
- 更换 Docker 存储位置不会迁移已有镜像/容器，请提前规划存储空间。
- **挂载示例**：数据目录 `./data` → 容器 `/data`，媒体目录 `./media`（或你的 NAS 媒体目录）→ 容器 `/media`；数据与媒体都应放在你规划的存储空间中。
- **Intel 核显加速（可选）**：将 `/dev/dri` 挂载进容器，按 NAS 实际 GID 配置 `group_add`（可用 `getent group render video` 查看），并设置 `HWACCEL=vaapi`、`H264_ENCODER=h264_vaapi`；H.264/AAC 片源优先原画复制，不重新编码。
- 换机器或 GID 不同时，用 `getent group render video` 查看并修改 compose 的 `group_add`。
- VOD 缓存默认每小时检查一次；管理后台「转码缓存」显示当前占用、上次释放量，并可点「立即清理」。正在转码或有人观看的目录不会删。

---

## 画质与转码策略

播放有两条路径，按源文件自动选择：

1. **原画直连**：`MP4/M4V/MOV + H.264 + AAC`（以及 `WebM + VP8/VP9`）直接通过 HTTP Range 播放。
   4K H.264 走这条路时**服务端零 CPU**，能否流畅只取决于播放设备硬解能力。
2. **HLS 转码**：MKV / HEVC / 其他编码走服务端 ffmpeg，支持两种模式：

   - **`live` 实时模式（默认）**：从房间当前进度启动 ffmpeg，只生成当前选中画质，2 秒切片，首个切片生成即可播放；拖动 / 切画质会从新位置重新起流（约 1–3 秒），不再等待整片转码。
   - **Firefox 兼容**：优先尝试原画 / H.264；如果 Firefox 实际没有 H.264 解码器，会自动回退到 **VP8 + Opus 的 WebM 实时流**，并隐藏「原画」，改为 480p / 720p / 1080p 转码画质。Chrome / Edge / Safari 不受影响。
   - **`vod` 预转码模式**：整片生成 `480p / 720p / 1080p / 1440p / 2160p` 阶梯，低画质先生成；适合拖动频繁、多人同时看，但起播要等 480p 全片完成，且占缓存。

   两种模式都遵守 `HLS_MAX_HEIGHT`，按源分辨率裁剪，可在「画质」菜单切换。

工程上的现实（重要）：

- x264 **软编 4K 在 NAS 上普遍慢于实时**（低功耗 CPU 更明显），所以 compose 默认 `HLS_MAX_HEIGHT=1080`。要看 4K 请优先用「原画直连」；确实需要 4K 转码时把上限改成 `2160`，并开启核显硬编（见下方 Intel 核显说明）或使用更强的 CPU。
- HDR / 10-bit 源转 HLS 目前是**直接丢弃 HDR 元数据**转 8-bit SDR，画面可能偏灰；这类片源建议直连，或在外部先做 tonemap。
- HEVC 的浏览器支持很碎（Safari 好，Chrome/Edge 依赖系统解码，Firefox 基本不支持），所以服务端默认转 H.264，兼容性最好；Firefox 没有 H.264 解码器时自动走 VP8/WebM。
- H.264 + AAC 的 MKV 会优先走「原画（直接封装）」：`-c:v copy -c:a copy`，不重新编码，画面与源码一致；拖动时从新位置重新封装。
- Intel 核显（UHD 630 等）通过 VAAPI 解码/编码：容器挂载 `/dev/dri`，`H264_ENCODER=h264_vaapi`、`HWACCEL=vaapi`；CPU 只负责调度，占用显著低于 libx264。
- 实时模式的切片在 `data/live/<sessionId>/`，停止 / 空闲 5 分钟后自动删除；VOD 产物在 `data/transcodes/<mediaId>/`，默认 7 天未使用删除、总量上限 20GB，管理后台可查看并「立即清理」。
- 实时模式每个活跃观众占一个 ffmpeg 进程；两人观看就是两路。NAS CPU 较弱时建议默认 720p 或更低，4K 优先原画直连。
- Firefox 原画需要系统里有 H.264 解码器（OpenH264 / libavcodec-freeworld）。没有时自动走 WebM/VP8，NAS 上 720p 通常能跑 2–3 倍速；拖动后要等可切 480p。

---

## 字幕

- 入口在放映室右侧「字幕」面板；
- 支持上传 `.srt` / `.ass` / `.ssa` / `.vtt`，服务端自动识别 UTF-8 / GB18030 / Big5 / UTF-16 编码并转成 WebVTT；
- **扫描同目录**会自动导入与影片同名的侧车字幕，例如：
  - `电影名.srt`
  - `电影名.zh.srt`
  - `电影名.cht.ass`
- 字幕由前端按**影片绝对进度**渲染，所以直连、HLS 实时转码、Firefox WebM 回退都能对齐；拖动和暂停不需要重新加载字幕；
- 每个观众可以独立选字幕、开关、微调延迟（±0.5s），互不影响；
- 字幕文件保存在 `data/subtitles/<mediaId>/`，元数据写入 `store.json`；
- 访客也可以为绑定影片选择字幕、上传本地字幕、导入当前影片目录中的同名 NAS 字幕、在线搜索或提取内嵌字幕；只能操作当前放映室的影片。删除字幕仍仅限上传者本人或管理员。

---

## 同步是怎么做的

- 服务端为每个房间维护权威状态：`{ paused, position, updatedAt }`；
- 任何成员 `play / pause / seek` 时上报当前时间，服务端更新后广播给房间内其他成员；
- 客户端收到广播后：暂停态直接对齐；播放态若偏差 > 0.4s 就 seek；
- 服务端每 5 秒广播一次 `sync:clock`，客户端在播放中偏差超过后台设置的「允许时差」时静默纠偏（默认 2 秒，最小生效值 1.2 秒，可在后台设置 0–600 秒；手动暂停 / 播放 / 拖动不受该值影响，始终立即同步）；
- 本人操作会被标记忽略（不会自我回环），切换画质/加载时短暂静音同步事件，避免误广播；
- 断线重连后重新 `room:join`，按服务端状态恢复进度与播放/暂停。

---

## 配置项

| 环境变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `8080` | 容器内监听端口 |
| `DATA_DIR` | `/data` | 账号、房间、转码产物（必须持久化） |
| `MEDIA_DIR` | `/media` | 影片目录，支持子目录（递归 3 层） |
| `HLS_MAX_HEIGHT` | `2160`（compose 中为 1080） | 转码最高档位 |
| `MAX_UPLOAD_MB` | `8192` | 单文件上传上限 |
| `HLS_SEGMENT_SECONDS` | `4` | HLS 分片长度 |
| `TRANSCODE_PRESET` | `veryfast` | x264 预设 |
| `TRANSCODE_CRF` | `21` | 画质/体积权衡 |
| `TRANSCODE_THREADS` | `0` | 单进程线程数，0=自动 |
| `H264_ENCODER` | `libx264` | 编码器；Intel 核显设为 `h264_vaapi` |
| `HWACCEL` | 空 | 设为 `vaapi` 使用核显解码/编码 |
| `VAAPI_DEVICE` | `/dev/dri/renderD128` | VAAPI 渲染节点 |
| `AUTO_TRANSCODE` | `1` | 当前代码已解析但尚未参与逻辑；VOD 房间创建和前端打开需转码影片时仍会自动触发转码 |
| `TRANSCODE_MODE` | `vod`（compose 默认 `live`） | `live`=边转边看；`vod`=整片预转码 |
| `LIVE_SEGMENT_SECONDS` | `2` | 实时模式切片长度（秒） |
| `LIVE_MAX_SESSIONS` | `4` | 实时模式最多同时保留的 ffmpeg 会话 |
| `LIVE_IDLE_MINUTES` | `5` | 实时会话无请求多久后回收（分钟） |
| `TRANSCODE_ENABLED` | `1` | 关闭后只允许原画直连 |
| `ROOM_MAX_VIEWERS` | `8` | 单房间人数上限 |
| `LOGIN_MAX_FAILURES` | `5` | 同一 IP 连续密码错误多少次后自动封禁 |
| `USER_ADMIN_USERNAME` | 空 | 管理员登录账号；首次启动时与密码一起提供可自动创建管理员 |
| `USER_ADMIN_PASSWORD` | 空 | 管理员密码（明文环境变量，修改后重启生效） |
| `USER_ADMIN_DISPLAY_NAME` | 空 | 管理员昵称，可选 |
| `USER_ADMIN_STATUS` | `1` | `1`=管理员正常登录；`0`=忘记密码，页面重新设置账号密码 |
| `SUBTITLE_ONLINE` | `1` | 是否启用在线字幕搜索/下载 |
| `SUBTITLE_ONLINE_BASE` | `https://api.thesubtitledb.org` | 在线字幕接口地址（可换成代理） |
| `TRANSCODE_CACHE_TTL_HOURS` | `168` | 转码缓存保留小时数，`0`=不按时间清理 |
| `TRANSCODE_CACHE_MAX_GB` | `20` | 转码缓存总量上限，`0`=不限制 |
| `TRANSCODE_CACHE_SWEEP_MINUTES` | `60` | 自动清理间隔（分钟），`0`=关闭定时清理 |
| `TRANSCODE_CACHE_PROTECT_MINUTES` | `30` | 最近访问过的缓存保护时长，避免边看边删 |
| `SECURE_COOKIES` | `0` | HTTPS 下设为 1 |
| `TRUST_PROXY` | `0` | 反向代理后设为 1 |
| `SESSION_TTL_DAYS` | `30` | 登录会话有效期（天） |
| `LOG_REQUESTS` | `0` | 打印 HTTP 访问日志（排障用） |

---

## 界面预览

| 首页 | 放映室（双人同步中） |
| --- | --- |
| ![首页](docs/home.png) | ![放映室](docs/room-sync.png) |

| 管理后台（审核 · 分享码 · 播放同步） | 分享码访客 |
| --- | --- |
| ![管理后台](docs/admin.png) | ![访客](docs/guest-room.png) |

截图来自沙盒里的真实运行实例（演示账号 + 演示视频）。

## 目录结构

```
cinesync/
├── src/
│   ├── app.js         # Express 路由 + Socket.IO 事件
│   ├── auth.js        # scrypt 密码、会话、Cookie、登录限流
│   ├── config.js      # 环境变量
│   ├── hub.js         # 房间权威时钟 + 在线状态
│   ├── media.js       # 媒体扫描、ffprobe、Range 流、上传
│   ├── store.js       # JSON 持久化（原子写）
│   ├── transcode.js   # HLS 阶梯转码队列与进度
│   ├── subtitles.js   # 字幕解码、SRT/ASS→WebVTT、侧车扫描
│   └── server.js      # 启动入口
├── public/            # 无构建步骤的 SPA（原生 ESM + hls.js）
├── test/              # node:test 集成测试（含双端同步）
├── deploy/            # Nginx 反代示例
├── Dockerfile
└── docker-compose.yml
```

---

## 测试

```bash
npm install --include=dev
npm test
```

覆盖：初始化/注册审核/登录/会话、环境变量管理员创建与更新、`USER_ADMIN_STATUS=0` 忘记密码重置与并发锁、房间与分享链接权限、分享码多人数与历史清理、首页房间删除、站点文案、密码明文切换、IP 封禁与解锁、访客权限边界、媒体扫描、Range 直连、上传、字幕 SRT/ASS 转换与侧车扫描、内嵌音轨/字幕解析与提取、在线字幕搜索/下载、双端暂停/拖动/人数/关房、实时转码起流/EVENT 列表/会话权限/停止、Firefox WebM/VP8 流与鉴权、原画 H.264 复制封装、VOD 480p/720p 生成与清理、缓存 TTL/容量/保护规则、跨站 Origin/WebSocket 校验、API 禁止缓存、初始化/注册并发保护、播放时差与字幕检查间隔、分享码历史自动清理、HLS 路径穿越、WebM 并发门限、访客字幕目录边界、封面发布名清洗、本地 poster/folder 封面优先。共 47 个用例：

- 宿主机（无 libx264）跑：42 通过、5 跳过；
- 容器内（含 ffmpeg/libx264）可跑满全部转码用例。

转码用例在缺少 `libx264` 的环境会自动跳过——在容器里跑完整套：

```bash
podman run --rm -v "$PWD:/app:Z" -w /app node:22-alpine sh -c \
  "apk add --no-cache ffmpeg && npm install --include=dev && npm test"
```

---

## 安全提醒

- 不要在仓库、截图或聊天记录中分享真实账号密码、`.env` 或部署凭据；本项目的 `.gitignore` 已排除 `.env`、`data/`、`media/` 以及本地备份/开发目录。
- `.env` 中的 `USER_ADMIN_PASSWORD` 也是明文凭据，`.env` 已被忽略规则排除；不要截图或提交真实值。忘记密码时可临时设置 `USER_ADMIN_STATUS=0` 通过页面重置，完成后建议改回 `1`。
- 公网部署务必套 HTTPS 反向代理，并设置 `SECURE_COOKIES=1`；否则会话 Cookie 可能被嗅探。
- 账号密码使用 scrypt 加盐哈希存储；登录接口有按 IP 的失败限流；所有 API 与 HLS 片段都需要登录。
- 分享链接是带时效的随机 token（默认 7 天），不是公开目录；房间删除后 token 立即失效。
- 建议把 `data/store.json`、`probe-cache.json` 纳入备份（账号/房间数据；转码缓存可随时重建），`media/` 按你自己的媒体库策略备份。

---

## 已知限制

- 转码是单进程串行队列（保护 NAS CPU），高码率 4K 需要较长等待；不转码的直连不受影响。
- 没有弹幕/聊天、没有 HDR 色调映射；这些不在当前功能范围内。
- 会话存在内存中，重启容器后需要重新登录（账号数据不丢）。
- 浏览器自动播放策略会拦截“对方点了播放”的自动起播：页面会显示「点击继续同步播放」，点一下即可，之后保持同步。

---

## 许可

仅用于个人/家庭自建观影，请确保片源合法。

本项目基于 [MIT License](LICENSE) 开源。

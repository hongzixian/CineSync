# syntax=docker/dockerfile:1

FROM node:22-alpine

# ffmpeg 提供 HLS 转码（含 libx264），tini 负责 PID 1 信号回收
ARG ALPINE_MIRROR=mirrors.aliyun.com
RUN sed -i "s#dl-cdn.alpinelinux.org#${ALPINE_MIRROR}#g" /etc/apk/repositories \
    && apk add --no-cache ffmpeg tini intel-media-driver libva-intel-driver \
    && rm -rf /var/cache/apk/*

WORKDIR /app

ARG NPM_REGISTRY=https://registry.npmmirror.com
COPY package.json package-lock.json ./
RUN npm config set registry "$NPM_REGISTRY" \
    && npm ci --omit=dev --no-audit --no-fund \
    && npm cache clean --force

COPY src ./src
COPY scripts ./scripts
COPY public ./public

# 复制 hls.js 到 public/vendor（离线可用，不依赖 CDN）
RUN node scripts/vendor.mjs \
    && mkdir -p /data /media \
    && chown -R node:node /app /data /media

ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    DATA_DIR=/data \
    MEDIA_DIR=/media \
    TZ=Asia/Shanghai

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/api/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]

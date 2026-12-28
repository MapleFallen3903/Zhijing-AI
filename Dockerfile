# 知径 · 生产环境镜像（多阶段构建，运行时只包含 standalone 产物）
# 构建：docker compose build  或  docker build -t zhijing .
# 运行：docker compose up -d   或  docker run -p 3000:3000 -v ./data:/app/data zhijing
# 详见 DEPLOY.md

# ── 1. 安装依赖 ──
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ── 2. 构建（2G 内存的 ECS 请先按 DEPLOY.md 开启 2G swap） ──
FROM node:24-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=1536
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ── 3. 运行时 ──
FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/app/data
RUN mkdir -p /app/data
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/scripts/backup-db.mjs ./scripts/backup-db.mjs
EXPOSE 3000
VOLUME ["/app/data"]
CMD ["node", "server.js"]

# 知径部署指南（阿里云 99 元 ECS · 校园内测版）

这份指南带你把知径部署到一台公网服务器上，让同学、家长 / 老师可以通过网址访问。全程只需要一台 **2 核 2G 内存** 的入门 ECS，按推荐配置一年约 **99 元**（续费同价活动以阿里云页面为准），加上混元按量付费的 AI 费用（`hy4-flash` 输入 ¥0.5 / 百万 tokens、输出 ¥2 / 百万 tokens，新用户通常还有免费额度）。

部署后的形态：

```
浏览器 ──HTTPS/HTTP──▶ Caddy（自动 HTTPS） ──▶ 知径 app 容器（Next.js） ──▶ SQLite：./data/app.db
                                                                    └──▶ 腾讯混元等 AI 接口（管理后台配置）
```

- **推荐用 Docker Compose 方式**：一条 `docker compose up -d --build` 起「知径 + Caddy」，数据存在宿主机 `./data/`，升级只需重新构建。
- **网页端只做两件事**：官网首页介绍产品并引导下载 Android 客户端；`/login` 仅供平台管理员登录进入 `/admin` 管理后台。学习功能全部在 Android 客户端内完成（App 接口与网页端同源，见 [docs/android-api.md](./docs/android-api.md)）。
- **内测模式**：部署完成后，站长在「管理后台」关闭公开注册，用「内测发号」手动创建学生 / 家长 / 老师账号，再把用户名和密码发给对方，对方在 Android 客户端登录使用。
- 站内已内置《用户协议》《隐私政策》页面（`/terms`、`/privacy`，首页底部有入口）与 AI 生成内容标识。

---

## 1. 购买 ECS 并做基础设置

1. 在阿里云购买 **ECS 经济型 e 实例**：`2 核 2G`、`3M` 带宽、`40G ESSD` 系统盘、**Ubuntu 24.04**，地域选离学校近的（华东 / 华北等），勾选「分配公网 IPv4」。
2. 购买后在 ECS 控制台 → 实例列表：
   - **重置实例密码**（用 root 登录），记下公网 IP；
   - **安全组 → 配置规则 → 入方向**：放行 `22`（SSH，建议只对自己 IP 开放）、`80`（HTTP）、`443`（HTTPS）。**不要**放行 3000 端口（应用只在容器内部网络监听）。
3. （强烈建议）在 ECS 控制台为系统盘开通 **自动快照策略**（例如每周一次），这是最省心的兜底。

> 国内地域的 ECS 用「域名」对外提供网站需要先完成 **ICP 备案**（免费，约 1–3 周，见第 11 节）。
> 内测阶段可以 **直接用 `http://服务器IP` 访问**，不需要域名和备案；想马上用 HTTPS + 域名也可以先买香港 / 新加坡等免备案节点。

## 2. 登录服务器 & 开启 2G 交换分区

用 PowerShell / Windows Terminal / Git Bash 登录（Windows 10+ 自带 `ssh` 命令）：

```bash
ssh root@你的服务器公网IP
```

**2 核 2G 的机器构建 Next.js 时内存吃紧，必须先加 2G swap**（只需执行一次）：

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h        # 看到 Swap: 2.0Gi 即成功

apt update && apt upgrade -y
timedatectl set-timezone Asia/Shanghai     # 日志与备份文件名使用北京时间
```

## 3. 安装 Docker（含 compose 插件）

```bash
curl -fsSL https://get.docker.com | sh -s -- --mirror Aliyun
docker --version && docker compose version
```

如果上面的脚本下载失败，用 Ubuntu 自带软件源安装也可以（版本稍旧但够用）：

```bash
apt install -y docker.io docker-compose-v2
```

**如果拉取镜像很慢或超时**（`node:24-bookworm-slim`、`caddy:2-alpine`），配置阿里云镜像加速器：登录阿里云 → 控制台搜索「容器镜像服务 ACR」→ 左侧「镜像工具 → 镜像加速器」，复制你的专属加速地址，然后：

```bash
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'EOF'
{
  "registry-mirrors": ["https://把这里换成你的专属前缀.mirror.aliyuncs.com"]
}
EOF
systemctl daemon-reload && systemctl restart docker
```

## 4. 上传知径代码

**方式 A：用 Git（推荐，后续升级最方便）**

把项目推送到 Gitee / GitHub 私有仓库（注意 `.gitignore` 已忽略 `.env*` 和 `data/`，不会泄露密钥和数据库），然后：

```bash
apt install -y git
git clone https://你的仓库地址 /opt/zhijing
```

**方式 B：本机打包上传（不想用 Git 时）**

在本机项目根目录（Windows Git Bash）执行，把 `node_modules`、`.next`、`data`、本地 `.env.local` 排除掉：

```bash
tar -czf zhijing.tar.gz --exclude=node_modules --exclude=.next --exclude=data --exclude=artifacts --exclude=.env.local --exclude=zhijing.tar.gz .
scp zhijing.tar.gz root@你的服务器公网IP:/opt/
```

回到服务器：

```bash
mkdir -p /opt/zhijing && tar -xzf /opt/zhijing.tar.gz -C /opt/zhijing && ls /opt/zhijing
```

> 服务器上是一个全新的空数据库：**第一个注册的账号自动成为管理员**（网页端已不提供注册页，建议站长用下面的命令在服务器上创建，或在 App 端注册）。创建好后用该账号在网页端 `/login` 登录进入管理后台。
>
> ```bash
> # 在 /opt/zhijing 目录下执行（Docker 方式把开头的 node 换成 docker compose exec -T app node）
> node -e "fetch('http://127.0.0.1:3000/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'0001',password:'换成你的强密码',displayName:'站长',role:'student',grade:'高三'})}).then(r=>r.text()).then(console.log)"
> ```
>
> 也可以把已有的账号设为管理员（例如从 App 注册了一个账号后再提升）：`node scripts/set-admin.mjs <用户名>`（Docker 方式：`docker compose exec -T app node scripts/set-admin.mjs <用户名>`）。
> 想沿用本机已有的账号和数据：先停掉本机服务，把本机的 `data/app.db*` 三个文件（`app.db`、`app.db-wal`、`app.db-shm`）一起上传到 `/opt/zhijing/data/` 即可（WAL 文件里有最新数据，不要只传 `app.db`）。

## 5. 配置 `.env` 并启动

```bash
cd /opt/zhijing

# 有域名（需已解析到本机公网 IP 且完成 ICP 备案）：
cat > .env <<'EOF'
DOMAIN=zhijing.example.com
EOF

# 没有域名（内测阶段直接用 http://服务器IP 访问）：不创建 .env 即可，或写空文件
# : > .env
```

> `.env` 里也可以写 `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` 三项来强制锁定平台 AI（管理后台变只读）。**一般不需要**，部署后在管理后台里填更省事。`.env` 含密钥时请 `chmod 600 .env`。

启动（首次构建在 2 核 2G 上约 3–8 分钟）：

```bash
docker compose up -d --build
docker compose ps            # app 为 healthy、caddy 为 Up 即正常
docker compose logs -f app   # 看构建 / 启动日志，Ctrl+C 退出查看（不会停服务）
```

浏览器打开 `http://你的服务器IP`（或 `https://你的域名`）即可看到知径首页。

## 6. 首次使用（站长配置）

1. 浏览器打开站点 → 首页右上角「管理员登录」（`/login`），用管理员账号登录（全新数据库的第一个注册账号自动成为管理员；也可用 `node scripts/set-admin.mjs <用户名>` 把已有账号设为管理员）。非管理员账号在网页端登录会被拒绝并提示使用 Android 客户端。
2. 进入「管理后台 → 平台 AI 接口」，以腾讯混元为例填写：
   - 接口地址：`https://api.hunyuan.cloud.tencent.com/v1`
   - API Key：腾讯云 TokenHub 控制台创建的密钥（`sk-` 开头）
   - 模型：`hy4-flash`
   - 先点「测试连接」，成功后再点「保存配置」。
3. 「管理后台 → 注册与额度」：取消勾选「开放新用户注册」→ 点「保存设置」。此后 Android 客户端上的公开注册会被拒绝（返回 403「平台暂未开放注册」），已有账号登录不受影响。
   - 每人每日 Token 额度默认 50,000，可按需调整（填 0 表示不限制）；用户用完只会看到「今日 AI 用量已达上限」，不会看到具体额度。
4. 「管理后台 → 内测发号」：填写用户名、初始密码、身份（学生 / 家长老师）、年级，点「创建账号」。把用户名和密码发给同学 / 家长 / 老师，对方在知径 Android 客户端登录即可使用。
5. 建议在腾讯云 TokenHub 控制台再给 API Key 设置一个「用量上限 / 预算告警」，与站内额度形成双重保护。
6. Android 安装包发布后，把下载地址填进 `src/lib/appDownload.ts` 的 `downloadUrl`（例如 `/downloads/zhijing-android.apk` 或 GitHub Releases 链接）并重新构建，官网首页的下载按钮会自动变为可点击的「立即下载安装包（APK）」；留空时首页显示「安装包即将发布」。

## 7. 自动备份

`scripts/backup-db.mjs` 使用 SQLite `VACUUM INTO` 生成一致性快照到 `data/backups/app-YYYYMMDD-HHmmss.db`，默认只保留最近 14 份（`--keep N` 可调）。它可以在服务运行时安全执行，不需要停服。

```bash
# 先手动跑一次验证
cd /opt/zhijing && docker compose exec -T app node scripts/backup-db.mjs
ls -lh data/backups/

# 加入 crontab：每天凌晨 3:00 自动备份，日志写到 /var/log/zhijing-backup.log
(crontab -l 2>/dev/null; echo "0 3 * * * cd /opt/zhijing && docker compose exec -T app node scripts/backup-db.mjs >> /var/log/zhijing-backup.log 2>&1") | crontab -
crontab -l
```

**恢复备份**（会丢失备份之后的改动）：

```bash
cd /opt/zhijing
docker compose stop app
cp data/app.db data/app.db.before-restore      # 先留一份现场
rm -f data/app.db-wal data/app.db-shm
cp data/backups/app-20261228-030000.db data/app.db   # 换成你要恢复的那份
docker compose start app
```

备份文件在服务器本地，服务器整机故障时拿不到。建议偶尔把 `data/backups/` 里的最新一份下载到自己电脑：`scp root@服务器IP:/opt/zhijing/data/backups/app-*.db ./`（或用上面的 ECS 自动快照）。

## 8. 更新版本

```bash
cd /opt/zhijing
git pull                     # 方式 A；方式 B 则重新打包上传解压覆盖（不要覆盖 data/ 和 .env）
docker compose up -d --build
```

`data/` 与 `.env` 不会被覆盖，账号、计划、错题等数据都保留。

## 9. 常用运维命令

```bash
cd /opt/zhijing
docker compose ps                    # 查看容器状态
docker compose logs -f app           # 应用日志（近实时）
docker compose logs --tail=100 caddy # 反向代理 / HTTPS 证书日志
docker compose restart app           # 重启应用
docker compose up -d --build         # 重新构建并启动（更新代码后）
docker compose down                  # 停止并删除容器（./data 数据不受影响）
df -h && free -h                     # 查看磁盘与内存
```

## 10. 不使用 Docker 的裸机方式（备用）

如果你的服务器无法安装 Docker，可以用「Node 24 + Caddy + systemd」直接跑：

```bash
# Node.js 24
curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && apt install -y nodejs

# Caddy（官方源；也可直接到 caddyserver.com 下载 Linux amd64 二进制放到 /usr/local/bin/caddy）
apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy

# 构建（记得先按第 2 节开好 swap）
cd /opt/zhijing
npm ci
npm run build
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/

# 专用低权限用户 + systemd 服务
useradd --system --home /opt/zhijing --shell /usr/sbin/nologin zhijing
mkdir -p /opt/zhijing/data && chown -R zhijing:zhijing /opt/zhijing
cp deploy/zhijing.service /etc/systemd/system/zhijing.service
systemctl daemon-reload && systemctl enable --now zhijing
systemctl status zhijing --no-pager

# Caddy：没有域名直接用；有域名就把第一行 :80 改成你的域名
cp deploy/Caddyfile.host /etc/caddy/Caddyfile
nano /etc/caddy/Caddyfile          # 可选：把 :80 改成 zhijing.example.com
systemctl reload caddy
```

裸机方式下：

- 备份：`cd /opt/zhijing && sudo -u zhijing DATA_DIR=/opt/zhijing/data node scripts/backup-db.mjs`，同样可写进 crontab；
- 更新：`git pull && npm ci && npm run build && cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/ && chown -R zhijing:zhijing /opt/zhijing && systemctl restart zhijing`；
- 应用只监听 `127.0.0.1:3000`，不会直接暴露到公网。

## 11. 内测与合规提醒

- **ICP 备案**：大陆节点的 ECS 用域名提供网站服务需先备案（阿里云「备案」控制台提交，免费；需域名实名、服务器包年包月 3 个月以上，审核约 1–3 周，各省不同）。用 `http://服务器IP` 内测可以不等备案。
- **保持内测形态**：公开注册关闭、由站长手动发号，控制用户范围；把《用户协议》《隐私政策》链接发给受邀用户，提醒未成年人先征得监护人同意（站内页面已内置这些说明）。
- **AI 生成内容**：平台已在学习计划、AI 老师回复、错因分析、变式题、测评解析、学情周报、辅导建议等处标注「AI 生成 / 内容由 AI 生成，仅供参考」；请勿删除这些标识。
- **未来若对部分内容收费**：属于经营性互联网信息服务，需要先注册公司并办理 ICP 许可证（增值电信业务经营许可证）等资质，建议先咨询学校创业学院 / 法律顾问，或先用「校园内测 + 赞助」的方式过渡，不要直接向个人收费。
- 内测阶段面向未成年人提供服务，建议邀请时把《用户协议》《隐私政策》一并告知家长；如后续面向不满 14 周岁的学生，需要取得监护人明确同意。

## 12. 常见问题

| 现象 | 处理办法 |
| --- | --- |
| 构建到一半进程被杀 / `JavaScript heap out of memory` | 没开 swap 或 swap 太小：按第 2 节执行 `free -h` 确认 `Swap: 2.0Gi`；仍失败可在低峰重试 `docker compose build --no-cache app`，或临时升配到 2 核 4G 构建完再降配 |
| `docker compose up` 拉取镜像超时 | 按第 3 节配置 `/etc/docker/daemon.json` 镜像加速后 `systemctl restart docker` 重试 |
| 浏览器打不开网站 | 检查安全组是否放行 80 / 443；服务器上 `docker compose ps` 看 app 是否 healthy、`docker compose logs caddy` 看证书申请情况；域名要解析到本机公网 IP |
| 绑定域名后 HTTPS 证书申请失败 | 确认域名 A 记录已指向公网 IP、安全组放行 80 和 443、备案已完成（大陆节点）；`docker compose logs caddy` 里有具体原因 |
| 页面显示「平台 AI 服务暂未就绪」 | 管理员进入「管理后台 → 平台 AI 接口」配置并保存（或检查 `.env` 里的环境变量是否填错） |
| 忘记管理员密码 | 目前没有自助找回。先停服并备份 `data/app.db*`，然后二选一：① 在数据库 `users` 表里把另一个已知密码的账号设为 `is_admin = 1`（或运行 `node scripts/set-admin.mjs <用户名>`）后重启；② 确认无需保留旧数据时，删除 `data/app.db*` 重新初始化（首个注册账号自动成为管理员） |
| 想去掉 `.env` 里的强制锁定 | 删除 `AI_BASE_URL / AI_API_KEY / AI_MODEL` 三行后 `docker compose up -d` 重建容器，管理后台即恢复可编辑 |

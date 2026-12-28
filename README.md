# 知径 · 高中 AI 学习规划与辅导平台

知径是一个面向高中学生的 AI 学习平台：根据学生的年级、学习目标、薄弱科目和可用时间，用 AI 生成**全程学习计划**（阶段规划 → 每周节奏 → 每日任务），并在每一天提供**AI 辅导答疑、错题本与变式训练、AI 出题测验与自动批改、学情统计与 AI 周报**。同时提供**家长 / 老师端**，通过邀请码绑定学生后只读查看学情，并获得 AI 生成的辅导建议。

考虑到高中生没有太多时间专门打开网页，**学习功能已全面迁移到 Android 客户端**（后端 `/api/*` 接口不变，Android 通过 Bearer Token 认证，见 [docs/android-api.md](./docs/android-api.md)）。本仓库的**网页端只保留两部分**：

- **官网首页 `/`**：介绍产品、展示核心功能与使用流程，并引导下载 Android 客户端；
- **管理后台 `/admin`**（仅平台管理员）：站长统一配置平台 AI、控制注册开关、手动发号（内测模式）、设置每人每日 Token 额度并查看全站用量。

平台按商业化方式运营：AI 能力由站长在站内「管理后台」统一接入（如腾讯混元），学生 / 家长 / 老师**在 App 登录即用，完全不需要配置任何 API Key 或接口地址，也看不到任何 AI 配置或额度数值**；普通用户访问 `/admin` 会被重定向回首页，在网页端 `/login` 登录会被拒绝并提示使用 Android 客户端。站内已内置《用户协议》《隐私政策》页面，并在所有 AI 生成内容处做了显式标识。部署到 99 元 ECS 的完整步骤见 [DEPLOY.md](./DEPLOY.md)。

## 网页端（当前形态）

网页端仅保留以下路由，其余页面（原学生端 / 家长老师端 / 注册 / 设置页）均已移除并返回 404：

| 路由 | 说明 |
| --- | --- |
| `/` | 官网首页：产品介绍、核心功能、使用流程、双端协同、Android 下载引导与安装步骤、《用户协议》《隐私政策》入口；管理员登录后右上角变为「进入管理后台」 |
| `/login` | **管理员登录**页；非管理员账号登录会被拒绝（自动退出登录并提示学生 / 家长 / 老师使用知径 Android 客户端）；已登录管理员访问会自动跳转到 `/admin` |
| `/admin` | 管理后台（仅 `is_admin = 1` 的账号可访问，未登录跳转 `/login`，普通用户跳转 `/`） |
| `/terms` `/privacy` | 《用户协议》《隐私政策》公开页面 |

### Android 客户端下载引导配置

`src/lib/appDownload.ts` 控制官网首页「下载知径 Android 客户端」区域的下载按钮：

```ts
export const ANDROID_APP = {
  version: "v1.0.0 内测版",
  downloadUrl: "",   // 安装包发布后填入下载地址，例如 /downloads/zhijing-android.apk 或 GitHub Releases 链接
  size: "",
  updatedAt: "",
};
```

- `downloadUrl` 留空时（当前默认），首页显示「安装包即将发布」的内测提示，并引导内测同学联系平台管理员获取安装包；
- 填入 `downloadUrl` 并重新构建后，按钮自动变为可点击的「立即下载安装包（APK）」（新窗口打开）。

### 管理后台（仅平台管理员）

- **管理员名单**：全新数据库的**首位注册账号自动成为管理员**；此后注册的账号均为普通用户。已有账号可通过脚本提升为管理员：`node scripts/set-admin.mjs <用户名>`（例如 `node scripts/set-admin.mjs 0001`，使用 `DATA_DIR` 环境变量或默认 `./data`，可重复执行）。本机 `data/app.db` 中账号 `0001`（Andy_Ma）已设为管理员。
- **平台 AI 接口**：保存一份全局 AI 配置（接口地址 / API Key / 模型），先「测试连接」再「保存配置」；密钥只保存在服务端 SQLite，页面只显示掩码（如 `sk-****abcd`），不随任何接口下发给普通用户。未配置时普通用户调用 AI 接口会收到「平台 AI 服务暂未就绪」提示。
- **注册开关**：可随时关闭 / 重新开放新用户注册（仅影响 Android 客户端的注册接口 `POST /api/auth/register`）；关闭后注册接口返回 403「平台暂未开放注册」，已有账号登录不受影响。
- **内测发号**：公开注册关闭后，管理员在「管理后台 → 内测发号」填写用户名、初始密码、昵称（选填）、身份（学生 / 家长老师）与年级，一键创建普通用户账号，再把用户名和初始密码发给对方，对方在知径 Android 客户端登录即可使用。发号创建的账号均为普通用户（不会成为管理员），不受注册开关影响；接口同样做了权限隔离（未登录 401、普通用户 403）与用户名 / 密码 / 昵称校验。
- **每人每日 Token 额度**：默认每人每天 50,000 tokens（可调整，填 0 表示不限制）。具体额度只对管理员可见；用户用完后当天所有 AI 功能返回 429「今日 AI 用量已达上限，明天 0 点后自动恢复」（不显示具体数值），次日自动清零。
- **用户与 AI 用量统计**：展示全站今日活跃用户、今日调用次数 / 消耗 tokens、近 30 天调用次数 / 消耗 tokens，以及每个用户今日与近 30 天的调用次数和 tokens。

### 协议、隐私与 AI 内容标识

- **《用户协议》**（`/terms`）与**《隐私政策》**（`/privacy`）为公开页面：官网首页底部、管理员登录表单下方（「登录即表示你已阅读并同意」）均有入口；Android 端登录 / 注册界面也需展示并同意。
- **AI 生成内容显式标识**：学习计划概览、AI 辅导（页面副标题、每条 AI 回复的作者标签、输入框下方免责提示）、错题 AI 错因分析与变式题、测验总评与逐题解析、学情周报、家长 / 老师端学生周报与 AI 辅导建议，均标注「AI 生成」或「内容由 AI 生成，仅供参考」；《用户协议》同时约定不得删除、篡改、伪造或隐匿上述标识。
- 协议中已说明服务内容、账号规则、AI 生成内容免责声明、内测与免费阶段（未来如收费将提前公示）、未成年人保护（未满 18 周岁需监护人陪同阅读并同意；未满 14 周岁个人信息需监护人明确同意）等条款。

## 技术栈

- [Next.js 16](https://nextjs.org)（App Router、Turbopack）+ React 19 + TypeScript
- Tailwind CSS v4 + `@tailwindcss/typography`
- `node:sqlite`（Node.js 内置 SQLite，无需安装任何原生依赖），数据文件位于 `data/app.db`
- lucide-react（图标）
- 认证：用户名 + 密码（scrypt 哈希），Android App 使用 Bearer Token（登录 / 注册返回 64 位十六进制 `token`，30 天有效；同一账号多端会话互不影响），网页端管理后台使用同一登录接口 + HttpOnly Cookie 会话（`zj_session`）

## 快速开始

环境要求：**Node.js 22.5 及以上**（使用了内置的 `node:sqlite`；开发环境验证版本为 Node 24）。

```bash
npm install
npm run dev
```

打开 <http://localhost:3000> 即可看到官网首页。然后准备管理员账号：

1. **全新数据库**：第一个注册的账号自动成为管理员。网页端已不提供注册页，可在 App 端注册，或用接口创建：
   ```bash
   curl -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" \
     -d '{"username":"0001","password":"你的强密码","displayName":"站长","role":"student","grade":"高三"}'
   ```
2. **已有数据库**：用 `node scripts/set-admin.mjs <用户名>` 把已有账号设为管理员（脚本只读写 `data/app.db` 的 `is_admin` 字段，可重复执行）。
3. 打开 <http://localhost:3000/login> 用管理员账号登录，自动进入「管理后台」，先把平台 AI 接口配置好（见下一节），所有普通用户即可在 App 内直接使用 AI 功能。

### 站长配置平台 AI（管理后台，推荐）

1. 浏览器打开 `/login`，用管理员账号登录进入「管理后台」→「平台 AI 接口」。
2. 以腾讯混元（腾讯云 TokenHub）为例，填写：
   - 接口地址：`https://api.hunyuan.cloud.tencent.com/v1`（系统会自动拼接 `/chat/completions`）
   - API Key：腾讯云 TokenHub 控制台开通服务后创建的密钥（形如 `sk-` 开头）
   - 模型名称：`hy4-flash`
3. 点「测试连接」，提示成功后点「保存配置」。之后所有用户直接使用，无需任何配置。

> 密钥在腾讯云 TokenHub 控制台开通服务后创建（形如 `sk-` 开头），**不是**腾讯云 CAM 的 SecretId / SecretKey。模型可选 `hy4-flash`（轻量快速、性价比高，推荐）、`hy4`（旗舰）、`hy3`。也可以换成任意其他 OpenAI 兼容接口。

内置的常用服务商预设（仅管理员在管理后台填写时可见）：

| 服务商 | Base URL | 示例模型 |
| --- | --- | --- |
| 腾讯混元 | `https://api.hunyuan.cloud.tencent.com/v1` | `hy4-flash`（也可用 `hy4` / `hy3`） |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` |
| Kimi | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |

任何兼容 OpenAI `/chat/completions`（支持 `stream: true`）的接口都可以接入。

### 可选：用服务器环境变量强制锁定（运维级）

一般不需要。只有希望在服务器层面强制指定、连管理后台也不可修改时（例如多实例部署），才在 `.env.local` 中同时填写以下三项并重启服务：

```bash
AI_BASE_URL=https://api.hunyuan.cloud.tencent.com/v1
AI_API_KEY=sk-你的腾讯云TokenHub密钥
AI_MODEL=hy4-flash
```

生效后管理后台的「平台 AI 接口」变为只读展示「已由平台统一配置」，保存与测试其他接口都会被拒绝（400）。三项同时填写才会生效；移除后重启即恢复为后台管理配置。`.env.local` 已预置注释模板，且已被 `.gitignore` 忽略，不会提交。

### 本地 Mock 联调（无需真实 API Key）

仓库自带一个模拟 OpenAI 接口的本地服务，用于体验流程或开发调试：

```bash
node scripts/mock-ai.mjs
```

然后用管理员账号在 `/login` 登录「管理后台」→「平台 AI 接口」，把接口地址填为 `http://127.0.0.1:8787/v1`，API Key 任意填写（例如 `test-key`），模型名填 `mock`，测试连接并保存即可。Mock 服务会根据提示词类型返回相应结构的学习计划、错题分析、测验题目、批改结果、周报与辅导建议。

## 使用流程

### 内测模式（推荐，当前默认配置）
1. 站长部署服务并准备管理员账号（全新数据库用接口或 App 注册第一个账号；已有账号用 `node scripts/set-admin.mjs <用户名>`），在 `/login` 登录进入「管理后台 → 平台 AI 接口」配置平台 AI（如腾讯混元 `hy4-flash`）。
2. 在「管理后台 → 注册与额度」取消勾选「开放新用户注册」并保存 —— Android 客户端随即无法自助注册，站点进入**校园内测模式**。
3. 在「管理后台 → 内测发号」逐个创建学生 / 家长 / 老师账号，把用户名、初始密码和 Android 安装包私下发给对方；对方在知径 Android 客户端登录即可使用。
4. 建议同时在腾讯云 TokenHub 控制台给 API Key 设置用量上限 / 预算告警，与站内每日额度形成双重保护。

### 常规流程（学生 / 家长 / 老师，全部在 Android 客户端）
1. 学生在 App 登录 → 填写学情档案 → 点击「生成学习计划」。
2. 在「学习概览」完成每日任务与打卡；有疑问去「AI 辅导」提问；做错的题收进「错题本」并按提醒复习；在「测验测评」里做小测检验成果；在「学情报告」查看统计并生成 AI 周报。
3. 学生可在设置中看到自己的 6 位邀请码；家长 / 老师登录后在「学生学情」输入邀请码绑定，即可只读查看学情并生成 AI 辅导建议。
4. 站长在网页端「管理后台」随时查看全站与各用户的 AI 调用次数和 tokens 消耗、调整每日额度、开关注册与手动发号；官网首页展示产品介绍与 Android 下载引导。

## Android 客户端接口（后端已就绪）

后端 `/api/*` 接口同时服务网页端管理后台与 Android App：登录 / 注册接口除原有字段外会返回 `token`（64 位十六进制，30 天有效）与 `user`，App 之后每个请求带上 `Authorization: Bearer <token>` 即可（`POST /api/auth/logout` 会注销当前 token；同一账号多端会话互不影响；网页端 Cookie 流程保持兼容）。面向 Android 开发同学的完整接口文档（认证、全部学生端接口、流式 AI 辅导、错误码、常量、数据模型、Kotlin/OkHttp 示例与合规要求）见 **[docs/android-api.md](./docs/android-api.md)**。

## 项目结构

```
src/
  app/
    page.tsx                官网首页（产品介绍、核心功能、使用流程、Android 下载引导、安装步骤）
    login/page.tsx          管理员登录页（非管理员会被拒绝并提示使用 Android 客户端）
    terms/ privacy/         《用户协议》《隐私政策》公开页面
    (admin)/admin/page.tsx  管理后台（平台 AI 接口、注册与额度、内测发号、用户与 AI 用量）
    api/                    后端接口（auth、ai/status、profile、plans、tasks、checkins、chats、mistakes、quizzes、stats、reports、mentor、settings/ai、admin/overview、admin/settings、admin/users）
  components/               UI 组件（AppShell 管理后台外壳、AuthForm 管理员登录表单、Brand、LegalLayout、ui）
  lib/                      数据库、认证（Cookie + Bearer Token）、AI 客户端与额度统计、平台设置、提示词、计划生成与排程、统计、错题与测验逻辑、appDownload（Android 下载引导配置）
docs/
  android-api.md            Android 客户端接口文档（Bearer Token、全部接口、流式聊天、错误码、常量、Kotlin 示例）
scripts/
  mock-ai.mjs               本地 Mock OpenAI 兼容服务（仅用于联调）
  set-admin.mjs             把指定用户名设为平台管理员（node scripts/set-admin.mjs <用户名>）
  backup-db.mjs             数据库在线备份（SQLite VACUUM INTO，自动清理旧备份）
  e2e.mjs                   接口级端到端测试（Node 原生 fetch，无第三方依赖）
  ui-test.mjs               真实浏览器 UI 端到端测试（无头 Edge/Chrome + CDP，无第三方依赖）
  platform-check.mjs        环境变量锁定 + 管理后台只读 + 普通用户无配置入口校验
deploy/
  Caddyfile                 Docker Compose 用 Caddy 反向代理配置（自动 HTTPS / 纯 IP HTTP）
  Caddyfile.host            裸机部署用 Caddy 配置（反代 127.0.0.1:3000）
  zhijing.service           裸机部署用 systemd 服务
Dockerfile / docker-compose.yml   知径 + Caddy 一键部署（Next.js standalone 输出）
DEPLOY.md                   阿里云 99 元 ECS 部署指南（购买、swap、Docker、备份、更新、合规提醒、FAQ）
artifacts/ui/               UI 测试自动保存的各页面截图
data/                       SQLite 数据文件（自动创建，已在 .gitignore 中忽略）
```

## 生产构建与部署

```bash
npm run build      # 生成 .next/standalone（output: "standalone"）
npm run start      # 本地启动生产服务
npm run backup     # 在线备份 data/app.db 到 data/backups/（默认保留 14 份，可用 --keep N 调整）
```

部署到公网服务器（阿里云 99 元 ECS、Docker Compose + Caddy 自动 HTTPS 或纯 IP 访问、2G swap、镜像加速、定时备份与恢复、裸机 systemd 方式、内测与合规提醒、常见问题）请直接看 **[DEPLOY.md](./DEPLOY.md)**。

## 自动化测试

测试脚本均不需要安装额外依赖，运行前先启动 Mock AI 与待测服务（每个测试脚本都需要一份**全新的空 `DATA_DIR`**，避免互相污染正式数据）：

```bash
# 终端 1：Mock AI（端口 8787）
node scripts/mock-ai.mjs
# 终端 2：构建后的服务（端口 3100，独立数据目录）
npm run build
DATA_DIR=data/test-run-e2e PORT=3100 npm run start
# 终端 3：运行测试
node scripts/e2e.mjs        # 接口级：252 项检查（App Bearer Token 登录/鉴权/退出与网页端会话互不影响、官网首页下载引导与管理员登录入口、已移除的网页路由返回 404、计划/任务/打卡、聊天、错题、测验、周报、家长端绑定与只读校验、管理后台权限隔离（普通用户访问 /admin 重定向回首页）、每日 Token 额度、注册开关、协议/隐私页、内测发号等）
```

浏览器 UI 测试（换一份全新的 `DATA_DIR` 重启服务后运行，截图输出到 `artifacts/ui/`）：

```bash
DATA_DIR=data/test-run-ui PORT=3100 npm run start
node scripts/ui-test.mjs    # 浏览器 UI：57 项检查
```

`ui-test.mjs` 会依次走完「官网首页渲染（含下载引导 / 安装步骤 / 协议入口，无任何 AI 配置或管理后台入口）→ 《用户协议》《隐私政策》页 → 管理员登录页 → 普通学生账号登录被拒绝并提示使用 Android 客户端 → 管理员登录进入后台（侧边栏只有管理后台与返回官网首页）→ 在管理后台配置 Mock AI、测试连接、保存配置与设置 → 内测发号创建账号 → 用 App Bearer Token 走「填档案 → 生成学习计划」→ 管理后台用量统计（管理员本人 0 次、学生有消耗）→ 退出登录 → 移动端 390px 下官网首页 / 管理员登录 / 管理后台（抽屉菜单）/ 协议页响应式」，并断言全程无 console 报错与 4xx/5xx 请求。可通过环境变量 `E2E_BASE`（默认 `http://127.0.0.1:3100`）、`EDGE_PATH` 覆盖默认值。

环境变量强制锁定模式需单独验证（用环境变量指定 Mock 作为平台 AI，并换一份空数据目录启动服务）：

```bash
DATA_DIR=data/platform-run PORT=3100 AI_BASE_URL=http://127.0.0.1:8787/v1 AI_API_KEY=test-key AI_MODEL=mock npm run start
node scripts/platform-check.mjs    # 55 项检查：密钥仅掩码返回、管理后台只读且保存/测试被拒绝、普通用户 403 无任何 AI 配置入口、注册即用直接生成计划、普通用户访问 /admin 被重定向回首页且首页无任何 AI 配置信息、关闭注册后管理员可在后台 / 接口发号等
```

## 说明与注意事项

- 所有数据（账号、计划、对话、错题、测验、AI 配置、用量统计）都保存在本机 `data/app.db`。面向公网部署时请使用 [DEPLOY.md](./DEPLOY.md)（HTTPS 反向代理、定时备份、内测发号、合规提醒均已覆盖）。
- 平台 AI 密钥只保存在服务器端（SQLite 或环境变量），不会下发给浏览器或 App，普通用户也无法查看或修改。建议同时在腾讯云 TokenHub 控制台为 API Key 设置用量上限 / 预算告警，与站内「每人每日 Token 额度」形成双重保护，防止额度被恶意刷取。
- 网页端仅保留官网首页、管理员登录、管理后台与协议页；原网页端学习页面（`/dashboard`、`/plan`、`/tutor`、`/mistakes`、`/quizzes`、`/reports`、`/settings`、`/onboarding`、`/mentor`、`/register`）已全部移除并返回 404，后端 API 完整保留供 Android 客户端使用。
- AI 用量统计中，流式对话（AI 辅导）的 token 数为估算值，其余 AI 功能按接口返回的实际用量统计；调用次数均按实际发起的 AI 请求计数。
- 会话有效期 30 天；密码使用 scrypt 加盐哈希存储。
- AI 生成的内容（计划、AI 老师回复、错因分析、变式题、测验解析、周报、辅导建议等）均带有显式标识，可能存在误差，仅供参考，请以教材和老师讲解为准；请勿删除或篡改这些标识。
- Android 安装包发布前，官网首页显示「安装包即将发布」；发布后填写 `src/lib/appDownload.ts` 中的 `downloadUrl` 即可开放下载。

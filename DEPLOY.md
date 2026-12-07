# GitHub + Cloudflare Pages 部署说明

本项目采用 **React + Vite 前端** 与 **Cloudflare Pages Functions + Workers AI + KV + Telegram Bot** 无服务器架构。将仓库推送至 GitHub 后，通过 Cloudflare Pages 拉取即可直接部署上线。默认优先使用 Cloudflare Workers AI，当 Workers AI 免费额度不足或异常时，会自动无缝切换为存储在 Cloudflare KV 中的备用 **Gemini API**。

---

## 1. 仓库核心目录说明

| 路径 | 作用 |
| --- | --- |
| `src/` | 前端总览（安全警告与各品牌关闭广告指南）、Root / 免 Root 冻结教程、AI 在线客服、设备诊断台与预约弹窗 |
| `functions/_lib/kv.ts` | Cloudflare KV 读取与加密掩码辅助工具 |
| `functions/_lib/ai-router.ts` | Workers AI 优先、自动容灾切换 Gemini 的 AI 路由引擎 |
| `functions/api/diagnose.ts` | `/api/diagnose` 机型与系统版本兼容性诊断接口 |
| `functions/api/commands.ts` | `/api/commands` ADB / Fastboot 命令行生成接口 |
| `functions/api/ai-chat.ts` | `/api/ai-chat` AI 在线刷机客服对话接口（Workers AI + Gemini 容灾） |
| `functions/api/book.ts` | `/api/book` 提交预约单、生成 AI 建议并推送 Telegram 管理员 |
| `functions/api/telegram-webhook.ts` | `/api/telegram-webhook` Telegram 管理员接单回调与 Gemini Key 管理指令接口 |
| `public/_routes.json` | 路由规则：仅 `/api/*` 触发 Functions，静态页面不消耗请求额度 |
| `public/_headers` | HTTP 安全响应头与静态资源缓存规则 |
| `wrangler.toml` | Cloudflare Pages 构建输出、`AI` 绑定及 KV 配置说明 |
| `server.ts` | 本地开发预览服务（仅本地开发使用，Cloudflare 部署时无需运行） |

---

## 2. 上传代码到 GitHub 仓库

在项目根目录初始化 Git 并推送到你的 GitHub 仓库（`.gitignore` 已忽略 `.env*`、`.kv-local.json` 与 `node_modules/`）：

```bash
git init
git add .
git commit -m "init: android root & freeze guide with workers ai, kv, gemini fallback & telegram bot"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<你的仓库名>.git
git push -u origin main
```

---

## 3. 在 Cloudflare Pages 拉取 GitHub 并部署

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**。
2. 授权并选择你刚才推送的 GitHub 仓库。
3. 填写构建配置（Build settings）：
   - **Production branch**：`main`
   - **Framework preset**：`Vite`
   - **Build command**：`npm run build`
   - **Build output directory**：`dist`
4. 在 **Environment variables** 添加构建变量：
   - `NODE_VERSION` = `20`
5. 点击 **Save and Deploy** 完成首次构建。

---

## 4. 绑定 Workers AI、KV Namespace 与 Telegram 环境变量

首次部署完成后，进入 Pages 项目的 **Settings**：

### 4.1 绑定 Workers AI（Settings -> Bindings）

- 点击 **Add** -> **Workers AI**
- **Variable name**：填写 `AI`

### 4.2 绑定 KV Namespace（Settings -> Bindings）

用于保存 Telegram 管理员动态录入的备用 **Gemini API Key** 与 AI 调度模式：

1. 先在 Cloudflare Dashboard 左侧菜单 **Storage & Databases -> KV** 点击 **Create a namespace**，名称例如 `android-guide-kv`。
2. 回到 Pages 项目的 **Settings -> Bindings**，点击 **Add** -> **KV namespace**：
   - **Variable name**：填写 `SETTINGS_KV`
   - **KV namespace**：选择刚才创建的 `android-guide-kv`

> 建议同时为 Production 与 Preview 环境绑定 `AI` 与 `SETTINGS_KV`。

### 4.3 配置 Telegram 管理员环境变量（Settings -> Environment variables）

在 **Production**（及 **Preview**）环境下添加以下加密变量（Type 选择 **Encrypt**）：

| 变量名 | 说明 | 获取方式 |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Telegram 机器人 Token | 在 Telegram 搜索 `@BotFather` 发送 `/newbot` 获取 |
| `TELEGRAM_ADMIN_CHAT_ID` | 接收预约通知与执行管理指令的管理员数字 Chat ID | 搜索 `@userinfobot` 获取你的数字 ID，并先给你的 Bot 发送一次 `/start` |
| `TELEGRAM_WEBHOOK_SECRET` | Webhook 回调校验密钥（建议 32 位随机字符） | 本地运行 `openssl rand -hex 24` 生成 |

> 可选：也可在环境变量直接添加 `GEMINI_API_KEY` 作为兜底；不过通过 Bot 指令随时动态录入并存储在 KV 中更为灵活。

保存后，前往 **Deployments** 页面点击最新部署右侧菜单的 **Retry deployment** 使绑定与环境变量生效。

---

## 5. 配置 Telegram 管理员 Webhook 与 Bot 指令

部署生效后，执行以下命令将 Telegram Bot 回调指向你的 Cloudflare 域名：

```bash
curl -X POST "https://api.telegram.org/bot<你的TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<你的Cloudflare域名>/api/telegram-webhook",
    "secret_token": "<你的TELEGRAM_WEBHOOK_SECRET>"
  }'
```

### 管理员 Bot 常用指令（仅限 `TELEGRAM_ADMIN_CHAT_ID` 本人发送有效）

- `/setgemini <API_KEY>`：将备用 Gemini API Key 存入 Cloudflare KV（Bot 会自动尝试撤回包含明文 Key 的原消息，并即时测试连通性）。也可仅发送 `/setgemini` 后按提示回复 Key。
- `/testgemini`：实时检测当前存储的 Gemini API Key 是否可用。
- `/delgemini`：删除 KV 中存储的 Gemini API Key。
- `/aimode auto` 或 `/aimode gemini`：切换 AI 调度策略（默认 `auto` 优先调用 Workers AI，免费额度不足或异常时自动切换 Gemini；`gemini` 为优先使用 Gemini）。
- `/status`：查看 Workers AI 绑定、KV 绑定、备用 Key 掩码状态与最近一次容灾切换记录。

---

## 6. 本地开发运行

```bash
cp .env.example .env
# 在 .env 中填入本地测试所需的 GEMINI_API_KEY / TELEGRAM_* 变量
npm install
npm run dev
```

启动后访问 `http://localhost:3000`。本地预览会将 KV 数据持久化在 `.kv-local.json`（已被 `.gitignore` 忽略）。

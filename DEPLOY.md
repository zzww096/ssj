# GitHub + Cloudflare Workers (原 Pages 已合并) 部署说明

本项目已适配 Cloudflare 最新合并后的 **Workers & Pages (Workers Builds + Static Assets)** 统一架构：静态网页通过 `[assets]` 直接由边缘节点托管，`/api/*` 接口由 `worker.ts` 调度 Workers AI、KV 与 Telegram Bot。

---

## 1. 仓库核心目录说明

| 路径 | 作用 |
| --- | --- |
| `src/` | 前端总览（安全警告与各品牌关闭广告指南）、Root / 免 Root 冻结教程、AI 在线客服、工具下载列表与预约弹窗 |
| `worker.ts` | Cloudflare Worker 统一入口，路由 `/api/*` 与静态前端资源 |
| `functions/_lib/kv.ts` | Cloudflare KV 读取、工具列表与加密掩码辅助工具 |
| `functions/_lib/ai-router.ts` | Workers AI 优先、自动容灾切换 Gemini 的 AI 路由引擎 |
| `functions/api/*` | `/api/tools`、`/api/ai-chat`、`/api/book`、`/api/booking-status`、`/api/telegram-webhook` 接口实现 |
| `wrangler.toml` | Cloudflare Worker 入口、静态资产目录 (`dist`) 与 `AI` 绑定配置（`name` 默认设为 `ssj`） |
| `server.ts` | 本地开发预览服务（仅本地开发使用，Cloudflare 部署时无需运行） |

---

## 2. 上传代码到 GitHub 仓库

将最新代码推送到你的 GitHub 仓库（`.gitignore` 已忽略 `.env*`、`.kv-local.json` 与 `node_modules/`）：

```bash
git add .
git commit -m "feat: support cloudflare unified workers builds with assets, kv and gemini fallback"
git push -u origin main
```

> 若你在 Cloudflare 新建的「项目名称」不是 `ssj`，请记得把 `wrangler.toml` 第一行的 `name = "ssj"` 改成和面板完全一致的项目名称。

---

## 3. 在 Cloudflare 「设置您的应用程序」页面怎么填

在 Cloudflare Dashboard 连接 GitHub 仓库后，按以下参数填写即可：

- **项目名称**：`ssj`（需与 `wrangler.toml` 中的 `name` 一致）
- **构建命令**：`npm run build`
- **部署命令**：`npx wrangler deploy`
- **预览命令**：`npx wrangler versions upload`
- **启用预览构建**：开启（可选）
- **使用 Cloudflare Access 保护**：保持关闭（公开访问）

填写完成后点击右下角 **部署**。

---

## 4. 绑定 Workers AI、KV Namespace 与 Telegram 环境变量

首次部署完成后，进入该 Worker 项目的 **Settings（设置）**：

### 4.1 绑定 Workers AI（Settings -> Bindings）

- 点击 **Add（添加）** -> **Workers AI**
- **Variable name（变量名称）**：填写 `AI`

### 4.2 绑定 KV Namespace（持久化防丢失配置）

用于保存 Telegram 管理员动态录入的备用 **Gemini API Key**、AI 调度模式及预约单进度数据：

1. 在 Cloudflare Dashboard 左侧菜单 **Storage & Databases -> KV** 找到（或新建）你的 KV 命名空间，复制它的 **Namespace ID**（32 位字符串）。
2. 本仓库的 `wrangler.toml` 底部 `[[kv_namespaces]]` 绑定**已经启用**，并已填入当前命名空间的真实 ID：
   ```toml
   [[kv_namespaces]]
   binding = "SETTINGS_KV"
   id = "d1f2023c0f1343b7bf511f6e309f5b8d"
   ```
   只有在你更换 KV 命名空间时，才需要把这里的 `id` 换成新命名空间的 ID；日常部署无需改动。
3. 提交推送后，以后每次更新部署都会自动保持 `SETTINGS_KV` 绑定，**不会再被清空**。（`id` 只是命名空间资源编号，不是密钥，可安全写入 `wrangler.toml`；数据本身只有你账号下的 Worker 才能读写。）

### 4.3 配置 Telegram 管理员密钥（Settings -> Variables and Secrets）

点击 **Add**，Type 选择 **Secret（密钥）**，添加以下变量：

| 变量名 | 说明 | 获取方式 |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Telegram 机器人 Token | 在 Telegram 搜索 `@BotFather` 发送 `/newbot` 获取 |
| `TELEGRAM_ADMIN_CHAT_ID` | 接收预约通知与执行管理指令的管理员数字 Chat ID | 搜索 `@userinfobot` 获取你的数字 ID，并先给你的 Bot 发送一次 `/start` |
| `TELEGRAM_WEBHOOK_SECRET` | Webhook 回调校验密钥（建议 32 位随机字符） | 本地运行 `openssl rand -hex 24` 生成 |

> 修改 Bindings 或 Secrets 后，如未自动触发重新部署，可在 **Deployments** 中重试一次最新部署或推送空提交生效。

---

## 5. 配置 Telegram 管理员 Webhook 与 Bot 指令

部署生效后，执行以下命令将 Telegram Bot 回调指向你的 Worker 域名（通常为 `https://ssj.<你的子域>.workers.dev`）：

```bash
curl -X POST "https://api.telegram.org/bot<你的TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<你的Cloudflare域名>/api/telegram-webhook",
    "secret_token": "<你的TELEGRAM_WEBHOOK_SECRET>"
  }'
```

### 管理员 Bot 可视化按钮与快捷指令（仅限 `TELEGRAM_ADMIN_CHAT_ID` 本人有效）

给 Bot 发送 `/start`（或 `/menu`）即可弹出**内联帖子按钮主面板**，所有日常管理均可直接点按完成，**无需手打指令前缀**：

- **📦 工具下载管理**：点击进入工具列表后，直接点击任意工具序号按钮即可单独修改名称、修改链接、修改/清空备注或删除；点击「➕ 添加新工具包」按 3 步提示直接发送名称、链接、备注即可实时同步至网站「工具下载」板块。
- **🤖 AI 面板与状态**：一键查看 Workers AI / KV / Gemini Key 状态、切换「自动容灾 / Gemini 优先」路由模式、测试连通性，或点击「🔑 设置 Gemini Key」后直接粘贴 Key 即可自动保存并撤回明文消息。
- **💬 接单与回复客户**：点击预约卡片或客户补充留言下方的「确认接单 / 需补充信息 / 暂不受理」或「💬 回复此客户」按钮（也可直接引用回复消息），直接发送文字即可同步到客户网页端「进度与回复」面板。
- **快捷指令（可选）**：仍保留 `/tools`、`/addtool`、`/edittool`、`/deltool`、`/cleartools`、`/resettools`、`/setgemini`、`/testgemini`、`/delgemini`、`/aimode`、`/status`、`/reply`、`/cancel` 供进阶用户使用。

---

## 6. 本地开发运行

```bash
cp .env.example .env
npm install
npm run dev
```

启动后访问 `http://localhost:3000`。

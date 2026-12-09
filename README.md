# 极客玩机 & 游戏助手

Android 玩机一站式站点：游戏助手 APK 高速分发、多平台玩机工具下载、Root / 免 Root 冻结教程、设备诊断与指令生成、AI 在线客服，以及可实时追踪进度的远程刷机预约（Telegram 管理员接单）。

## 功能概览

- **总览**：非专业玩家安全提醒、各品牌关闭广告指南、游戏助手下载入口
- **游戏助手**：APK 经 Cloudflare 边缘节点分发，提供客户直连下载地址一键复制
- **Root 教程**：Magisk / KernelSU / APatch 方案对比、BL 解锁矩阵与分步图文教程
- **免 Root 冻结**：Shizuku / Dhizuku / ADB 三种冻结方式教程与对比
- **设备诊断**：按品牌、Android 版本与目标（Root / 冻结）生成推荐路径、注意事项与操作清单，并可按包名生成 ADB / Fastboot 指令
- **AI 客服**：Workers AI 优先、Gemini 自动容灾的在线问答
- **工具下载**：管理员通过 Telegram Bot 实时维护的多平台工具下载列表
- **预约远程刷机**：提交后生成单号 + 查询口令，客户可随时查询管理员接单状态并双向留言；管理员在 Telegram 内一键接单 / 回复

## 技术栈

- 前端：React 19 + Vite 8 + TypeScript + Tailwind CSS 4
- 生产后端：Cloudflare Worker（`worker.ts` 路由 `/api/*`）+ Workers AI + KV（`SETTINGS_KV`）+ 静态资产托管
- 本地后端：Express + Vite 中间件（`server.ts`，本地文件 KV 模拟 + 滑動窗口限流）
- API 实现位于 `functions/api/`，由 Worker 与本地服务共用同一批 handler

## 本地开发

```bash
cp .env.example .env   # 按需填入下方环境变量
npm install
npm run dev            # http://localhost:3000
```

常用脚本：

| 脚本 | 作用 |
| --- | --- |
| `npm run dev` | 本地开发服务（Express + Vite） |
| `npm run build` | 构建前端到 `dist/` |
| `npm run typecheck` | TypeScript 全量类型检查（`tsc --noEmit`） |
| `npm run preview` | 本地预览构建产物 |

## 环境变量

见 `.env.example`。主要变量：

| 变量 | 说明 |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API Key（Workers AI 的备用容灾通道；也可由管理员在 Telegram Bot 中动态设置并存入 KV） |
| `TELEGRAM_BOT_TOKEN` | Telegram Bot Token（预约推送与管理面板） |
| `TELEGRAM_ADMIN_CHAT_ID` | 管理员 Telegram 数字 Chat ID |
| `TELEGRAM_WEBHOOK_SECRET` | Telegram Webhook 回调校验密钥（建议配置） |
| `PORT` / `NODE_ENV` / `SITE_NAME` | 仅本地 `server.ts` 使用 |

真实密钥切勿提交进仓库（`.env*` 已在 `.gitignore` 中忽略，`.env.example` 除外）。

## 部署

生产环境部署在 Cloudflare Workers（Workers Builds + Static Assets 统一架构）：构建命令 `npm run build`，部署命令 `npx wrangler deploy`。KV、Workers AI 绑定与 Telegram Webhook 的完整配置步骤见 [DEPLOY.md](./DEPLOY.md)。

## 目录结构

| 路径 | 作用 |
| --- | --- |
| `src/` | 前端页面与组件（总览、教程、诊断、AI 客服、工具、预约弹窗） |
| `src/utils/commandEngine.ts` | 前端 API 封装：诊断、指令生成、预约、工具列表（含离线本地规则兜底） |
| `functions/api/` | `/api/*` 接口实现（ai-chat、book、booking-status、commands、diagnose、tools、telegram-webhook） |
| `functions/_lib/` | KV 存取、工具/预约数据模型与 AI 路由（Workers AI ↔ Gemini 容灾） |
| `worker.ts` | Cloudflare Worker 入口：API 路由、统一 JSON 错误、安全响应头与 KV 限流 |
| `server.ts` | 本地开发服务 |
| `wrangler.toml` | Worker 名称、静态资产、AI 与 KV 绑定配置 |

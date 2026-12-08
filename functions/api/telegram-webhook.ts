import type { PagesEnv, PagesFunction } from '../types';
import {
  DEFAULT_TOOL_DOWNLOADS,
  getAiRoutingMode,
  getBookingRecord,
  getKvBinding,
  getStoredGeminiKey,
  getToolDownloads,
  isSafeHttpUrl,
  KV_KEY_AI_LAST_EVENT,
  KV_KEY_AI_MODE,
  KV_KEY_GEMINI_API_KEY,
  KV_KEY_GEMINI_META,
  KV_KEY_TOOLS,
  maskApiKey,
  saveBookingRecord,
  saveToolDownloads,
  timingSafeEqualStr,
  type AiEventInfo,
  type BookingStatus,
  type GeminiKeyMeta,
} from '../_lib/kv';
import { testGeminiKey } from '../_lib/ai-router';

const KV_KEY_PENDING_INPUT = 'pending:admin_input';
const BOOKING_ID_REGEX = /RF-\d{8}-[A-Z0-9]{6}/;

interface TelegramUpdate {
  message?: {
    message_id?: number;
    chat?: { id?: number | string };
    from?: { id?: number | string; username?: string };
    text?: string;
    reply_to_message?: {
      message_id?: number;
      text?: string;
    };
  };
  callback_query?: {
    id: string;
    from?: { id?: number | string; username?: string };
    data?: string;
    message?: {
      chat?: { id?: number | string };
      message_id?: number;
      text?: string;
    };
  };
}

const ACTION_CONFIG: Record<
  string,
  {
    telegramLabel: string;
    status: BookingStatus;
    statusLabel: string;
    customerNotice: string;
  }
> = {
  accept: {
    telegramLabel: '管理员状态：已确认接单',
    status: 'accepted',
    statusLabel: '管理员已接单',
    customerNotice: '管理员已确认接单！请留意您的联系方式通知，也可直接在下方留言与管理员确认远程时间。',
  },
  info: {
    telegramLabel: '管理员状态：需补充机型/系统信息',
    status: 'need_info',
    statusLabel: '需补充设备信息',
    customerNotice: '管理员需要您补充完整机型、当前系统版本或锁屏/Bootloader状态，请在下方留言补充。',
  },
  reject: {
    telegramLabel: '管理员状态：暂不受理',
    status: 'rejected',
    statusLabel: '暂不受理',
    customerNotice: '当前时段或该机型暂不支持远程受理，如有疑问可向 AI 客服咨询免 Root 替代方案。',
  },
};

async function sendAdminMessage(
  botToken: string,
  chatId: string,
  text: string
): Promise<void> {
  await fetch(
    `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
    }
  );
}

async function tryDeleteMessage(
  botToken: string,
  chatId: string,
  messageId?: number
): Promise<void> {
  if (!messageId) return;
  try {
    await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/deleteMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: messageId,
        }),
      }
    );
  } catch {
    // Deleting the admin message is best-effort hygiene
  }
}

function isValidApiKeyFormat(candidate: string): boolean {
  return !candidate.startsWith('/') && /^[A-Za-z0-9_.\-=+/:]{20,256}$/.test(candidate);
}

function parseToolInput(raw: string): {
  name: string;
  url: string;
  description: string;
} | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/[|｜]/.test(trimmed)) {
    const [rawName = '', rawUrl = '', ...rest] = trimmed.split(/[|｜]/);
    const name = rawName.trim().slice(0, 80);
    const url = rawUrl.trim().slice(0, 500);
    const description = rest.join(' ').trim().slice(0, 160);
    if (!name || !isSafeHttpUrl(url)) return null;
    return { name, url, description };
  }

  const tokens = trimmed.split(/\s+/);
  const urlIdx = tokens.findIndex((t) => /^https?:\/\/\S+$/i.test(t));
  if (urlIdx <= 0) return null;

  const name = tokens.slice(0, urlIdx).join(' ').trim().slice(0, 80);
  const url = tokens[urlIdx].trim().slice(0, 500);
  const description = tokens.slice(urlIdx + 1).join(' ').trim().slice(0, 160);
  if (!name || !isSafeHttpUrl(url)) return null;
  return { name, url, description };
}

async function appendAdminReplyToBooking(params: {
  env: PagesEnv;
  botToken: string;
  adminChatId: string;
  bookingId: string;
  replyText: string;
}): Promise<void> {
  const { env, botToken, adminChatId, bookingId, replyText } = params;
  const kv = getKvBinding(env);
  if (!kv) {
    await sendAdminMessage(
      botToken,
      adminChatId,
      '未检测到 KV 绑定（SETTINGS_KV），无法将回复同步给客户网页进度页。'
    );
    return;
  }

  const record = await getBookingRecord(env, bookingId);
  if (!record) {
    await sendAdminMessage(
      botToken,
      adminChatId,
      `未在 KV 中找到预约单 ${bookingId}（可能已过期或为旧版本提交）。`
    );
    return;
  }

  const cleanText = replyText.trim().slice(0, 800);
  if (!cleanText) {
    await sendAdminMessage(botToken, adminChatId, '回复内容不能为空。');
    return;
  }

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  record.messages = [
    ...record.messages.slice(-29),
    {
      id: crypto.randomUUID().slice(0, 8),
      sender: 'admin',
      text: cleanText,
      timestamp: now,
    },
  ];
  record.updatedAt = now;

  await saveBookingRecord(env, record);
  await sendAdminMessage(
    botToken,
    adminChatId,
    `已将回复同步至预约单 ${bookingId}，客户可在网页「预约进度与回复」中实时查看。`
  );
}

async function saveGeminiKeyFlow(params: {
  rawKey: string;
  botToken: string;
  adminChatId: string;
  messageId?: number;
  updatedBy: string;
  kv: ReturnType<typeof getKvBinding>;
}): Promise<void> {
  const { rawKey, botToken, adminChatId, messageId, updatedBy, kv } = params;
  if (!kv) {
    await sendAdminMessage(
      botToken,
      adminChatId,
      '未检测到 Cloudflare KV 绑定（SETTINGS_KV）。请先在 Worker Settings -> Bindings 绑定 KV Namespace 后再设置 Gemini Key。'
    );
    return;
  }

  const trimmed = rawKey.trim();
  if (!isValidApiKeyFormat(trimmed)) {
    await sendAdminMessage(
      botToken,
      adminChatId,
      'Key 格式无效（应为 20-256 位非空格 ASCII 密钥字符，例如 AIza... 或 AQ....）。请重新输入或发送 /cancel 取消。'
    );
    return;
  }

  await tryDeleteMessage(botToken, adminChatId, messageId);

  const maskedKey = maskApiKey(trimmed);
  const meta: GeminiKeyMeta = {
    maskedKey,
    updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    updatedBy,
  };

  await kv.put(KV_KEY_GEMINI_API_KEY, trimmed);
  await kv.put(KV_KEY_GEMINI_META, JSON.stringify(meta));
  await kv.delete(KV_KEY_PENDING_INPUT);

  const testResult = await testGeminiKey(trimmed);

  await sendAdminMessage(
    botToken,
    adminChatId,
    [
      `已保存备用 Gemini API Key 至 Cloudflare KV：${maskedKey}`,
      `连通性检测：${testResult.ok ? '通过' : `异常（${testResult.message}）`}`,
      '当 Workers AI 免费额度不足或出现异常时，系统将自动切换为 Gemini 备用通道回复客户。',
    ].join('\n')
  );
}

export const onRequestPost: PagesFunction = async (context) => {
  const botToken = context.env.TELEGRAM_BOT_TOKEN?.trim();
  const adminChatId = context.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  const webhookSecret = context.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  if (!botToken || !adminChatId) {
    return Response.json(
      { ok: false, error: 'Telegram Bot 环境变量未配置。' },
      { status: 503 }
    );
  }

  if (webhookSecret) {
    const incomingSecret =
      context.request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
    if (!timingSafeEqualStr(incomingSecret, webhookSecret)) {
      return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
  }

  let update: TelegramUpdate;
  try {
    update = (await context.request.json()) as TelegramUpdate;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  // 1. Handle inline booking status buttons
  if (update.callback_query) {
    const cq = update.callback_query;
    const senderId = String(cq.from?.id ?? '');
    const chatId = String(cq.message?.chat?.id ?? '');

    if (senderId !== adminChatId && chatId !== adminChatId) {
      await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/answerCallbackQuery`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callback_query_id: cq.id,
            text: '仅限指定 Telegram 管理员操作。',
            show_alert: true,
          }),
        }
      );
      return Response.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const [action = '', bookingId = ''] = (cq.data ?? '').split(':');
    const cfg = ACTION_CONFIG[action];
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

    if (cfg && cq.message?.message_id && cq.message?.text) {
      const cleanedBase = cq.message.text.replace(/\n\n管理员状态：[\s\S]*$/, '');
      const updatedText = `${cleanedBase}\n\n${cfg.telegramLabel} (${now})`;

      await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/editMessageText`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: adminChatId,
            message_id: cq.message.message_id,
            text: updatedText,
          }),
        }
      );
    }

    // Sync status & notification message to KV so the customer sees it on web
    if (cfg && bookingId) {
      const record = await getBookingRecord(context.env, bookingId);
      if (record) {
        record.status = cfg.status;
        record.statusLabel = cfg.statusLabel;
        record.updatedAt = now;
        record.messages = [
          ...record.messages.slice(-29),
          {
            id: crypto.randomUUID().slice(0, 8),
            sender: 'admin',
            text: cfg.customerNotice,
            timestamp: now,
          },
        ];
        await saveBookingRecord(context.env, record);
      }
    }

    await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/answerCallbackQuery`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: cq.id,
          text: cfg ? `已更新预约单 ${bookingId}（客户网页进度已同步）` : '已处理',
        }),
      }
    );

    return Response.json({ ok: true });
  }

  // 2. Handle admin text commands, direct booking replies & Gemini key management
  const msg = update.message;
  if (msg?.text && msg.chat?.id !== undefined) {
    const incomingChatId = String(msg.chat.id);
    const incomingFromId = String(msg.from?.id ?? incomingChatId);

    if (incomingChatId !== adminChatId || incomingFromId !== adminChatId) {
      return Response.json({ ok: true });
    }

    const text = msg.text.trim();
    const [rawCmd = '', ...restArgs] = text.split(/\s+/);
    const cmd = rawCmd.split('@')[0].toLowerCase();
    const argText = restArgs.join(' ').trim();
    const kv = getKvBinding(context.env);
    const adminHandle = msg.from?.username
      ? `@${msg.from.username}`
      : incomingFromId;

    if (cmd === '/cancel') {
      if (kv) await kv.delete(KV_KEY_PENDING_INPUT);
      await sendAdminMessage(botToken, adminChatId, '已取消当前操作。');
      return Response.json({ ok: true });
    }

    // Check if waiting for interactive Gemini Key input (non-command message)
    if (!text.startsWith('/') && kv) {
      const pending = await kv.get(KV_KEY_PENDING_INPUT);
      if (pending === 'setgemini') {
        await saveGeminiKeyFlow({
          rawKey: text,
          botToken,
          adminChatId,
          messageId: msg.message_id,
          updatedBy: adminHandle,
          kv,
        });
        return Response.json({ ok: true });
      }
    }

    // Direct Telegram swipe-reply on a booking alert or customer follow-up message
    if (!text.startsWith('/') && msg.reply_to_message?.text) {
      const matched = msg.reply_to_message.text.match(BOOKING_ID_REGEX);
      if (matched) {
        await appendAdminReplyToBooking({
          env: context.env,
          botToken,
          adminChatId,
          bookingId: matched[0],
          replyText: text,
        });
        return Response.json({ ok: true });
      }
    }

    if (cmd === '/reply') {
      const targetId = (restArgs[0] ?? '').toUpperCase();
      const replyContent = restArgs.slice(1).join(' ').trim();
      if (!BOOKING_ID_REGEX.test(targetId) || !replyContent) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '用法：/reply <预约单号> <回复内容>\n例如：/reply RF-20261207-A1B2C3 请先打开USB调试并添加微信xxx\n（也可以直接在 Telegram 引用回复对应预约单消息）'
        );
        return Response.json({ ok: true });
      }
      await appendAdminReplyToBooking({
        env: context.env,
        botToken,
        adminChatId,
        bookingId: targetId,
        replyText: replyContent,
      });
      return Response.json({ ok: true });
    }

    if (cmd === '/start' || cmd === '/help') {
      await sendAdminMessage(
        botToken,
        adminChatId,
        [
          '极客玩机管理员 Bot 已就绪。',
          '',
          '接单与回复客户：',
          '- 点击预约单下方按钮（确认接单/需补充信息/暂不受理），将同步更新客户网页进度。',
          '- 直接「引用回复」预约单消息，或发送 /reply <预约单号> <回复内容>，可把文字留言同步给客户查看。',
          '',
          '工具下载链接管理（实时同步至网页「工具下载」板块）：',
          '/tools - 查看当前工具包列表及序号',
          '/addtool <名称> | <链接> | [备注] - 添加新工具包（也可用空格分隔名称和https链接）',
          '/edittool <序号> <新名称> | <新链接> | [新备注] - 修改指定序号工具包',
          '/deltool <序号> - 删除指定序号工具包',
          '/cleartools - 清空当前工具列表',
          '/resettools - 恢复默认推荐工具列表',
          '',
          'AI 备用通道与系统指令：',
          '/setgemini <Key> - 存储备用 Gemini API Key 到 KV',
          '/testgemini - 测试当前备用 Gemini Key 连通性',
          '/delgemini - 清除 KV 中存储的 Gemini Key',
          '/aimode auto|gemini - 切换 AI 优先路由模式',
          '/status - 查看 Workers AI、KV 与备用 Gemini 状态',
        ].join('\n')
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/tools') {
      const items = await getToolDownloads(context.env);
      if (items.length === 0) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '当前工具下载列表为空。\n添加用法：/addtool 工具名称 | https://下载链接 | 备注说明'
        );
        return Response.json({ ok: true });
      }
      const listText = items
        .map(
          (item, idx) =>
            `${idx + 1}. ${item.name}\n链接：${item.url}${item.description ? `\n说明：${item.description}` : ''}`
        )
        .join('\n\n');
      await sendAdminMessage(
        botToken,
        adminChatId,
        [
          `【当前工具下载列表（共 ${items.length} 项）】`,
          '',
          listText,
          '',
          '修改：/edittool 序号 名称 | 链接 | 备注',
          '删除：/deltool 序号 ｜ 添加：/addtool 名称 | 链接',
        ].join('\n')
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/addtool') {
      if (!kv) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '未检测到 KV 绑定（SETTINGS_KV），无法保存工具下载链接。'
        );
        return Response.json({ ok: true });
      }
      const parsed = parseToolInput(argText);
      if (!parsed) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          [
            '格式不正确。示例：',
            '/addtool Magisk v28.1 | https://github.com/topjohnwu/Magisk/releases | 官方安装包',
            '或直接空格分隔：/addtool Magisk官方版 https://github.com/topjohnwu/Magisk/releases',
            '（链接必须以 http:// 或 https:// 开头）',
          ].join('\n')
        );
        return Response.json({ ok: true });
      }

      const items = await getToolDownloads(context.env);
      if (items.length >= 50) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '工具列表已达上限（50 项），请先使用 /deltool 删除旧条目。'
        );
        return Response.json({ ok: true });
      }

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      const nextItems = [
        ...items,
        {
          id: crypto.randomUUID().slice(0, 8),
          name: parsed.name,
          url: parsed.url,
          description: parsed.description || undefined,
          updatedAt: now,
        },
      ];
      await saveToolDownloads(context.env, nextItems);
      await sendAdminMessage(
        botToken,
        adminChatId,
        [
          `已添加工具包（第 ${nextItems.length} 项）：${parsed.name}`,
          `链接：${parsed.url}`,
          parsed.description ? `说明：${parsed.description}` : '',
          '网页「工具下载」板块已实时同步更新。',
        ]
          .filter(Boolean)
          .join('\n')
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/edittool') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV）。');
        return Response.json({ ok: true });
      }
      const idxToken = restArgs[0] ?? '';
      const targetIndex = Number.parseInt(idxToken, 10) - 1;
      const bodyStr = restArgs.slice(1).join(' ').trim();
      const parsed = parseToolInput(bodyStr);

      if (!Number.isInteger(targetIndex) || targetIndex < 0 || !parsed) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '用法：/edittool <序号> <新名称> | <新链接> | [新备注]\n例如：/edittool 1 Magisk 最新版 | https://example.com/magisk.apk | 推荐下载'
        );
        return Response.json({ ok: true });
      }

      const items = await getToolDownloads(context.env);
      if (targetIndex >= items.length) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          `序号 ${targetIndex + 1} 超出范围，当前共有 ${items.length} 项（可发送 /tools 查看序号）。`
        );
        return Response.json({ ok: true });
      }

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      items[targetIndex] = {
        ...items[targetIndex],
        name: parsed.name,
        url: parsed.url,
        description: parsed.description || undefined,
        updatedAt: now,
      };
      await saveToolDownloads(context.env, items);
      await sendAdminMessage(
        botToken,
        adminChatId,
        `已更新第 ${targetIndex + 1} 项工具包：${parsed.name}\n链接：${parsed.url}`
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/deltool') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV）。');
        return Response.json({ ok: true });
      }
      const targetIndex = Number.parseInt(argText, 10) - 1;
      const items = await getToolDownloads(context.env);
      if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= items.length) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          `请输入有效的工具序号（1-${items.length}），可发送 /tools 查看。`
        );
        return Response.json({ ok: true });
      }

      const [removed] = items.splice(targetIndex, 1);
      await saveToolDownloads(context.env, items);
      await sendAdminMessage(
        botToken,
        adminChatId,
        `已删除工具包：${removed.name}（剩余 ${items.length} 项）。`
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/cleartools') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV）。');
        return Response.json({ ok: true });
      }
      await saveToolDownloads(context.env, []);
      await sendAdminMessage(
        botToken,
        adminChatId,
        '已清空所有工具下载链接。之后可使用 /addtool 添加你的自定义工具包。'
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/resettools') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV）。');
        return Response.json({ ok: true });
      }
      await kv.delete(KV_KEY_TOOLS);
      await sendAdminMessage(
        botToken,
        adminChatId,
        `已恢复默认推荐工具列表（共 ${DEFAULT_TOOL_DOWNLOADS.length} 项）。`
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/setgemini') {
      if (!kv) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '当前未绑定 Cloudflare KV（SETTINGS_KV），无法持久化存储 Gemini Key。请在 Worker Settings -> Bindings 添加 KV Namespace 绑定。'
        );
        return Response.json({ ok: true });
      }

      if (!argText) {
        await kv.put(KV_KEY_PENDING_INPUT, 'setgemini', { expirationTtl: 300 });
        await sendAdminMessage(
          botToken,
          adminChatId,
          '请直接回复发送您的 Gemini API Key（5 分钟内有效，发送 /cancel 可取消）；或直接使用：/setgemini 您的Key'
        );
        return Response.json({ ok: true });
      }

      await saveGeminiKeyFlow({
        rawKey: argText,
        botToken,
        adminChatId,
        messageId: msg.message_id,
        updatedBy: adminHandle,
        kv,
      });
      return Response.json({ ok: true });
    }

    if (cmd === '/delgemini') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV）。');
        return Response.json({ ok: true });
      }
      await kv.delete(KV_KEY_GEMINI_API_KEY);
      await kv.delete(KV_KEY_GEMINI_META);
      await kv.delete(KV_KEY_PENDING_INPUT);
      await sendAdminMessage(botToken, adminChatId, '已从 KV 中删除存储的 Gemini API Key。');
      return Response.json({ ok: true });
    }

    if (cmd === '/testgemini') {
      const { apiKey, source } = await getStoredGeminiKey(context.env);
      if (!apiKey) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '尚未配置 Gemini API Key。请先发送 /setgemini <Key> 进行配置。'
        );
        return Response.json({ ok: true });
      }
      const res = await testGeminiKey(apiKey);
      await sendAdminMessage(
        botToken,
        adminChatId,
        [
          `Key 来源：${source === 'kv' ? 'Cloudflare KV' : '环境变量'}（${maskApiKey(apiKey)}）`,
          `检测结果：${res.ok ? '可用' : `失败 - ${res.message}`}`,
        ].join('\n')
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/aimode') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV），无法保存调度模式。');
        return Response.json({ ok: true });
      }
      const nextMode = argText.toLowerCase();
      if (nextMode !== 'auto' && nextMode !== 'gemini') {
        const current = await getAiRoutingMode(context.env);
        await sendAdminMessage(
          botToken,
          adminChatId,
          [
            `当前调度模式：${current === 'gemini_first' ? 'gemini（优先使用 Gemini）' : 'auto（优先 Workers AI，异常/超额自动切 Gemini）'}`,
            '切换用法：/aimode auto 或 /aimode gemini',
          ].join('\n')
        );
        return Response.json({ ok: true });
      }

      const storedMode = nextMode === 'gemini' ? 'gemini_first' : 'auto';
      await kv.put(KV_KEY_AI_MODE, storedMode);
      await sendAdminMessage(
        botToken,
        adminChatId,
        storedMode === 'gemini_first'
          ? '已切换为 Gemini 优先模式（Gemini 失败时回退 Workers AI）。'
          : '已切换为默认自动模式（优先 Workers AI，免费额度不足或异常时自动切换 Gemini）。'
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/status' || cmd === '/aistatus') {
      const { apiKey, source } = await getStoredGeminiKey(context.env);
      const mode = await getAiRoutingMode(context.env);

      let metaLine = '更新时间：无';
      let lastEventLine = '最近调度记录：暂无';
      if (kv) {
        try {
          const metaRaw = await kv.get(KV_KEY_GEMINI_META);
          if (metaRaw) {
            const meta = JSON.parse(metaRaw) as GeminiKeyMeta;
            metaLine = `KV 更新时间：${meta.updatedAt}（${meta.updatedBy}）`;
          }
          const eventRaw = await kv.get(KV_KEY_AI_LAST_EVENT);
          if (eventRaw) {
            const ev = JSON.parse(eventRaw) as AiEventInfo;
            const label = ev.provider === 'gemini' ? 'Gemini' : 'Workers AI';
            lastEventLine = `最近一次回复：${label}${ev.fallbackUsed ? `（自动容灾切换：${ev.reason ?? '主通道异常'}）` : ''} @ ${ev.timestamp}`;
          }
        } catch {
          // Ignore malformed metadata
        }
      }

      const lines = [
        '【系统运行与 AI 容灾状态】',
        `Workers AI 绑定：${context.env.AI ? '已绑定' : '未绑定'}`,
        `KV 存储绑定：${kv ? '已绑定（SETTINGS_KV）' : '未绑定'}`,
        `备用 Gemini Key：${
          apiKey
            ? `已配置（${maskApiKey(apiKey)}，来源：${source === 'kv' ? 'KV' : '环境变量'}）`
            : '未配置（发送 /setgemini <Key> 添加）'
        }`,
        metaLine,
        `AI 调度模式：${mode === 'gemini_first' ? 'Gemini 优先' : '自动（优先 Workers AI，不足切 Gemini）'}`,
        lastEventLine,
      ];
      await sendAdminMessage(botToken, adminChatId, lines.join('\n'));
      return Response.json({ ok: true });
    }
  }

  return Response.json({ ok: true });
};

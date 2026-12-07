import type { PagesFunction } from '../types';
import {
  getAiRoutingMode,
  getKvBinding,
  getStoredGeminiKey,
  KV_KEY_AI_LAST_EVENT,
  KV_KEY_AI_MODE,
  KV_KEY_GEMINI_API_KEY,
  KV_KEY_GEMINI_META,
  maskApiKey,
  type AiEventInfo,
  type GeminiKeyMeta,
} from '../_lib/kv';
import { testGeminiKey } from '../_lib/ai-router';

const KV_KEY_PENDING_INPUT = 'pending:admin_input';

interface TelegramUpdate {
  message?: {
    message_id?: number;
    chat?: { id?: number | string };
    from?: { id?: number | string; username?: string };
    text?: string;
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

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

const ACTION_LABELS: Record<string, string> = {
  accept: '管理员状态：已确认接单',
  info: '管理员状态：需补充机型/系统信息',
  reject: '管理员状态：暂不受理',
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
    const statusText = ACTION_LABELS[action];

    if (statusText && cq.message?.message_id && cq.message?.text) {
      const cleanedBase = cq.message.text.replace(/\n\n管理员状态：[\s\S]*$/, '');
      const updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      const updatedText = `${cleanedBase}\n\n${statusText} (${updatedAt})`;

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

    await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/answerCallbackQuery`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: cq.id,
          text: statusText ? `已更新预约单 ${bookingId}` : '已处理',
        }),
      }
    );

    return Response.json({ ok: true });
  }

  // 2. Handle admin text commands & Gemini key management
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

    // Cancel pending interactive key input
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

    if (cmd === '/start' || cmd === '/help') {
      await sendAdminMessage(
        botToken,
        adminChatId,
        [
          '远程刷机预约管理员 Bot 已就绪。',
          '',
          '常用管理指令：',
          '/setgemini <Key> - 存储备用 Gemini API Key 到 KV（防止 Workers AI 免费额度耗尽）',
          '/testgemini - 测试当前备用 Gemini Key 连通性',
          '/delgemini - 清除 KV 中存储的 Gemini Key',
          '/aimode auto|gemini - 切换 AI 优先路由（默认 auto：先 Workers AI，异常/超额自动切 Gemini）',
          '/status - 查看 Workers AI、KV 与备用 Gemini 状态',
        ].join('\n')
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/setgemini') {
      if (!kv) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '当前未绑定 Cloudflare KV（SETTINGS_KV），无法持久化存储 Gemini Key。请在 Pages Settings -> Bindings 添加 KV Namespace 绑定。'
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

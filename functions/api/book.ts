import type { PagesFunction } from '../types';
import { generateAiWithFallback } from '../_lib/ai-router';
import { saveBookingRecord } from '../_lib/kv';

export interface BookingPayload {
  phoneModel: string;
  systemVersion: string;
  serviceType: 'root' | 'freeze' | 'unbrick';
  bootloaderUnlocked: boolean;
  hasPc: boolean;
  contact: string;
  notes?: string;
}

const SERVICE_LABELS: Record<BookingPayload['serviceType'], string> = {
  root: '远程获取 Root 权限',
  freeze: '远程免 Root 冻结配置',
  unbrick: '远程变砖救砖恢复',
};

function sanitizeField(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function generateBookingId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomUUID().slice(0, 6).toUpperCase();
  return `RF-${y}${m}${d}-${rand}`;
}

function generateQuerySecret(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
}

export const onRequestPost: PagesFunction = async (context) => {
  let raw: Partial<BookingPayload>;
  try {
    raw = (await context.request.json()) as Partial<BookingPayload>;
  } catch {
    return Response.json(
      { ok: false, error: '请求格式无效，请使用 JSON 提交。' },
      { status: 400 }
    );
  }

  const phoneModel = sanitizeField(raw.phoneModel, 80);
  const systemVersion = sanitizeField(raw.systemVersion, 60);
  const contact = sanitizeField(raw.contact, 80);
  const notes = sanitizeField(raw.notes, 300);
  if (
    raw.serviceType !== undefined &&
    raw.serviceType !== 'root' &&
    raw.serviceType !== 'freeze' &&
    raw.serviceType !== 'unbrick'
  ) {
    return Response.json(
      { ok: false, error: '服务类型无效，请选择 Root、免 Root 冻结或救砖恢复。' },
      { status: 400 }
    );
  }
  const serviceType: BookingPayload['serviceType'] =
    raw.serviceType === 'freeze' || raw.serviceType === 'unbrick'
      ? raw.serviceType
      : 'root';
  const bootloaderUnlocked = Boolean(raw.bootloaderUnlocked);
  const hasPc = raw.hasPc !== false;

  if (phoneModel.length < 2) {
    return Response.json(
      { ok: false, error: '请输入有效的手机型号（至少 2 个字符）。' },
      { status: 400 }
    );
  }
  if (systemVersion.length < 1) {
    return Response.json(
      { ok: false, error: '请输入手机当前系统版本。' },
      { status: 400 }
    );
  }
  if (contact.length < 2) {
    return Response.json(
      { ok: false, error: '请填写联系方式（Telegram 用户名 / QQ / 微信），方便管理员联系。' },
      { status: 400 }
    );
  }

  const bookingId = generateBookingId();
  const querySecret = generateQuerySecret();
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  // Generate instant pre-check reply via Workers AI with automatic KV-backed Gemini fallback
  let aiReply = '';
  let aiProviderLabel = '';
  const prompt = `客户刚提交了远程刷机预约单，请用简体中文（120字以内，分2-3条精炼建议）给出远程操作前的准备提醒与可行性初判：
- 手机型号：${phoneModel}
- 系统版本：${systemVersion}
- 预约项目：${SERVICE_LABELS[serviceType]}
- Bootloader 状态：${bootloaderUnlocked ? '已解锁' : '未解锁'}
- 电脑环境：${hasPc ? '有电脑及数据线' : '无电脑'}
- 客户备注：${notes || '无'}`;

  const aiResult = await generateAiWithFallback(context.env, {
    systemPrompt:
      '你是专业 Android 刷机与系统权限客服。只提供客观、安全、可执行的前置准备提醒（如数据备份、init_boot/boot 分区提示、或免 Root 无线调试准备），不要编造价格或虚假承诺。',
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 320,
  });

  if (aiResult.ok && aiResult.text) {
    aiReply = aiResult.text;
    aiProviderLabel =
      aiResult.provider === 'gemini' ? '（Gemini 备用模型）' : '（Workers AI）';
  }

  // Persist booking record in KV so the customer can track status and receive admin replies without login
  await saveBookingRecord(context.env, {
    bookingId,
    querySecret,
    phoneModel,
    systemVersion,
    serviceType,
    status: 'pending',
    statusLabel: '等待管理员接单',
    aiReply,
    messages: notes
      ? [
          {
            id: crypto.randomUUID().slice(0, 8),
            sender: 'customer',
            text: `初始备注：${notes}`,
            timestamp,
          },
        ]
      : [],
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const summaryLines = [
    `【新远程刷机预约单】`,
    `预约单号：${bookingId}`,
    `手机型号：${phoneModel}`,
    `系统版本：${systemVersion}`,
    `预约项目：${SERVICE_LABELS[serviceType]}`,
    `BL 解锁状态：${bootloaderUnlocked ? '已解锁' : '未解锁'}`,
    `电脑环境：${hasPc ? '有电脑及数据线' : '无电脑'}`,
    `联系方式：${contact}`,
    notes ? `补充说明：${notes}` : `补充说明：无`,
    aiReply ? `AI 初判建议${aiProviderLabel}：${aiReply}` : '',
    `提交时间：${timestamp}`,
    `回复客户：直接引用回复本消息，或发送 /reply ${bookingId} 内容`,
  ].filter(Boolean);
  const summaryText = summaryLines.join('\n');

  const botToken = context.env.TELEGRAM_BOT_TOKEN?.trim();
  const adminChatId = context.env.TELEGRAM_ADMIN_CHAT_ID?.trim();

  if (!botToken || !adminChatId) {
    return Response.json(
      {
        ok: false,
        configured: false,
        sentToTelegram: false,
        bookingId,
        querySecret,
        aiReply,
        summaryText,
        error:
          '服务端尚未配置 TELEGRAM_BOT_TOKEN 或 TELEGRAM_ADMIN_CHAT_ID，预约单暂未推送到 Telegram 管理员。',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const tgResponse = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: adminChatId,
          text: summaryText,
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [
                { text: '确认接单', callback_data: `accept:${bookingId}` },
                { text: '需补充信息', callback_data: `info:${bookingId}` },
                { text: '暂不受理', callback_data: `reject:${bookingId}` },
              ],
              [
                { text: '💬 回复此客户', callback_data: `booking:reply:${bookingId}` },
              ],
            ],
          },
        }),
      }
    );

    const tgResult = (await tgResponse.json()) as { ok?: boolean };

    if (!tgResponse.ok || !tgResult.ok) {
      return Response.json(
        {
          ok: false,
          configured: true,
          sentToTelegram: false,
          bookingId,
          querySecret,
          aiReply,
          summaryText,
          error: 'Telegram Bot 推送失败，请核对 Bot Token 与管理员 Chat ID 是否正确。',
        },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return Response.json(
      {
        ok: true,
        configured: true,
        sentToTelegram: true,
        bookingId,
        querySecret,
        aiReply,
        summaryText,
        message: '预约单已推送至 Telegram 管理员，您可随时在「进度与回复」页查看接单状态与管理员留言。',
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return Response.json(
      {
        ok: false,
        configured: true,
        sentToTelegram: false,
        bookingId,
        querySecret,
        aiReply,
        summaryText,
        error: '连接 Telegram 服务超时，请稍后重试。',
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
};

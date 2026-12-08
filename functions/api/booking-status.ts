import type { PagesFunction } from '../types';
import {
  getBookingRecord,
  getKvBinding,
  saveBookingRecord,
  timingSafeEqualStr,
  toPublicBookingView,
} from '../_lib/kv';

function isValidBookingId(id: string): boolean {
  return /^RF-\d{8}-[A-Z0-9]{6}$/.test(id);
}

function sanitizeReply(text: unknown): string {
  if (typeof text !== 'string') return '';
  return text.replace(/[\r\t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 400);
}

export const onRequestGet: PagesFunction = async (context) => {
  const kv = getKvBinding(context.env);
  if (!kv) {
    return Response.json(
      { ok: false, error: '当前服务端未绑定 KV 存储，暂不支持预约进度查询。' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const url = new URL(context.request.url);
  const bookingId = (url.searchParams.get('bookingId') ?? '').trim().toUpperCase();
  const secret = (url.searchParams.get('secret') ?? '').trim().toUpperCase();

  if (!isValidBookingId(bookingId) || secret.length < 8) {
    return Response.json(
      { ok: false, error: '请提供有效的预约单号与查询口令。' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const record = await getBookingRecord(context.env, bookingId);
  if (!record || !timingSafeEqualStr(record.querySecret, secret)) {
    return Response.json(
      { ok: false, error: '未找到匹配的预约记录或查询口令不正确。' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return Response.json(
    { ok: true, booking: toPublicBookingView(record) },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
};

interface CustomerReplyBody {
  bookingId?: string;
  secret?: string;
  message?: string;
}

export const onRequestPost: PagesFunction = async (context) => {
  const kv = getKvBinding(context.env);
  if (!kv) {
    return Response.json(
      { ok: false, error: '当前服务端未绑定 KV 存储，暂不支持在线留言回复。' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: CustomerReplyBody;
  try {
    body = (await context.request.json()) as CustomerReplyBody;
  } catch {
    return Response.json({ ok: false, error: '请求格式无效。' }, { status: 400 });
  }

  const bookingId = (body.bookingId ?? '').trim().toUpperCase();
  const secret = (body.secret ?? '').trim().toUpperCase();
  const messageText = sanitizeReply(body.message);

  if (!isValidBookingId(bookingId) || secret.length < 8) {
    return Response.json(
      { ok: false, error: '预约单号或查询口令无效。' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (messageText.length < 1) {
    return Response.json(
      { ok: false, error: '请输入要回复给管理员的内容。' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const record = await getBookingRecord(context.env, bookingId);
  if (!record || !timingSafeEqualStr(record.querySecret, secret)) {
    return Response.json(
      { ok: false, error: '未找到匹配的预约记录或查询口令不正确。' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  record.messages = [
    ...record.messages.slice(-29),
    {
      id: crypto.randomUUID().slice(0, 8),
      sender: 'customer',
      text: messageText,
      timestamp: now,
    },
  ];
  record.updatedAt = now;

  await saveBookingRecord(context.env, record);

  const botToken = context.env.TELEGRAM_BOT_TOKEN?.trim();
  const adminChatId = context.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  if (botToken && adminChatId) {
    try {
      await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: adminChatId,
            text: [
              '【客户补充留言】',
              `预约单号：${bookingId}`,
              `设备：${record.phoneModel}（${record.systemVersion}）`,
              `客户留言：${messageText}`,
              '',
              '（点击下方按钮或直接引用回复本消息，即可同步回传给客户）',
            ].join('\n'),
            disable_web_page_preview: true,
            reply_markup: {
              inline_keyboard: [
                [
                  { text: '💬 回复此客户', callback_data: `booking:reply:${bookingId}` },
                ],
              ],
            },
          }),
        }
      );
    } catch {
      // Booking message is already persisted in KV even if Telegram push fails temporarily
    }
  }

  return Response.json(
    { ok: true, booking: toPublicBookingView(record) },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
};

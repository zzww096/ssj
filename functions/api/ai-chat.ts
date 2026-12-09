import type { PagesFunction } from '../types';
import { generateAiWithFallback } from '../_lib/ai-router';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AiChatBody {
  phoneModel?: string;
  systemVersion?: string;
  serviceType?: string;
  message?: string;
  messages?: ChatMessage[];
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export const onRequestPost: PagesFunction = async (context) => {
  try {
    return await handleAiChat(context);
  } catch {
    return Response.json(
      { ok: false, error: 'AI 客服服务内部异常，请稍后重试。' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
};

const handleAiChat: PagesFunction = async (context) => {
  let body: AiChatBody;
  try {
    body = (await context.request.json()) as AiChatBody;
  } catch {
    return Response.json({ ok: false, error: '请求格式无效。' }, { status: 400 });
  }

  const rawMessages: ChatMessage[] = Array.isArray(body.messages)
    ? body.messages.slice(-8)
    : typeof body.message === 'string' && body.message.trim().length > 0
      ? [{ role: 'user', content: body.message }]
      : [];
  if (rawMessages.length === 0) {
    return Response.json({ ok: false, error: '请输入咨询内容。' }, { status: 400 });
  }

  const cleanMessages = rawMessages
    .filter(
      (m) =>
        Boolean(m) &&
        typeof m === 'object' &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 600),
    }));

  if (cleanMessages.length === 0) {
    return Response.json({ ok: false, error: '咨询内容不能为空。' }, { status: 400 });
  }

  const phoneModel = asTrimmedString(body.phoneModel);
  const systemVersion = asTrimmedString(body.systemVersion);
  const serviceType = asTrimmedString(body.serviceType);
  const phoneContext = [
    phoneModel ? `手机型号：${phoneModel.slice(0, 60)}` : '',
    systemVersion ? `系统版本：${systemVersion.slice(0, 50)}` : '',
    serviceType ? `咨询方向：${serviceType.slice(0, 30)}` : '',
  ]
    .filter(Boolean)
    .join('，');

  const systemPrompt = `你是手机远程刷机与系统权限管理 AI 客服，使用友好、专业、简洁的简体中文回答客户咨询。
当前客户设备背景：${phoneContext || '客户暂未指定具体机型'}。
解答规范：
1. 如非专业玩家咨询刷机，先提醒解锁或刷错镜像可能导致无法进入系统并清空数据，建议普通用户优先使用系统自带关闭广告功能或免 Root 冻结。
2. 针对 Root 权限问题，清晰区分 Android 12 及以下 (boot.img) 与 Android 13+ GKI 2.0 (init_boot.img)，对比 Magisk、KernelSU 与 APatch 的适用场景，并提醒解锁 Bootloader 会清除数据务必提前备份。
3. 针对免 Root 冻结问题，指导使用 Shizuku（无线调试配对）+ 雹 (Hail)、Dhizuku（Device Owner）或纯 ADB 命令，提醒小米开启“USB调试（安全设置）”、一加/OPPO 开启“禁止权限监控”。
4. 针对华为/荣耀等无法常规解锁 BL 的机型，坦诚说明并推荐免 Root 冻结方案。
5. 如客户需要人工远程代刷或救砖，引导其点击页面顶部的「预约远程刷机」按钮提交预约单给 Telegram 管理员。不要编造收费价格或无法保证的承诺。`;

  const result = await generateAiWithFallback(context.env, {
    systemPrompt,
    messages: cleanMessages,
    maxTokens: 600,
  });

  if (!result.ok) {
    return Response.json(
      { ok: false, error: result.error ?? '调用 AI 客服失败，请稍后重试。' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return Response.json(
    { ok: true, reply: result.text },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
};

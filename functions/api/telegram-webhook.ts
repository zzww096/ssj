import type { KVNamespace, PagesEnv, PagesFunction } from '../types';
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
  type PlatformToolLink,
  type ToolDownloadItem,
  type ToolOs,
} from '../_lib/kv';
import { testGeminiKey } from '../_lib/ai-router';

const KV_KEY_PENDING_INPUT = 'pending:admin_input';
const BOOKING_ID_REGEX = /RF-\d{8}-[A-Z0-9]{6}/;
const PENDING_TTL_SECONDS = 600;

interface InlineButton {
  text: string;
  callback_data: string;
}

interface InlineKeyboardMarkup {
  inline_keyboard: InlineButton[][];
}

function normalizeToolOs(raw: string): ToolOs | null {
  const lower = raw.trim().toLowerCase();
  if (lower === 'windows' || lower === 'win') return 'Windows';
  if (lower === 'macos' || lower === 'mac' || lower === 'darwin') return 'macOS';
  if (lower === 'linux') return 'Linux';
  if (lower === 'android' || lower === 'apk') return 'Android';
  if (lower === '通用' || lower === 'all' || lower === 'universal') return '通用';
  return null;
}

function formatOsBadge(os: ToolOs): string {
  switch (os) {
    case 'Windows':
      return '💻 Windows';
    case 'macOS':
      return '🍎 macOS';
    case 'Linux':
      return '🐧 Linux';
    case 'Android':
      return '🤖 Android';
    default:
      return '🌐 通用';
  }
}

type AdminPendingState =
  | { action: 'setgemini' }
  | { action: 'tool_add_name' }
  | { action: 'tool_add_os'; name: string; platforms?: PlatformToolLink[] }
  | { action: 'tool_add_url'; name: string; os: ToolOs; platforms?: PlatformToolLink[] }
  | { action: 'tool_add_desc'; name: string; platforms: PlatformToolLink[] }
  | { action: 'tool_edit_name'; toolId: string }
  | { action: 'tool_edit_url'; toolId: string; os?: ToolOs }
  | { action: 'tool_edit_desc'; toolId: string }
  | { action: 'booking_reply'; bookingId: string };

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
    customerNotice:
      '管理员已确认接单！请留意您的联系方式通知，也可直接在下方留言与管理员确认远程时间。',
  },
  info: {
    telegramLabel: '管理员状态：需补充机型/系统信息',
    status: 'need_info',
    statusLabel: '需补充设备信息',
    customerNotice:
      '管理员需要您补充完整机型、当前系统版本或锁屏/Bootloader状态，请在下方留言补充。',
  },
  reject: {
    telegramLabel: '管理员状态：暂不受理',
    status: 'rejected',
    statusLabel: '暂不受理',
    customerNotice:
      '当前时段或该机型暂不支持远程受理，如有疑问可向 AI 客服咨询免 Root 替代方案。',
  },
};

function truncateLabel(text: string, maxLen: number): string {
  const chars = Array.from(text.trim());
  if (chars.length <= maxLen) return chars.join('');
  return `${chars.slice(0, Math.max(1, maxLen - 1)).join('')}…`;
}

function nowUtcString(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function buildBookingMarkup(bookingId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: '确认接单', callback_data: `accept:${bookingId}` },
        { text: '需补充信息', callback_data: `info:${bookingId}` },
        { text: '暂不受理', callback_data: `reject:${bookingId}` },
      ],
      [{ text: '💬 回复此客户', callback_data: `booking:reply:${bookingId}` }],
    ],
  };
}

function buildHomeMarkup(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: '📦 工具下载管理', callback_data: 'tool:list' },
        { text: '🤖 AI 面板与状态', callback_data: 'ai:panel' },
      ],
      [
        { text: '🔑 设置 Gemini Key', callback_data: 'ai:setgemini' },
        { text: '🧪 测试 Gemini', callback_data: 'ai:testgemini' },
      ],
      [
        { text: '🔄 切换 AI 模式', callback_data: 'ai:togglemode' },
        { text: '📊 刷新状态', callback_data: 'ai:status' },
      ],
    ],
  };
}

function buildHomeText(): string {
  return [
    '【极客玩机 · 管理员控制面板】',
    '',
    '点击下方按钮即可可视化管理网站资源与 AI 通道，无需手动输入指令前缀：',
    '- 📦 工具下载管理：点击任意工具即可修改名称/链接/备注，或引导式新增/删除',
    '- 🤖 AI 面板与状态：管理备用 Gemini Key、测试连通性与切换 AI 路由策略',
    '- 💬 预约单接单与回复：在任意预约通知卡片点击按钮或「💬 回复此客户」即可实时同步客户网页',
  ].join('\n');
}

async function sendAdminMessage(
  botToken: string,
  chatId: string,
  text: string,
  replyMarkup?: InlineKeyboardMarkup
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
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    }
  );
}

async function sendOrEditPanel(
  botToken: string,
  chatId: string,
  text: string,
  replyMarkup?: InlineKeyboardMarkup,
  editMessageId?: number
): Promise<void> {
  if (editMessageId) {
    try {
      const resp = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/editMessageText`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            message_id: editMessageId,
            text,
            disable_web_page_preview: true,
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          }),
        }
      );
      const result = (await resp.json()) as {
        ok?: boolean;
        description?: string;
      };
      if (
        result.ok ||
        result.description?.toLowerCase().includes('message is not modified')
      ) {
        return;
      }
    } catch {
      // Fallback to sending a fresh message if edit fails
    }
  }
  await sendAdminMessage(botToken, chatId, text, replyMarkup);
}

async function answerCallback(
  botToken: string,
  callbackQueryId: string,
  text?: string,
  showAlert = false
): Promise<void> {
  try {
    await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/answerCallbackQuery`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: callbackQueryId,
          ...(text ? { text: text.slice(0, 180) } : {}),
          ...(showAlert ? { show_alert: true } : {}),
        }),
      }
    );
  } catch {
    // Best-effort callback answer
  }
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

async function setPendingState(
  kv: KVNamespace | undefined,
  state: AdminPendingState
): Promise<void> {
  if (!kv) return;
  await kv.put(KV_KEY_PENDING_INPUT, JSON.stringify(state), {
    expirationTtl: PENDING_TTL_SECONDS,
  });
}

async function clearPendingState(kv: KVNamespace | undefined): Promise<void> {
  if (!kv) return;
  await kv.delete(KV_KEY_PENDING_INPUT);
}

async function getPendingState(
  kv: KVNamespace | undefined
): Promise<AdminPendingState | null> {
  if (!kv) return null;
  const raw = await kv.get(KV_KEY_PENDING_INPUT);
  if (!raw) return null;
  if (raw === 'setgemini') return { action: 'setgemini' };
  try {
    const parsed = JSON.parse(raw) as Partial<AdminPendingState>;
    if (parsed && typeof parsed.action === 'string') {
      return parsed as AdminPendingState;
    }
    return null;
  } catch {
    return null;
  }
}

function isValidApiKeyFormat(candidate: string): boolean {
  return (
    !candidate.startsWith('/') &&
    /^[A-Za-z0-9_.\-=+/:]{20,256}$/.test(candidate)
  );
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

function buildOsSelectionView(
  name: string,
  existingPlatforms: PlatformToolLink[] = []
): {
  text: string;
  replyMarkup: InlineKeyboardMarkup;
} {
  const existingSet = new Set(existingPlatforms.map((p) => p.os));
  const labelFor = (os: ToolOs) =>
    existingSet.has(os) ? `${formatOsBadge(os)} (已添)` : formatOsBadge(os);

  const rows: InlineButton[][] = [
    [
      { text: labelFor('Windows'), callback_data: 'tool:add_os:Windows' },
      { text: labelFor('macOS'), callback_data: 'tool:add_os:macOS' },
    ],
    [
      { text: labelFor('Linux'), callback_data: 'tool:add_os:Linux' },
      { text: labelFor('Android'), callback_data: 'tool:add_os:Android' },
    ],
    [{ text: labelFor('通用'), callback_data: 'tool:add_os:通用' }],
  ];

  if (existingPlatforms.length > 0) {
    rows.push([
      { text: '✅ 选完系统，跳过备注并保存', callback_data: 'tool:add_skip_desc' },
    ]);
  }
  rows.push([{ text: '❌ 取消添加', callback_data: 'tool:list' }]);

  const configuredText =
    existingPlatforms.length > 0
      ? [
          '',
          '已配置的下载链接：',
          ...existingPlatforms.map(
            (p) => `• ${formatOsBadge(p.os)}：${truncateLabel(p.url, 50)}`
          ),
        ]
      : [];

  return {
    text: [
      `【添加工具包 · 第 2/4 步：选择适用系统】`,
      `工具名称：${name}`,
      ...configuredText,
      '',
      '请点击下方按钮选择该下载链接对应的操作系统：',
    ].join('\n'),
    replyMarkup: { inline_keyboard: rows },
  };
}

function buildToolListView(items: ToolDownloadItem[]): {
  text: string;
  replyMarkup: InlineKeyboardMarkup;
} {
  const rows: InlineButton[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    const row: InlineButton[] = [
      {
        text: `✏️ ${i + 1}. ${truncateLabel(items[i].name, 12)}`,
        callback_data: `tool:item:${items[i].id}`,
      },
    ];
    if (items[i + 1]) {
      row.push({
        text: `✏️ ${i + 2}. ${truncateLabel(items[i + 1].name, 12)}`,
        callback_data: `tool:item:${items[i + 1].id}`,
      });
    }
    rows.push(row);
  }

  rows.push([
    { text: '➕ 添加新工具包', callback_data: 'tool:add_start' },
    { text: '🔄 刷新列表', callback_data: 'tool:list' },
  ]);
  rows.push([
    { text: '♻️ 恢复默认', callback_data: 'tool:reset_confirm' },
    { text: '🗑️ 清空列表', callback_data: 'tool:clear_confirm' },
  ]);
  rows.push([{ text: '« 返回主面板', callback_data: 'menu:home' }]);

  if (items.length === 0) {
    return {
      text: [
        '【工具下载链接管理】',
        '',
        '当前工具列表为空，网站「工具下载」板块暂无工具卡片。',
        '点击下方「➕ 添加新工具包」或「♻️ 恢复默认」即可立即添加。',
      ].join('\n'),
      replyMarkup: { inline_keyboard: rows },
    };
  }

  const lines: string[] = [
    `【工具下载链接管理（共 ${items.length} 项）】`,
    '点击下方对应序号按钮即可直接编辑名称、系统链接、备注或删除：',
    '',
  ];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const osSummary =
      item.platforms && item.platforms.length > 0
        ? `[${item.platforms.map((p) => p.os).join(' / ')}]`
        : '[通用]';
    const block = [
      `${i + 1}. ${item.name} ${osSummary}`,
      `   🔗 ${truncateLabel(item.url || item.platforms?.[0]?.url || '', 60)}`,
      item.description ? `   📝 ${truncateLabel(item.description, 45)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    if (lines.join('\n').length + block.length > 3400) {
      lines.push(`… 其余 ${items.length - i} 项请点击下方对应按钮查看与编辑`);
      break;
    }
    lines.push(block);
  }

  return {
    text: lines.join('\n'),
    replyMarkup: { inline_keyboard: rows },
  };
}

function buildToolDetailView(
  item: ToolDownloadItem,
  index: number,
  notice?: string
): {
  text: string;
  replyMarkup: InlineKeyboardMarkup;
} {
  const displayUrl =
    item.platforms && item.platforms.length > 0
      ? item.platforms.map((p) => `\n   • ${formatOsBadge(p.os)}：${p.url}`).join('')
      : item.url || '无';
  const lines = [
    notice ? `✅ ${notice}\n` : '',
    `【工具详情 · 第 ${index + 1} 项】`,
    '',
    `名称：${item.name}`,
    `下载链接：${displayUrl}`,
    `备注：${item.description || '无'}`,
    `更新时间：${item.updatedAt}`,
    '',
    '点击下方按钮可直接修改对应字段（支持按系统分平台管理）：',
  ].filter((line, idx) => !(idx === 0 && line === ''));

  return {
    text: lines.join('\n'),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: '✏️ 修改名称', callback_data: `tool:edit_name:${item.id}` },
          { text: '🔗 管理/修改系统链接', callback_data: `tool:edit_os_menu:${item.id}` },
        ],
        [
          { text: '📝 修改备注', callback_data: `tool:edit_desc:${item.id}` },
          { text: '🧹 清空备注', callback_data: `tool:clear_desc:${item.id}` },
        ],
        [{ text: '🗑️ 删除此工具', callback_data: `tool:del_confirm:${item.id}` }],
        [
          { text: '« 返回工具列表', callback_data: 'tool:list' },
          { text: '« 返回主面板', callback_data: 'menu:home' },
        ],
      ],
    },
  };
}

function buildToolOsManageView(
  item: ToolDownloadItem,
  notice?: string
): {
  text: string;
  replyMarkup: InlineKeyboardMarkup;
} {
  const existingPlatforms: PlatformToolLink[] =
    item.platforms && item.platforms.length > 0
      ? item.platforms
      : item.url
        ? [{ os: '通用', url: item.url }]
        : [];
  const existingMap = new Map(existingPlatforms.map((p) => [p.os, p.url]));

  const rows: InlineButton[][] = [
    [
      {
        text: existingMap.has('Windows') ? '💻 更新 Windows' : '💻 添加 Windows',
        callback_data: `tool:edit_os_pick:${item.id}:Windows`,
      },
      {
        text: existingMap.has('macOS') ? '🍎 更新 macOS' : '🍎 添加 macOS',
        callback_data: `tool:edit_os_pick:${item.id}:macOS`,
      },
    ],
    [
      {
        text: existingMap.has('Linux') ? '🐧 更新 Linux' : '🐧 添加 Linux',
        callback_data: `tool:edit_os_pick:${item.id}:Linux`,
      },
      {
        text: existingMap.has('Android') ? '🤖 更新 Android' : '🤖 添加 Android',
        callback_data: `tool:edit_os_pick:${item.id}:Android`,
      },
    ],
    [
      {
        text: existingMap.has('通用') ? '🌐 更新通用链接' : '🌐 添加通用链接',
        callback_data: `tool:edit_os_pick:${item.id}:通用`,
      },
    ],
  ];

  if (existingPlatforms.length > 1) {
    for (let i = 0; i < existingPlatforms.length; i += 2) {
      const delRow: InlineButton[] = [
        {
          text: `🗑️ 移除 ${existingPlatforms[i].os}`,
          callback_data: `tool:del_os:${item.id}:${existingPlatforms[i].os}`,
        },
      ];
      if (existingPlatforms[i + 1]) {
        delRow.push({
          text: `🗑️ 移除 ${existingPlatforms[i + 1].os}`,
          callback_data: `tool:del_os:${item.id}:${existingPlatforms[i + 1].os}`,
        });
      }
      rows.push(delRow);
    }
  }

  rows.push([
    { text: '« 返回工具详情', callback_data: `tool:item:${item.id}` },
    { text: '« 返回列表', callback_data: 'tool:list' },
  ]);

  const currentLines =
    existingPlatforms.length > 0
      ? existingPlatforms.map((p) => `• ${formatOsBadge(p.os)}：${p.url}`)
      : ['暂无链接'];

  return {
    text: [
      notice ? `✅ ${notice}\n` : '',
      `【管理系统下载链接 · ${item.name}】`,
      '',
      '当前已配置的链接：',
      ...currentLines,
      '',
      '点击下方对应系统按钮即可添加或修改该系统的专属下载链接：',
    ]
      .filter((line, idx) => !(idx === 0 && line === ''))
      .join('\n'),
    replyMarkup: { inline_keyboard: rows },
  };
}

async function buildAiPanelView(
  env: PagesEnv,
  banner?: string
): Promise<{
  text: string;
  replyMarkup: InlineKeyboardMarkup;
}> {
  const kv = getKvBinding(env);
  const { apiKey, source } = await getStoredGeminiKey(env);
  const mode = await getAiRoutingMode(env);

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
        lastEventLine = `最近一次回复：${label}${
          ev.fallbackUsed
            ? `（自动容灾切换：${ev.reason ?? '主通道异常'}）`
            : ''
        } @ ${ev.timestamp}`;
      }
    } catch {
      // Ignore malformed metadata
    }
  }

  const lines = [
    banner ? `${banner}\n` : '',
    '【AI 容灾与系统运行面板】',
    '',
    `Workers AI 绑定：${env.AI ? '已绑定' : '未绑定'}`,
    `KV 存储绑定：${kv ? '已绑定（SETTINGS_KV）' : '未绑定'}`,
    `备用 Gemini Key：${
      apiKey
        ? `已配置（${maskApiKey(apiKey)}，来源：${source === 'kv' ? 'KV' : '环境变量'}）`
        : '未配置'
    }`,
    metaLine,
    `AI 调度模式：${
      mode === 'gemini_first'
        ? 'Gemini 优先（失败回退 Workers AI）'
        : '自动容灾（优先 Workers AI，超额切 Gemini）'
    }`,
    lastEventLine,
  ].filter((line, idx) => !(idx === 0 && line === ''));

  return {
    text: lines.join('\n'),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: '🔑 设置/更换 Gemini Key', callback_data: 'ai:setgemini' },
          { text: '🧪 测试连通性', callback_data: 'ai:testgemini' },
        ],
        [
          {
            text:
              mode === 'gemini_first'
                ? '🔄 切回自动模式 (Workers AI 优先)'
                : '🔄 切为 Gemini 优先模式',
            callback_data: 'ai:togglemode',
          },
        ],
        [
          { text: '🗑️ 清除 Gemini Key', callback_data: 'ai:delgemini_confirm' },
          { text: '🔄 刷新状态', callback_data: 'ai:panel' },
        ],
        [{ text: '« 返回主面板', callback_data: 'menu:home' }],
      ],
    },
  };
}

async function appendAdminReplyToBooking(params: {
  env: PagesEnv;
  botToken: string;
  adminChatId: string;
  bookingId: string;
  replyText: string;
  replyMarkup?: InlineKeyboardMarkup;
}): Promise<boolean> {
  const { env, botToken, adminChatId, bookingId, replyText, replyMarkup } = params;
  const kv = getKvBinding(env);
  if (!kv) {
    await sendAdminMessage(
      botToken,
      adminChatId,
      '未检测到 KV 绑定（SETTINGS_KV），无法将回复同步给客户网页进度页。'
    );
    return false;
  }

  const record = await getBookingRecord(env, bookingId);
  if (!record) {
    await sendAdminMessage(
      botToken,
      adminChatId,
      `未在 KV 中找到预约单 ${bookingId}（可能已过期或为旧版本提交）。`
    );
    return false;
  }

  const cleanText = replyText.trim().slice(0, 800);
  if (!cleanText) {
    await sendAdminMessage(botToken, adminChatId, '回复内容不能为空。');
    return false;
  }

  const now = nowUtcString();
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
    `✅ 已将回复同步至预约单 ${bookingId}，客户可在网页「预约进度与回复」中实时查看。`,
    replyMarkup
  );
  return true;
}

async function saveGeminiKeyFlow(params: {
  rawKey: string;
  botToken: string;
  adminChatId: string;
  messageId?: number;
  updatedBy: string;
  kv: KVNamespace | undefined;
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
      'Key 格式无效（应为 20-256 位非空格 ASCII 密钥字符，例如 AIza... 或 AQ....）。请重新发送正确的 Key，或点击取消：',
      {
        inline_keyboard: [[{ text: '❌ 取消操作', callback_data: 'ai:panel' }]],
      }
    );
    return;
  }

  await tryDeleteMessage(botToken, adminChatId, messageId);

  const maskedKey = maskApiKey(trimmed);
  const meta: GeminiKeyMeta = {
    maskedKey,
    updatedAt: nowUtcString(),
    updatedBy,
  };

  await kv.put(KV_KEY_GEMINI_API_KEY, trimmed);
  await kv.put(KV_KEY_GEMINI_META, JSON.stringify(meta));
  await clearPendingState(kv);

  const testResult = await testGeminiKey(trimmed);

  await sendAdminMessage(
    botToken,
    adminChatId,
    [
      `✅ 已保存备用 Gemini API Key 至 Cloudflare KV：${maskedKey}`,
      `连通性检测：${testResult.ok ? '通过' : `异常（${testResult.message}）`}`,
      '当 Workers AI 免费额度不足或出现异常时，系统将自动切换为 Gemini 备用通道回复客户。',
    ].join('\n'),
    {
      inline_keyboard: [
        [
          { text: '🤖 打开 AI 面板', callback_data: 'ai:panel' },
          { text: '« 返回主面板', callback_data: 'menu:home' },
        ],
      ],
    }
  );
}

async function createAndShowNewTool(params: {
  env: PagesEnv;
  kv: KVNamespace;
  botToken: string;
  adminChatId: string;
  name: string;
  platforms: PlatformToolLink[];
  description: string;
  editMessageId?: number;
}): Promise<void> {
  const { env, kv, botToken, adminChatId, name, platforms, description, editMessageId } =
    params;
  const items = await getToolDownloads(env);
  if (items.length >= 50) {
    await clearPendingState(kv);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      '工具列表已达上限（50 项），请先删除旧条目后再添加。',
      {
        inline_keyboard: [[{ text: '« 返回工具列表', callback_data: 'tool:list' }]],
      },
      editMessageId
    );
    return;
  }

  const normalizedPlatforms = platforms.map((p) => ({
    os: p.os,
    url: p.url.trim().slice(0, 500),
  }));

  const newItem: ToolDownloadItem = {
    id: crypto.randomUUID().slice(0, 8),
    name: name.trim().slice(0, 80),
    platforms: normalizedPlatforms,
    description: description.trim().slice(0, 160) || undefined,
    updatedAt: nowUtcString(),
  };

  const nextItems = [...items, newItem];
  await saveToolDownloads(env, nextItems);
  await clearPendingState(kv);

  const detail = buildToolDetailView(
    newItem,
    nextItems.length - 1,
    `已新增工具包（共 ${nextItems.length} 项），网站已实时同步！`
  );
  await sendOrEditPanel(
    botToken,
    adminChatId,
    detail.text,
    detail.replyMarkup,
    editMessageId
  );
}

async function handlePendingTextInput(params: {
  pending: AdminPendingState;
  text: string;
  env: PagesEnv;
  kv: KVNamespace;
  botToken: string;
  adminChatId: string;
  messageId?: number;
  adminHandle: string;
}): Promise<void> {
  const { pending, text, env, kv, botToken, adminChatId, messageId, adminHandle } =
    params;

  if (pending.action === 'setgemini') {
    await saveGeminiKeyFlow({
      rawKey: text,
      botToken,
      adminChatId,
      messageId,
      updatedBy: adminHandle,
      kv,
    });
    return;
  }

  if (pending.action === 'booking_reply') {
    await clearPendingState(kv);
    await appendAdminReplyToBooking({
      env,
      botToken,
      adminChatId,
      bookingId: pending.bookingId,
      replyText: text,
      replyMarkup: {
        inline_keyboard: [
          [
            {
              text: '💬 继续回复此客户',
              callback_data: `booking:reply:${pending.bookingId}`,
            },
            { text: '« 返回主面板', callback_data: 'menu:home' },
          ],
        ],
      },
    });
    return;
  }

  if (pending.action === 'tool_add_name') {
    const cleanName = text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
    if (!cleanName) {
      await sendAdminMessage(
        botToken,
        adminChatId,
        '工具名称不能为空，请重新发送名称：',
        {
          inline_keyboard: [[{ text: '❌ 取消添加', callback_data: 'tool:list' }]],
        }
      );
      return;
    }
    await setPendingState(kv, {
      action: 'tool_add_os',
      name: cleanName,
      platforms: [],
    });
    const osView = buildOsSelectionView(cleanName, []);
    await sendAdminMessage(
      botToken,
      adminChatId,
      osView.text,
      osView.replyMarkup
    );
    return;
  }

  if (pending.action === 'tool_add_os') {
    const osView = buildOsSelectionView(pending.name, pending.platforms ?? []);
    await sendAdminMessage(
      botToken,
      adminChatId,
      `请先点击下方按钮选择操作系统：\n\n${osView.text}`,
      osView.replyMarkup
    );
    return;
  }

  if (pending.action === 'tool_add_url') {
    const cleanUrl = text.trim().slice(0, 500);
    if (!isSafeHttpUrl(cleanUrl)) {
      await sendAdminMessage(
        botToken,
        adminChatId,
        `链接格式无效，必须以 http:// 或 https:// 开头。请重新发送「${formatOsBadge(pending.os)}」的下载链接：`,
        {
          inline_keyboard: [
            [{ text: '« 重新选择系统', callback_data: 'tool:add_more_os' }],
            [{ text: '❌ 取消添加', callback_data: 'tool:list' }],
          ],
        }
      );
      return;
    }

    const prevPlatforms = (pending.platforms ?? []).filter((p) => p.os !== pending.os);
    const nextPlatforms: PlatformToolLink[] = [
      ...prevPlatforms,
      { os: pending.os, url: cleanUrl },
    ];

    await setPendingState(kv, {
      action: 'tool_add_desc',
      name: pending.name,
      platforms: nextPlatforms,
    });
    await sendAdminMessage(
      botToken,
      adminChatId,
      [
        '【添加工具包 · 第 4/4 步】',
        `名称：${pending.name}`,
        '已添加的下载链接：',
        ...nextPlatforms.map((p) => `• ${formatOsBadge(p.os)}：${p.url}`),
        '',
        '如需继续为该工具添加其他系统版本，请点击「➕ 继续添加其他系统链接」；否则请直接发送「简短备注说明」完成保存，或点击跳过备注：',
      ].join('\n'),
      {
        inline_keyboard: [
          [{ text: '➕ 继续添加其他系统链接', callback_data: 'tool:add_more_os' }],
          [{ text: '⏭️ 跳过备注并立即保存', callback_data: 'tool:add_skip_desc' }],
          [{ text: '❌ 取消添加', callback_data: 'tool:list' }],
        ],
      }
    );
    return;
  }

  if (pending.action === 'tool_add_desc') {
    const cleanDesc = text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160);
    await createAndShowNewTool({
      env,
      kv,
      botToken,
      adminChatId,
      name: pending.name,
      platforms: pending.platforms,
      description: cleanDesc,
    });
    return;
  }

  if (
    pending.action === 'tool_edit_name' ||
    pending.action === 'tool_edit_url' ||
    pending.action === 'tool_edit_desc'
  ) {
    const items = await getToolDownloads(env);
    const idx = items.findIndex((item) => item.id === pending.toolId);
    if (idx === -1) {
      await clearPendingState(kv);
      const listView = buildToolListView(items);
      await sendAdminMessage(
        botToken,
        adminChatId,
        `未找到该工具包（可能已被删除）。\n\n${listView.text}`,
        listView.replyMarkup
      );
      return;
    }

    const target = items[idx];
    let notice = '';

    if (pending.action === 'tool_edit_name') {
      const cleanName = text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
      if (!cleanName) {
        await sendAdminMessage(botToken, adminChatId, '工具名称不能为空，请重新发送：', {
          inline_keyboard: [
            [{ text: '❌ 取消修改', callback_data: `tool:item:${target.id}` }],
          ],
        });
        return;
      }
      target.name = cleanName;
      notice = '工具名称已更新';
    } else if (pending.action === 'tool_edit_url') {
      const cleanUrl = text.trim().slice(0, 500);
      const targetOs: ToolOs = pending.os ?? '通用';
      if (!isSafeHttpUrl(cleanUrl)) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          `链接格式无效，必须以 http:// 或 https:// 开头。请重新发送「${formatOsBadge(targetOs)}」的下载链接：`,
          {
            inline_keyboard: [
              [{ text: '❌ 取消修改', callback_data: `tool:edit_os_menu:${target.id}` }],
            ],
          }
        );
        return;
      }

      const existingPlatforms: PlatformToolLink[] =
        target.platforms && target.platforms.length > 0
          ? target.platforms
          : target.url
            ? [{ os: '通用', url: target.url }]
            : [];
      const updatedPlatforms = existingPlatforms.filter((p) => p.os !== targetOs);
      updatedPlatforms.push({ os: targetOs, url: cleanUrl });
      target.platforms = updatedPlatforms;
      delete target.url;
      notice = `${formatOsBadge(targetOs)} 下载链接已更新`;
    } else {
      const cleanDesc = text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160);
      target.description = cleanDesc || undefined;
      notice = '工具备注已更新';
    }

    target.updatedAt = nowUtcString();
    items[idx] = target;
    await saveToolDownloads(env, items);
    await clearPendingState(kv);

    const detail = buildToolDetailView(target, idx, `${notice}，网站已实时同步`);
    await sendAdminMessage(botToken, adminChatId, detail.text, detail.replyMarkup);
  }
}

async function handleCallbackQuery(
  context: Parameters<PagesFunction>[0],
  update: TelegramUpdate,
  botToken: string,
  adminChatId: string
): Promise<Response> {
  const cq = update.callback_query!;
  const senderId = String(cq.from?.id ?? '');
  const chatId = String(cq.message?.chat?.id ?? '');

  if (senderId !== adminChatId && chatId !== adminChatId) {
    await answerCallback(botToken, cq.id, '仅限指定 Telegram 管理员操作。', true);
    return Response.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const data = cq.data ?? '';
  const kv = getKvBinding(context.env);
  const editMsgId = cq.message?.message_id;

  // Navigation & cancel actions
  if (data === 'menu:home') {
    await clearPendingState(kv);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      buildHomeText(),
      buildHomeMarkup(),
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data === 'action:cancel') {
    await clearPendingState(kv);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      '已取消当前输入操作。',
      {
        inline_keyboard: [
          [
            { text: '📦 工具下载管理', callback_data: 'tool:list' },
            { text: '🤖 AI 面板', callback_data: 'ai:panel' },
          ],
          [{ text: '« 返回主面板', callback_data: 'menu:home' }],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id, '已取消');
    return Response.json({ ok: true });
  }

  // Tool management callbacks
  if (data === 'tool:list') {
    await clearPendingState(kv);
    const items = await getToolDownloads(context.env);
    const listView = buildToolListView(items);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      listView.text,
      listView.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:item:')) {
    await clearPendingState(kv);
    const toolId = data.slice('tool:item:'.length);
    const items = await getToolDownloads(context.env);
    const idx = items.findIndex((item) => item.id === toolId);
    if (idx === -1) {
      const listView = buildToolListView(items);
      await sendOrEditPanel(
        botToken,
        adminChatId,
        listView.text,
        listView.replyMarkup,
        editMsgId
      );
      await answerCallback(botToken, cq.id, '该工具包已不存在，已刷新列表。');
      return Response.json({ ok: true });
    }
    const detail = buildToolDetailView(items[idx], idx);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      detail.text,
      detail.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data === 'tool:add_start') {
    if (!kv) {
      await answerCallback(
        botToken,
        cq.id,
        '未检测到 KV 绑定（SETTINGS_KV），无法添加工具。',
        true
      );
      return Response.json({ ok: true });
    }
    await setPendingState(kv, { action: 'tool_add_name' });
    await sendOrEditPanel(
      botToken,
      adminChatId,
      [
        '【添加工具包 · 第 1/4 步】',
        '',
        '请直接发送新工具包的「名称」（例如：Magisk v28.1），无需输入任何指令前缀：',
      ].join('\n'),
      {
        inline_keyboard: [[{ text: '❌ 取消添加', callback_data: 'tool:list' }]],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:add_os:')) {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const pending = await getPendingState(kv);
    if (!pending || pending.action !== 'tool_add_os') {
      await answerCallback(
        botToken,
        cq.id,
        '当前新增流程已过期或已取消，请重新点击添加。',
        true
      );
      return Response.json({ ok: true });
    }
    const selectedOs = normalizeToolOs(data.slice('tool:add_os:'.length));
    if (!selectedOs) {
      await answerCallback(botToken, cq.id, '系统类型无效', true);
      return Response.json({ ok: true });
    }
    await setPendingState(kv, {
      action: 'tool_add_url',
      name: pending.name,
      os: selectedOs,
      platforms: pending.platforms ?? [],
    });
    await sendOrEditPanel(
      botToken,
      adminChatId,
      [
        '【添加工具包 · 第 3/4 步】',
        `名称：${pending.name}`,
        `已选系统：${formatOsBadge(selectedOs)}`,
        '',
        `请直接发送「${formatOsBadge(selectedOs)}」对应的下载链接（必须以 http:// 或 https:// 开头）：`,
      ].join('\n'),
      {
        inline_keyboard: [
          [{ text: '« 重新选择系统', callback_data: 'tool:add_more_os' }],
          [{ text: '❌ 取消添加', callback_data: 'tool:list' }],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id, `已选择 ${selectedOs}`);
    return Response.json({ ok: true });
  }

  if (data === 'tool:add_more_os') {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const pending = await getPendingState(kv);
    if (
      !pending ||
      (pending.action !== 'tool_add_desc' &&
        pending.action !== 'tool_add_url' &&
        pending.action !== 'tool_add_os')
    ) {
      await answerCallback(
        botToken,
        cq.id,
        '当前新增流程已过期或已取消，请重新点击添加。',
        true
      );
      return Response.json({ ok: true });
    }
    const platforms = pending.platforms ?? [];
    await setPendingState(kv, {
      action: 'tool_add_os',
      name: pending.name,
      platforms,
    });
    const osView = buildOsSelectionView(pending.name, platforms);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      osView.text,
      osView.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data === 'tool:add_skip_desc') {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const pending = await getPendingState(kv);
    if (
      !pending ||
      (pending.action !== 'tool_add_desc' && pending.action !== 'tool_add_os')
    ) {
      await answerCallback(
        botToken,
        cq.id,
        '当前新增流程已过期或已取消，请重新点击添加。',
        true
      );
      return Response.json({ ok: true });
    }
    const platforms = pending.platforms ?? [];
    if (platforms.length === 0) {
      await answerCallback(botToken, cq.id, '请至少先添加一个系统的下载链接。', true);
      return Response.json({ ok: true });
    }
    await createAndShowNewTool({
      env: context.env,
      kv,
      botToken,
      adminChatId,
      name: pending.name,
      platforms,
      description: '',
      editMessageId: editMsgId,
    });
    await answerCallback(botToken, cq.id, '已保存工具包');
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:edit_os_menu:')) {
    await clearPendingState(kv);
    const toolId = data.slice('tool:edit_os_menu:'.length);
    const items = await getToolDownloads(context.env);
    const target = items.find((item) => item.id === toolId);
    if (!target) {
      await answerCallback(botToken, cq.id, '未找到该工具包，请刷新列表。', true);
      return Response.json({ ok: true });
    }
    const osManage = buildToolOsManageView(target);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      osManage.text,
      osManage.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:edit_os_pick:')) {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const rest = data.slice('tool:edit_os_pick:'.length);
    const lastColon = rest.lastIndexOf(':');
    const toolId = lastColon > 0 ? rest.slice(0, lastColon) : '';
    const osRaw = lastColon > 0 ? rest.slice(lastColon + 1) : '';
    const selectedOs = normalizeToolOs(osRaw);

    const items = await getToolDownloads(context.env);
    const target = items.find((item) => item.id === toolId);
    if (!target || !selectedOs) {
      await answerCallback(botToken, cq.id, '参数无效或工具不存在。', true);
      return Response.json({ ok: true });
    }

    const currentUrl =
      target.platforms?.find((p) => p.os === selectedOs)?.url ||
      (selectedOs === '通用' ? target.url : undefined) ||
      '暂无';

    await setPendingState(kv, {
      action: 'tool_edit_url',
      toolId: target.id,
      os: selectedOs,
    });
    await sendOrEditPanel(
      botToken,
      adminChatId,
      [
        `【设置系统下载链接 · ${formatOsBadge(selectedOs)}】`,
        `工具：${target.name}`,
        `当前链接：${currentUrl}`,
        '',
        `请直接发送「${formatOsBadge(selectedOs)}」的新下载链接（需以 http:// 或 https:// 开头）：`,
      ].join('\n'),
      {
        inline_keyboard: [
          [{ text: '❌ 取消并返回', callback_data: `tool:edit_os_menu:${target.id}` }],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:del_os:')) {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const rest = data.slice('tool:del_os:'.length);
    const lastColon = rest.lastIndexOf(':');
    const toolId = lastColon > 0 ? rest.slice(0, lastColon) : '';
    const osRaw = lastColon > 0 ? rest.slice(lastColon + 1) : '';
    const targetOs = normalizeToolOs(osRaw);

    const items = await getToolDownloads(context.env);
    const idx = items.findIndex((item) => item.id === toolId);
    if (idx === -1 || !targetOs) {
      await answerCallback(botToken, cq.id, '工具或系统不存在。', true);
      return Response.json({ ok: true });
    }

    const target = items[idx];
    const currentPlatforms = target.platforms ?? [];
    if (currentPlatforms.length <= 1) {
      await answerCallback(botToken, cq.id, '至少保留一个系统链接，如需删除整个工具请点「删除此工具」。', true);
      return Response.json({ ok: true });
    }

    target.platforms = currentPlatforms.filter((p) => p.os !== targetOs);
    target.updatedAt = nowUtcString();
    items[idx] = target;
    await saveToolDownloads(context.env, items);

    const osManage = buildToolOsManageView(target, `已移除 ${targetOs} 链接，网站已实时同步`);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      osManage.text,
      osManage.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, `已移除 ${targetOs}`);
    return Response.json({ ok: true });
  }

  if (
    data.startsWith('tool:edit_name:') ||
    data.startsWith('tool:edit_url:') ||
    data.startsWith('tool:edit_desc:')
  ) {
    if (!kv) {
      await answerCallback(
        botToken,
        cq.id,
        '未检测到 KV 绑定（SETTINGS_KV），无法保存修改。',
        true
      );
      return Response.json({ ok: true });
    }
    const parts = data.split(':');
    const field = parts[1];
    const toolId = parts.slice(2).join(':');
    const items = await getToolDownloads(context.env);
    const target = items.find((item) => item.id === toolId);
    if (!target) {
      await answerCallback(botToken, cq.id, '未找到该工具包，请刷新列表。', true);
      return Response.json({ ok: true });
    }

    if (field === 'edit_url') {
      const osManage = buildToolOsManageView(target);
      await sendOrEditPanel(
        botToken,
        adminChatId,
        osManage.text,
        osManage.replyMarkup,
        editMsgId
      );
      await answerCallback(botToken, cq.id);
      return Response.json({ ok: true });
    }

    const actionMap: Record<
      string,
      {
        pendingAction: 'tool_edit_name' | 'tool_edit_desc';
        label: string;
        current: string;
        hint: string;
      }
    > = {
      edit_name: {
        pendingAction: 'tool_edit_name',
        label: '新名称',
        current: target.name,
        hint: '请直接发送新的工具名称（无需输入指令前缀）：',
      },
      edit_desc: {
        pendingAction: 'tool_edit_desc',
        label: '新备注说明',
        current: target.description || '无',
        hint: '请直接发送新的简短备注说明（无需指令前缀）：',
      },
    };

    const meta = actionMap[field];
    if (!meta) {
      await answerCallback(botToken, cq.id);
      return Response.json({ ok: true });
    }

    await setPendingState(kv, {
      action: meta.pendingAction,
      toolId: target.id,
    });
    await sendOrEditPanel(
      botToken,
      adminChatId,
      [
        `【修改工具${meta.label}】`,
        `工具：${target.name}`,
        `当前值：${meta.current}`,
        '',
        meta.hint,
      ].join('\n'),
      {
        inline_keyboard: [
          [{ text: '❌ 取消并返回工具详情', callback_data: `tool:item:${target.id}` }],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:clear_desc:')) {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const toolId = data.slice('tool:clear_desc:'.length);
    const items = await getToolDownloads(context.env);
    const idx = items.findIndex((item) => item.id === toolId);
    if (idx === -1) {
      await answerCallback(botToken, cq.id, '工具包不存在。', true);
      return Response.json({ ok: true });
    }
    items[idx] = {
      ...items[idx],
      description: undefined,
      updatedAt: nowUtcString(),
    };
    await saveToolDownloads(context.env, items);
    const detail = buildToolDetailView(items[idx], idx, '已清空备注说明');
    await sendOrEditPanel(
      botToken,
      adminChatId,
      detail.text,
      detail.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, '已清空备注');
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:del_confirm:')) {
    const toolId = data.slice('tool:del_confirm:'.length);
    const items = await getToolDownloads(context.env);
    const target = items.find((item) => item.id === toolId);
    if (!target) {
      await answerCallback(botToken, cq.id, '该工具包已不存在。', true);
      return Response.json({ ok: true });
    }
    await sendOrEditPanel(
      botToken,
      adminChatId,
      [
        '【确认删除工具包？】',
        '',
        `名称：${target.name}`,
        `链接：${target.url || target.platforms?.[0]?.url || '多平台链接'}`,
        '',
        '删除后网站「工具下载」板块将不再显示该项。',
      ].join('\n'),
      {
        inline_keyboard: [
          [
            { text: '✅ 确认删除', callback_data: `tool:del_exec:${target.id}` },
            { text: '❌ 取消', callback_data: `tool:item:${target.id}` },
          ],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data.startsWith('tool:del_exec:')) {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const toolId = data.slice('tool:del_exec:'.length);
    const items = await getToolDownloads(context.env);
    const idx = items.findIndex((item) => item.id === toolId);
    if (idx === -1) {
      const listView = buildToolListView(items);
      await sendOrEditPanel(
        botToken,
        adminChatId,
        listView.text,
        listView.replyMarkup,
        editMsgId
      );
      await answerCallback(botToken, cq.id, '工具包已被删除。');
      return Response.json({ ok: true });
    }
    const [removed] = items.splice(idx, 1);
    await saveToolDownloads(context.env, items);
    const listView = buildToolListView(items);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      `🗑️ 已删除「${removed.name}」\n\n${listView.text}`,
      listView.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, `已删除 ${removed.name}`);
    return Response.json({ ok: true });
  }

  if (data === 'tool:clear_confirm') {
    await sendOrEditPanel(
      botToken,
      adminChatId,
      '⚠️ 确定要清空所有工具下载链接吗？清空后前端「工具下载」将显示为空列表。',
      {
        inline_keyboard: [
          [
            { text: '✅ 确认清空全部', callback_data: 'tool:clear_exec' },
            { text: '❌ 取消', callback_data: 'tool:list' },
          ],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data === 'tool:clear_exec') {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    await saveToolDownloads(context.env, []);
    const listView = buildToolListView([]);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      `✅ 已清空全部工具包。\n\n${listView.text}`,
      listView.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, '已清空列表');
    return Response.json({ ok: true });
  }

  if (data === 'tool:reset_confirm') {
    await sendOrEditPanel(
      botToken,
      adminChatId,
      `♻️ 确定要恢复默认推荐工具列表（共 ${DEFAULT_TOOL_DOWNLOADS.length} 项）吗？这会覆盖当前的自定义工具配置。`,
      {
        inline_keyboard: [
          [
            { text: '✅ 确认恢复默认', callback_data: 'tool:reset_exec' },
            { text: '❌ 取消', callback_data: 'tool:list' },
          ],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data === 'tool:reset_exec') {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    await kv.delete(KV_KEY_TOOLS);
    const listView = buildToolListView(DEFAULT_TOOL_DOWNLOADS);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      `♻️ 已恢复默认推荐工具列表。\n\n${listView.text}`,
      listView.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, '已恢复默认列表');
    return Response.json({ ok: true });
  }

  // AI Panel callbacks
  if (data === 'ai:panel' || data === 'ai:status') {
    await clearPendingState(kv);
    const view = await buildAiPanelView(context.env);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      view.text,
      view.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, data === 'ai:status' ? '状态已刷新' : undefined);
    return Response.json({ ok: true });
  }

  if (data === 'ai:setgemini') {
    if (!kv) {
      await answerCallback(
        botToken,
        cq.id,
        '未绑定 KV（SETTINGS_KV），请先在 Cloudflare 绑定后再设置。',
        true
      );
      return Response.json({ ok: true });
    }
    await setPendingState(kv, { action: 'setgemini' });
    await sendOrEditPanel(
      botToken,
      adminChatId,
      [
        '【设置备用 Gemini API Key】',
        '',
        '请直接发送您的 Gemini API Key（无需任何前缀，10 分钟内有效）。',
        'Bot 收到后会自动尝试撤回原消息并测试连通性：',
      ].join('\n'),
      {
        inline_keyboard: [[{ text: '❌ 取消并返回 AI 面板', callback_data: 'ai:panel' }]],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data === 'ai:testgemini') {
    const { apiKey, source } = await getStoredGeminiKey(context.env);
    if (!apiKey) {
      const view = await buildAiPanelView(
        context.env,
        '⚠️ 尚未配置 Gemini API Key，请先点击「🔑 设置/更换 Gemini Key」。'
      );
      await sendOrEditPanel(
        botToken,
        adminChatId,
        view.text,
        view.replyMarkup,
        editMsgId
      );
      await answerCallback(botToken, cq.id, '未配置 Gemini Key');
      return Response.json({ ok: true });
    }
    const res = await testGeminiKey(apiKey);
    const banner = `🧪 连通性检测（${source === 'kv' ? 'KV' : '环境变量'} · ${maskApiKey(
      apiKey
    )}）：${res.ok ? '通过 ✅' : `失败 ❌（${res.message}）`}`;
    const view = await buildAiPanelView(context.env, banner);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      view.text,
      view.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, res.ok ? 'Gemini Key 检测通过' : '检测异常');
    return Response.json({ ok: true });
  }

  if (data === 'ai:togglemode') {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    const current = await getAiRoutingMode(context.env);
    const nextMode = current === 'gemini_first' ? 'auto' : 'gemini_first';
    await kv.put(KV_KEY_AI_MODE, nextMode);
    const banner =
      nextMode === 'gemini_first'
        ? '🔄 已切换为「Gemini 优先」模式（失败时回退 Workers AI）'
        : '🔄 已切换为「自动容灾」模式（优先 Workers AI，异常/超额自动切 Gemini）';
    const view = await buildAiPanelView(context.env, banner);
    await sendOrEditPanel(
      botToken,
      adminChatId,
      view.text,
      view.replyMarkup,
      editMsgId
    );
    await answerCallback(
      botToken,
      cq.id,
      nextMode === 'gemini_first' ? '已切为 Gemini 优先' : '已切为自动容灾'
    );
    return Response.json({ ok: true });
  }

  if (data === 'ai:delgemini_confirm') {
    await sendOrEditPanel(
      botToken,
      adminChatId,
      '⚠️ 确定要删除 KV 中保存的备用 Gemini API Key 吗？',
      {
        inline_keyboard: [
          [
            { text: '✅ 确认删除', callback_data: 'ai:delgemini_exec' },
            { text: '❌ 取消', callback_data: 'ai:panel' },
          ],
        ],
      },
      editMsgId
    );
    await answerCallback(botToken, cq.id);
    return Response.json({ ok: true });
  }

  if (data === 'ai:delgemini_exec') {
    if (!kv) {
      await answerCallback(botToken, cq.id, '未检测到 KV 绑定。', true);
      return Response.json({ ok: true });
    }
    await kv.delete(KV_KEY_GEMINI_API_KEY);
    await kv.delete(KV_KEY_GEMINI_META);
    await clearPendingState(kv);
    const view = await buildAiPanelView(
      context.env,
      '🗑️ 已从 KV 中清除备用 Gemini API Key。'
    );
    await sendOrEditPanel(
      botToken,
      adminChatId,
      view.text,
      view.replyMarkup,
      editMsgId
    );
    await answerCallback(botToken, cq.id, '已清除 Gemini Key');
    return Response.json({ ok: true });
  }

  // Booking inline reply trigger
  if (data.startsWith('booking:reply:')) {
    if (!kv) {
      await answerCallback(
        botToken,
        cq.id,
        '未绑定 KV（SETTINGS_KV），无法保存客户回复记录。',
        true
      );
      return Response.json({ ok: true });
    }
    const bookingId = data.slice('booking:reply:'.length).trim().toUpperCase();
    if (!BOOKING_ID_REGEX.test(bookingId)) {
      await answerCallback(botToken, cq.id, '预约单号格式无效。', true);
      return Response.json({ ok: true });
    }
    const record = await getBookingRecord(context.env, bookingId);
    if (!record) {
      await answerCallback(
        botToken,
        cq.id,
        `未在 KV 中找到预约单 ${bookingId}。`,
        true
      );
      return Response.json({ ok: true });
    }
    await setPendingState(kv, { action: 'booking_reply', bookingId });
    await sendAdminMessage(
      botToken,
      adminChatId,
      [
        `💬 正在回复预约单：${bookingId}`,
        `客户设备：${record.phoneModel}（${record.systemVersion}）`,
        '',
        '请直接发送要回复给客户的文字内容（无需输入 /reply 前缀，发送后将实时显示在客户网页进度面板）：',
      ].join('\n'),
      {
        inline_keyboard: [[{ text: '❌ 取消回复', callback_data: 'action:cancel' }]],
      }
    );
    await answerCallback(botToken, cq.id, `请在对话框输入对 ${bookingId} 的回复`);
    return Response.json({ ok: true });
  }

  // Booking status buttons (accept / info / reject)
  const [action = '', bookingId = ''] = data.split(':');
  const cfg = ACTION_CONFIG[action];

  if (!cfg) {
    // Unknown callback_data: ignore explicitly instead of falling through
    // to the booking-status branch and reporting a false "已处理".
    await answerCallback(botToken, cq.id, '未知操作，已忽略。');
    return Response.json({ ok: true });
  }
  const now = nowUtcString();

  if (cfg && editMsgId && cq.message?.text) {
    const cleanedBase = cq.message.text.replace(/\n\n管理员状态：[\s\S]*$/, '');
    const updatedText = `${cleanedBase}\n\n${cfg.telegramLabel} (${now})`;
    await sendOrEditPanel(
      botToken,
      adminChatId,
      updatedText,
      bookingId ? buildBookingMarkup(bookingId) : undefined,
      editMsgId
    );
  }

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

  await answerCallback(
    botToken,
    cq.id,
    cfg ? `已更新预约单 ${bookingId}（客户网页进度已同步）` : '已处理'
  );
  return Response.json({ ok: true });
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

  // 1. Handle all inline button callback queries
  if (update.callback_query) {
    return handleCallbackQuery(context, update, botToken, adminChatId);
  }

  // 2. Handle admin text commands, guided multi-step inputs & direct booking replies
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
      await clearPendingState(kv);
      await sendAdminMessage(botToken, adminChatId, '已取消当前操作。', {
        inline_keyboard: [[{ text: '« 返回主面板', callback_data: 'menu:home' }]],
      });
      return Response.json({ ok: true });
    }

    // Any slash command exits an old guided text-input state cleanly
    if (text.startsWith('/') && kv) {
      await clearPendingState(kv);
    }

    // Handle active guided input (Gemini Key / add tool / edit tool / booking reply) without slash prefixes
    if (!text.startsWith('/') && kv) {
      const pending = await getPendingState(kv);
      if (pending) {
        await handlePendingTextInput({
          pending,
          text,
          env: context.env,
          kv,
          botToken,
          adminChatId,
          messageId: msg.message_id,
          adminHandle,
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
          '用法：/reply <预约单号> <回复内容>\n（也可以直接点击预约消息下方的「💬 回复此客户」按钮或引用回复该消息）'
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

    if (cmd === '/start' || cmd === '/help' || cmd === '/menu') {
      await sendAdminMessage(
        botToken,
        adminChatId,
        buildHomeText(),
        buildHomeMarkup()
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/tools') {
      const items = await getToolDownloads(context.env);
      const listView = buildToolListView(items);
      await sendAdminMessage(
        botToken,
        adminChatId,
        listView.text,
        listView.replyMarkup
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
      if (!argText) {
        await setPendingState(kv, { action: 'tool_add_name' });
        await sendAdminMessage(
          botToken,
          adminChatId,
          '【添加工具包 · 第 1/4 步】\n请直接发送新工具包的「名称」（无需输入指令前缀）：',
          {
            inline_keyboard: [[{ text: '❌ 取消添加', callback_data: 'tool:list' }]],
          }
        );
        return Response.json({ ok: true });
      }
      const parsed = parseToolInput(argText);
      if (!parsed) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '格式不正确，或直接点击下方按钮引导式添加：',
          {
            inline_keyboard: [
              [{ text: '➕ 引导式添加工具包', callback_data: 'tool:add_start' }],
            ],
          }
        );
        return Response.json({ ok: true });
      }

      const words = parsed.name.split(/\s+/);
      const lastWordOs = words.length > 1 ? normalizeToolOs(words[words.length - 1]) : null;
      const resolvedName = lastWordOs ? words.slice(0, -1).join(' ') : parsed.name;
      const resolvedOs: ToolOs = lastWordOs ?? '通用';

      await createAndShowNewTool({
        env: context.env,
        kv,
        botToken,
        adminChatId,
        name: resolvedName,
        platforms: [{ os: resolvedOs, url: parsed.url }],
        description: parsed.description,
      });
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
        const items = await getToolDownloads(context.env);
        const listView = buildToolListView(items);
        await sendAdminMessage(
          botToken,
          adminChatId,
          `可直接点击下方列表按钮编辑工具，无需手动输入格式：\n\n${listView.text}`,
          listView.replyMarkup
        );
        return Response.json({ ok: true });
      }

      const items = await getToolDownloads(context.env);
      if (targetIndex >= items.length) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          `序号 ${targetIndex + 1} 超出范围，当前共有 ${items.length} 项。`,
          {
            inline_keyboard: [[{ text: '📦 打开工具列表', callback_data: 'tool:list' }]],
          }
        );
        return Response.json({ ok: true });
      }

      const words = parsed.name.split(/\s+/);
      const lastWordOs = words.length > 1 ? normalizeToolOs(words[words.length - 1]) : null;
      const resolvedName = lastWordOs ? words.slice(0, -1).join(' ') : parsed.name;
      const resolvedOs: ToolOs = lastWordOs ?? '通用';

      items[targetIndex] = {
        ...items[targetIndex],
        name: resolvedName,
        url: undefined,
        platforms: [{ os: resolvedOs, url: parsed.url }],
        description: parsed.description || undefined,
        updatedAt: nowUtcString(),
      };
      await saveToolDownloads(context.env, items);
      const detail = buildToolDetailView(
        items[targetIndex],
        targetIndex,
        '工具已更新，网站已实时同步'
      );
      await sendAdminMessage(botToken, adminChatId, detail.text, detail.replyMarkup);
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
        const listView = buildToolListView(items);
        await sendAdminMessage(
          botToken,
          adminChatId,
          `请点击下方工具按钮进入详情后删除：\n\n${listView.text}`,
          listView.replyMarkup
        );
        return Response.json({ ok: true });
      }

      const [removed] = items.splice(targetIndex, 1);
      await saveToolDownloads(context.env, items);
      const listView = buildToolListView(items);
      await sendAdminMessage(
        botToken,
        adminChatId,
        `已删除工具包：${removed.name}\n\n${listView.text}`,
        listView.replyMarkup
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/cleartools') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV）。');
        return Response.json({ ok: true });
      }
      await saveToolDownloads(context.env, []);
      const listView = buildToolListView([]);
      await sendAdminMessage(
        botToken,
        adminChatId,
        `已清空所有工具下载链接。\n\n${listView.text}`,
        listView.replyMarkup
      );
      return Response.json({ ok: true });
    }

    if (cmd === '/resettools') {
      if (!kv) {
        await sendAdminMessage(botToken, adminChatId, '未检测到 KV 绑定（SETTINGS_KV）。');
        return Response.json({ ok: true });
      }
      await kv.delete(KV_KEY_TOOLS);
      const listView = buildToolListView(DEFAULT_TOOL_DOWNLOADS);
      await sendAdminMessage(
        botToken,
        adminChatId,
        `已恢复默认推荐工具列表。\n\n${listView.text}`,
        listView.replyMarkup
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
        await setPendingState(kv, { action: 'setgemini' });
        await sendAdminMessage(
          botToken,
          adminChatId,
          '请直接回复发送您的 Gemini API Key（无需任何前缀，10 分钟内有效）：',
          {
            inline_keyboard: [[{ text: '❌ 取消', callback_data: 'ai:panel' }]],
          }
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
      await clearPendingState(kv);
      const view = await buildAiPanelView(
        context.env,
        '🗑️ 已从 KV 中删除存储的 Gemini API Key。'
      );
      await sendAdminMessage(botToken, adminChatId, view.text, view.replyMarkup);
      return Response.json({ ok: true });
    }

    if (cmd === '/testgemini') {
      const { apiKey, source } = await getStoredGeminiKey(context.env);
      if (!apiKey) {
        const view = await buildAiPanelView(
          context.env,
          '⚠️ 尚未配置 Gemini API Key，请点击下方按钮设置。'
        );
        await sendAdminMessage(botToken, adminChatId, view.text, view.replyMarkup);
        return Response.json({ ok: true });
      }
      const res = await testGeminiKey(apiKey);
      const view = await buildAiPanelView(
        context.env,
        `🧪 检测结果（${source === 'kv' ? 'KV' : '环境变量'} · ${maskApiKey(
          apiKey
        )}）：${res.ok ? '可用 ✅' : `失败 ❌（${res.message}）`}`
      );
      await sendAdminMessage(botToken, adminChatId, view.text, view.replyMarkup);
      return Response.json({ ok: true });
    }

    if (cmd === '/aimode') {
      if (!kv) {
        await sendAdminMessage(
          botToken,
          adminChatId,
          '未检测到 KV 绑定（SETTINGS_KV），无法保存调度模式。'
        );
        return Response.json({ ok: true });
      }
      const nextMode = argText.toLowerCase();
      if (nextMode !== 'auto' && nextMode !== 'gemini') {
        const view = await buildAiPanelView(context.env);
        await sendAdminMessage(botToken, adminChatId, view.text, view.replyMarkup);
        return Response.json({ ok: true });
      }

      const storedMode = nextMode === 'gemini' ? 'gemini_first' : 'auto';
      await kv.put(KV_KEY_AI_MODE, storedMode);
      const view = await buildAiPanelView(
        context.env,
        storedMode === 'gemini_first'
          ? '🔄 已切换为 Gemini 优先模式（Gemini 失败时回退 Workers AI）。'
          : '🔄 已切换为默认自动模式（优先 Workers AI，免费额度不足或异常时自动切换 Gemini）。'
      );
      await sendAdminMessage(botToken, adminChatId, view.text, view.replyMarkup);
      return Response.json({ ok: true });
    }

    if (cmd === '/status' || cmd === '/aistatus') {
      const view = await buildAiPanelView(context.env);
      await sendAdminMessage(botToken, adminChatId, view.text, view.replyMarkup);
      return Response.json({ ok: true });
    }
  }

  return Response.json({ ok: true });
};

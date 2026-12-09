import type { KVNamespace, PagesEnv } from '../types';

export const KV_KEY_GEMINI_API_KEY = 'config:gemini_api_key';
export const KV_KEY_GEMINI_META = 'config:gemini_meta';
export const KV_KEY_AI_MODE = 'config:ai_mode';
export const KV_KEY_AI_LAST_EVENT = 'stats:ai_last_event';
export const KV_BOOKING_PREFIX = 'booking:';
export const KV_KEY_TOOLS = 'config:tool_downloads';
export const BOOKING_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

export type AiRoutingMode = 'auto' | 'gemini_first';
export type BookingStatus = 'pending' | 'accepted' | 'need_info' | 'rejected';

export interface GeminiKeyMeta {
  maskedKey: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AiEventInfo {
  provider: 'workers-ai' | 'gemini';
  fallbackUsed: boolean;
  reason?: string;
  timestamp: string;
}

export interface BookingMessage {
  id: string;
  sender: 'admin' | 'customer';
  text: string;
  timestamp: string;
}

export interface StoredBookingRecord {
  bookingId: string;
  querySecret: string;
  phoneModel: string;
  systemVersion: string;
  serviceType: 'root' | 'freeze' | 'unbrick';
  status: BookingStatus;
  statusLabel: string;
  aiReply: string;
  messages: BookingMessage[];
  createdAt: string;
  updatedAt: string;
}

export type ToolOs = 'Windows' | 'macOS' | 'Linux' | 'Android' | '通用';

export interface PlatformToolLink {
  os: ToolOs;
  url: string;
}

export interface ToolDownloadItem {
  id: string;
  name: string;
  url?: string; // backward compatibility
  platforms?: PlatformToolLink[];
  description?: string;
  updatedAt: string;
}

export const DEFAULT_TOOL_DOWNLOADS: ToolDownloadItem[] = [
  {
    id: 'platform-tools',
    name: 'Android SDK Platform-Tools (ADB / Fastboot)',
    platforms: [
      { os: 'Windows', url: 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' },
      { os: 'macOS', url: 'https://dl.google.com/android/repository/platform-tools-latest-darwin.zip' },
      { os: 'Linux', url: 'https://dl.google.com/android/repository/platform-tools-latest-linux.zip' },
    ],
    description: 'Google 官方最新 ADB 与 Fastboot 命令行调试线刷工具包（分平台直连下载）。',
    updatedAt: '默认推荐',
  },
  {
    id: 'magisk',
    name: 'Magisk 官方安装器 (APK)',
    platforms: [
      { os: 'Android', url: 'https://github.com/topjohnwu/Magisk/releases/latest' },
    ],
    description: '用于修补 boot / init_boot 镜像获取 Root 权限及管理 Zygisk 模块。',
    updatedAt: '默认推荐',
  },
  {
    id: 'kernelsu',
    name: 'KernelSU 管理器 (APK)',
    platforms: [
      { os: 'Android', url: 'https://github.com/tiann/KernelSU/releases/latest' },
    ],
    description: '面向 Android 13+ GKI 2.0 内核的内核级 Root 方案，隐蔽性更佳。',
    updatedAt: '默认推荐',
  },
  {
    id: 'shizuku',
    name: 'Shizuku 无线调试授权工具 (APK)',
    platforms: [
      { os: 'Android', url: 'https://github.com/RikkaApps/Shizuku/releases/latest' },
    ],
    description: '免解锁 BL 与免 Root，通过无线调试为冻结工具提供系统级 API 权限。',
    updatedAt: '默认推荐',
  },
  {
    id: 'hail',
    name: '雹 (Hail) 应用冻结工具 (APK)',
    platforms: [
      { os: 'Android', url: 'https://github.com/aistra0528/Hail/releases/latest' },
    ],
    description: '轻量开源冻结工具，支持 Shizuku、Dhizuku 与 Root 多种工作模式。',
    updatedAt: '默认推荐',
  },
];

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

export function getKvBinding(env: PagesEnv): KVNamespace | undefined {
  return env.SETTINGS_KV ?? env.KV;
}

export function maskApiKey(rawKey: string): string {
  const key = rawKey.trim();
  if (!key) return '';
  if (key.length <= 10) return '****';
  return `${key.slice(0, 4)}****${key.slice(-4)}`;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export async function getStoredGeminiKey(env: PagesEnv): Promise<{
  apiKey: string;
  source: 'kv' | 'env' | 'none';
}> {
  const kv = getKvBinding(env);
  if (kv) {
    try {
      const kvVal = await kv.get(KV_KEY_GEMINI_API_KEY);
      if (kvVal && kvVal.trim().length >= 16) {
        return { apiKey: kvVal.trim(), source: 'kv' };
      }
    } catch {
      // Ignore transient KV read failure and fall back to env var
    }
  }

  const envVal = env.GEMINI_API_KEY?.trim();
  if (envVal && envVal !== 'MY_GEMINI_API_KEY' && envVal.length >= 16) {
    return { apiKey: envVal, source: 'env' };
  }

  return { apiKey: '', source: 'none' };
}

export async function getAiRoutingMode(env: PagesEnv): Promise<AiRoutingMode> {
  const kv = getKvBinding(env);
  if (!kv) return 'auto';
  try {
    const val = await kv.get(KV_KEY_AI_MODE);
    return val === 'gemini_first' ? 'gemini_first' : 'auto';
  } catch {
    return 'auto';
  }
}

export async function recordAiEvent(
  env: PagesEnv,
  event: AiEventInfo
): Promise<void> {
  const kv = getKvBinding(env);
  if (!kv) return;
  try {
    await kv.put(KV_KEY_AI_LAST_EVENT, JSON.stringify(event));
  } catch {
    // Non-critical diagnostic telemetry
  }
}

export async function saveBookingRecord(
  env: PagesEnv,
  record: StoredBookingRecord
): Promise<boolean> {
  const kv = getKvBinding(env);
  if (!kv) return false;
  try {
    await kv.put(
      `${KV_BOOKING_PREFIX}${record.bookingId}`,
      JSON.stringify(record),
      { expirationTtl: BOOKING_TTL_SECONDS }
    );
    return true;
  } catch {
    return false;
  }
}

export async function getBookingRecord(
  env: PagesEnv,
  bookingId: string
): Promise<StoredBookingRecord | null> {
  const kv = getKvBinding(env);
  if (!kv) return null;
  try {
    const raw = await kv.get(`${KV_BOOKING_PREFIX}${bookingId}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoredBookingRecord;
  } catch {
    return null;
  }
}

export async function getToolDownloads(
  env: PagesEnv
): Promise<ToolDownloadItem[]> {
  const kv = getKvBinding(env);
  if (!kv) return DEFAULT_TOOL_DOWNLOADS;
  try {
    const raw = await kv.get(KV_KEY_TOOLS);
    if (raw === null) return DEFAULT_TOOL_DOWNLOADS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_TOOL_DOWNLOADS;
    return parsed
      .filter((item): item is ToolDownloadItem => {
        if (!item || typeof item !== 'object') return false;
        const obj = item as Partial<ToolDownloadItem>;
        if (typeof obj.id !== 'string' || typeof obj.name !== 'string' || obj.name.trim().length === 0) {
          return false;
        }
        const hasSingleUrl = typeof obj.url === 'string' && isSafeHttpUrl(obj.url);
        const validPlatforms = Array.isArray(obj.platforms)
          ? obj.platforms.filter(
              (p): p is PlatformToolLink =>
                Boolean(p) &&
                typeof p === 'object' &&
                (p.os === 'Windows' || p.os === 'macOS' || p.os === 'Linux' || p.os === 'Android' || p.os === '通用') &&
                typeof p.url === 'string' &&
                isSafeHttpUrl(p.url)
            )
          : [];
        if (validPlatforms.length > 0) {
          obj.platforms = validPlatforms;
        }
        return hasSingleUrl || validPlatforms.length > 0;
      })
      .slice(0, 50);
  } catch {
    return DEFAULT_TOOL_DOWNLOADS;
  }
}

export async function saveToolDownloads(
  env: PagesEnv,
  items: ToolDownloadItem[]
): Promise<boolean> {
  const kv = getKvBinding(env);
  if (!kv) return false;
  try {
    await kv.put(KV_KEY_TOOLS, JSON.stringify(items.slice(0, 50)));
    return true;
  } catch {
    return false;
  }
}

export function toPublicBookingView(record: StoredBookingRecord) {
  return {
    bookingId: record.bookingId,
    phoneModel: record.phoneModel,
    systemVersion: record.systemVersion,
    serviceType: record.serviceType,
    status: record.status,
    statusLabel: record.statusLabel,
    aiReply: record.aiReply,
    messages: record.messages,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

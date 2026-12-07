import type { KVNamespace, PagesEnv } from '../types';

export const KV_KEY_GEMINI_API_KEY = 'config:gemini_api_key';
export const KV_KEY_GEMINI_META = 'config:gemini_meta';
export const KV_KEY_AI_MODE = 'config:ai_mode';
export const KV_KEY_AI_LAST_EVENT = 'stats:ai_last_event';
export const KV_BOOKING_PREFIX = 'booking:';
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

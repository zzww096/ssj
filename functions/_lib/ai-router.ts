import { GoogleGenAI } from '@google/genai';
import type { PagesEnv } from '../types';
import {
  getAiRoutingMode,
  getStoredGeminiKey,
  recordAiEvent,
} from './kv';

export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiRouteResult {
  ok: boolean;
  text: string;
  provider?: 'workers-ai' | 'gemini';
  fallbackUsed?: boolean;
  error?: string;
}

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.1-flash-lite'];

function classifyWorkersAiError(err: unknown): string {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  if (
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('neuron') ||
    msg.includes('limit') ||
    msg.includes('exceed')
  ) {
    return 'Workers AI 免费额度不足或触发限流';
  }
  return 'Workers AI 暂时不可用';
}

function extractStatusCode(err: unknown): number | undefined {
  if (err && typeof err === 'object') {
    const obj = err as { status?: unknown; code?: unknown };
    if (typeof obj.status === 'number') return obj.status;
    if (typeof obj.code === 'number') return obj.code;
  }
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/\b(400|401|403|404|429|500|502|503)\b/);
  return match ? Number(match[1]) : undefined;
}

function extractSafeDetail(err: unknown, apiKey?: string): string {
  let rawMsg = err instanceof Error ? err.message : String(err);
  if (apiKey) {
    rawMsg = rawMsg.split(apiKey).join('***');
  }
  try {
    const parsed = JSON.parse(rawMsg) as {
      error?: { message?: string; status?: string };
    };
    if (parsed?.error?.message) {
      rawMsg = parsed.error.message;
    }
  } catch {
    // rawMsg is plain text, keep as is
  }
  return rawMsg.replace(/\s+/g, ' ').trim().slice(0, 140);
}

function classifyGeminiError(err: unknown, apiKey?: string): string {
  const safeDetail = extractSafeDetail(err, apiKey);
  const lower = safeDetail.toLowerCase();
  const status = extractStatusCode(err);

  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('unauthenticated') ||
    lower.includes('permission_denied')
  ) {
    return `Gemini API Key 无效或无权限（HTTP ${status ?? 403}${safeDetail ? `：${safeDetail}` : ''}）`;
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return `Gemini API 额度已超限（HTTP 429${safeDetail ? `：${safeDetail}` : ''}）`;
  }
  if (status === 404 || lower.includes('not_found') || lower.includes('not found')) {
    return `请求的 Gemini 模型暂不可用（HTTP 404${safeDetail ? `：${safeDetail}` : ''}）`;
  }
  return safeDetail
    ? `Gemini 调用失败：${safeDetail}`
    : 'Gemini 服务暂时不可用';
}

async function runWorkersAi(
  env: PagesEnv,
  systemPrompt: string,
  messages: AiChatTurn[],
  maxTokens: number
): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  if (!env.AI) {
    return { ok: false, reason: 'Workers AI 绑定未配置' };
  }

  try {
    const res = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
      max_tokens: maxTokens,
    });
    const text = res.response?.trim();
    if (!text) {
      return { ok: false, reason: 'Workers AI 返回内容为空' };
    }
    return { ok: true, text };
  } catch (err) {
    return { ok: false, reason: classifyWorkersAiError(err) };
  }
}

async function invokeGeminiViaRest(
  apiKey: string,
  isVertexExpress: boolean,
  model: string,
  systemPrompt: string | undefined,
  messages: AiChatTurn[]
): Promise<{ ok: true; text: string } | { ok: false; status?: number; message: string }> {
  const endpoint = isVertexExpress
    ? `https://aiplatform.googleapis.com/v1beta1/publishers/google/models/${encodeURIComponent(model)}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const payload: Record<string, unknown> = {
    contents: messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
  };
  if (systemPrompt) {
    payload.systemInstruction = {
      parts: [{ text: systemPrompt }],
    };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let errText = '';
    try {
      const json = (await res.json()) as { error?: { message?: string; status?: string } };
      errText = json.error?.message || json.error?.status || '';
    } catch {
      errText = '';
    }
    return {
      ok: false,
      status: res.status,
      message: errText || `HTTP ${res.status}`,
    };
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    return { ok: false, status: 502, message: 'Gemini 返回内容为空' };
  }
  return { ok: true, text };
}

async function callGeminiModel(
  apiKey: string,
  systemPrompt: string | undefined,
  messages: AiChatTurn[]
): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const trimmedKey = apiKey.trim();
  const isVertexExpress = trimmedKey.startsWith('AQ.');

  const tryModels = [PRIMARY_GEMINI_MODEL, ...FALLBACK_GEMINI_MODELS];

  let lastErr: unknown;
  for (const model of tryModels) {
    try {
      const ai = new GoogleGenAI({
        apiKey: trimmedKey,
        vertexai: isVertexExpress,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const contents =
        messages.length === 1 && messages[0].role === 'user'
          ? messages[0].content
          : messages.map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }],
            }));

      const response = await ai.models.generateContent({
        model,
        contents,
        config: systemPrompt ? { systemInstruction: systemPrompt } : undefined,
      });

      const text = response.text?.trim();
      if (text) {
        return { ok: true, text };
      }
      lastErr = new Error('Gemini 返回内容为空');
    } catch (sdkErr) {
      lastErr = sdkErr;
      const status = extractStatusCode(sdkErr);
      const errStr = sdkErr instanceof Error ? sdkErr.message.toLowerCase() : '';

      // If 403/404 for model alias on public endpoint, try fallback public models before failing
      if (
        status === 404 ||
        status === 403 ||
        errStr.includes('not_found') ||
        errStr.includes('not found')
      ) {
        continue;
      }

      // If hard auth/quota HTTP error (400/401/429), surface immediately
      if (status === 400 || status === 401 || status === 429) {
        return { ok: false, reason: classifyGeminiError(sdkErr, trimmedKey) };
      }

      // If SDK threw an Edge runtime error (e.g. Node compatibility in Cloudflare Workers), fall back to native Web fetch
      try {
        const restRes = await invokeGeminiViaRest(
          trimmedKey,
          isVertexExpress,
          model,
          systemPrompt,
          messages
        );
        if (restRes.ok) {
          return { ok: true, text: restRes.text };
        }
        lastErr = new Error(`${restRes.status ?? ''} ${restRes.message}`);
        if (restRes.status === 404 || restRes.status === 403) {
          continue;
        }
        return {
          ok: false,
          reason: classifyGeminiError(lastErr, trimmedKey),
        };
      } catch (restErr) {
        lastErr = restErr;
      }
    }
  }

  return { ok: false, reason: classifyGeminiError(lastErr, trimmedKey) };
}

async function runGeminiAi(
  env: PagesEnv,
  systemPrompt: string,
  messages: AiChatTurn[]
): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const { apiKey } = await getStoredGeminiKey(env);
  if (!apiKey) {
    return { ok: false, reason: '未配置备用 Gemini API Key' };
  }
  return callGeminiModel(apiKey, systemPrompt, messages);
}

export async function generateAiWithFallback(
  env: PagesEnv,
  options: {
    systemPrompt: string;
    messages: AiChatTurn[];
    maxTokens?: number;
  }
): Promise<AiRouteResult> {
  const maxTokens = options.maxTokens ?? 600;
  const mode = await getAiRoutingMode(env);
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  if (mode === 'gemini_first') {
    const geminiRes = await runGeminiAi(env, options.systemPrompt, options.messages);
    if (geminiRes.ok) {
      await recordAiEvent(env, {
        provider: 'gemini',
        fallbackUsed: false,
        timestamp: now,
      });
      return {
        ok: true,
        text: geminiRes.text,
        provider: 'gemini',
        fallbackUsed: false,
      };
    }

    const workersRes = await runWorkersAi(
      env,
      options.systemPrompt,
      options.messages,
      maxTokens
    );
    if (workersRes.ok) {
      await recordAiEvent(env, {
        provider: 'workers-ai',
        fallbackUsed: true,
        reason: geminiRes.reason,
        timestamp: now,
      });
      return {
        ok: true,
        text: workersRes.text,
        provider: 'workers-ai',
        fallbackUsed: true,
      };
    }

    return {
      ok: false,
      text: '',
      error: `${geminiRes.reason}；回退 Workers AI 也失败（${workersRes.reason}）。`,
    };
  }

  // Default: Workers AI first -> automatic fallback to Gemini from KV/Env
  const workersRes = await runWorkersAi(
    env,
    options.systemPrompt,
    options.messages,
    maxTokens
  );
  if (workersRes.ok) {
    await recordAiEvent(env, {
      provider: 'workers-ai',
      fallbackUsed: false,
      timestamp: now,
    });
    return {
      ok: true,
      text: workersRes.text,
      provider: 'workers-ai',
      fallbackUsed: false,
    };
  }

  const geminiRes = await runGeminiAi(env, options.systemPrompt, options.messages);
  if (geminiRes.ok) {
    await recordAiEvent(env, {
      provider: 'gemini',
      fallbackUsed: true,
      reason: workersRes.reason,
      timestamp: now,
    });
    return {
      ok: true,
      text: geminiRes.text,
      provider: 'gemini',
      fallbackUsed: true,
    };
  }

  return {
    ok: false,
    text: '',
    error: `${workersRes.reason}，且备用 Gemini 未就绪（${geminiRes.reason}）。管理员可通过 Telegram Bot 发送 /setgemini <Key> 启用备用通道。`,
  };
}

export async function testGeminiKey(apiKey: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const res = await callGeminiModel(apiKey, undefined, [
    { role: 'user', content: '请回复：OK' },
  ]);
  if (!res.ok) {
    return { ok: false, message: res.reason };
  }
  return { ok: true, message: 'Gemini 备用模型连通测试通过。' };
}

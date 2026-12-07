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

function classifyGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  if (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('403') ||
    msg.includes('400')
  ) {
    return 'Gemini API Key 无效或权限不足';
  }
  if (msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return 'Gemini API 额度已超限';
  }
  if (msg.includes('404') || msg.includes('not_found')) {
    return 'Gemini 模型暂不可用或无访问权限';
  }
  return 'Gemini 服务暂时不可用';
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

async function runGeminiAi(
  env: PagesEnv,
  systemPrompt: string,
  messages: AiChatTurn[]
): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const { apiKey } = await getStoredGeminiKey(env);
  if (!apiKey) {
    return { ok: false, reason: '未配置备用 Gemini API Key' };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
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
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: systemPrompt,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return { ok: false, reason: 'Gemini 返回内容为空' };
    }
    return { ok: true, text };
  } catch (err) {
    return { ok: false, reason: classifyGeminiError(err) };
  }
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
  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: '请回复：OK',
    });
    const text = response.text?.trim();
    if (!text) {
      return { ok: false, message: 'Gemini 接口未返回有效文本响应。' };
    }
    return { ok: true, message: 'Gemini 备用模型连通测试通过。' };
  } catch (err) {
    return { ok: false, message: classifyGeminiError(err) };
  }
}

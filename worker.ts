import {
  onRequestGet as diagnoseGet,
  onRequestPost as diagnosePost,
} from './functions/api/diagnose';
import { onRequestGet as commandsGet } from './functions/api/commands';
import { onRequestPost as bookPost } from './functions/api/book';
import {
  onRequestGet as bookingStatusGet,
  onRequestPost as bookingStatusPost,
} from './functions/api/booking-status';
import { onRequestPost as aiChatPost } from './functions/api/ai-chat';
import { onRequestGet as toolsGet } from './functions/api/tools';
import { onRequestPost as telegramWebhookPost } from './functions/api/telegram-webhook';
import type { EventContext, PagesEnv, PagesFunction } from './functions/types';
import { getKvBinding } from './functions/_lib/kv';

interface WorkerExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException?: () => void;
}

const API_ROUTES: Record<string, Partial<Record<string, PagesFunction>>> = {
  '/api/diagnose': { GET: diagnoseGet, POST: diagnosePost },
  '/api/commands': { GET: commandsGet },
  '/api/book': { POST: bookPost },
  '/api/booking-status': { GET: bookingStatusGet, POST: bookingStatusPost },
  '/api/ai-chat': { POST: aiChatPost },
  '/api/tools': { GET: toolsGet },
  '/api/telegram-webhook': { POST: telegramWebhookPost },
};

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
};

function withApiHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function apiJsonError(status: number, error: string): Response {
  return withApiHeaders(
    Response.json({ ok: false, error }, { status })
  );
}

// Simple fixed-window rate limiting backed by the existing SETTINGS_KV
// binding (same 20 requests / 5 minutes policy as the local server.ts).
// Fails open when KV is not bound or errors, so a KV outage never takes
// the booking / AI endpoints down with it.
const RATE_LIMITED_PATHS = new Set(['/api/book', '/api/ai-chat']);
const RATE_WINDOW_SECONDS = 5 * 60;
const RATE_MAX_REQUESTS = 20;

async function isRateLimited(
  env: PagesEnv,
  pathname: string,
  request: Request
): Promise<boolean> {
  const kv = getKvBinding(env);
  if (!kv) return false;
  try {
    const ip =
      request.headers.get('CF-Connecting-IP') ??
      request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
      'unknown';
    const windowStart =
      Math.floor(Date.now() / 1000 / RATE_WINDOW_SECONDS) * RATE_WINDOW_SECONDS;
    const key = `ratelimit:${pathname}:${ip}:${windowStart}`;
    const current = Number((await kv.get(key)) ?? '0');
    if (Number.isFinite(current) && current >= RATE_MAX_REQUESTS) {
      return true;
    }
    await kv.put(key, String((Number.isFinite(current) ? current : 0) + 1), {
      expirationTtl: RATE_WINDOW_SECONDS,
    });
    return false;
  } catch {
    return false;
  }
}

export default {
  async fetch(
    request: Request,
    env: PagesEnv,
    ctx: WorkerExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const isApiPath =
      url.pathname === '/api' || url.pathname.startsWith('/api/');
    const routeHandlers = API_ROUTES[url.pathname];

    if (isApiPath && !routeHandlers) {
      return apiJsonError(404, '接口不存在。');
    }

    if (routeHandlers) {
      const handler = routeHandlers[request.method.toUpperCase()];
      if (!handler) {
        return apiJsonError(405, 'Method Not Allowed');
      }

      if (
        RATE_LIMITED_PATHS.has(url.pathname) &&
        (await isRateLimited(env, url.pathname, request))
      ) {
        return apiJsonError(429, '请求过于频繁，请稍后再试。');
      }

      const context: EventContext<PagesEnv> = {
        request,
        env,
        params: {},
        waitUntil: (promise) => ctx.waitUntil(promise),
        next: async () =>
          env.ASSETS
            ? env.ASSETS.fetch(request)
            : new Response('Not Found', { status: 404 }),
        data: {},
      };

      try {
        return withApiHeaders(await handler(context));
      } catch {
        return apiJsonError(500, '服务器内部处理异常，请稍后重试。');
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};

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

export default {
  async fetch(
    request: Request,
    env: PagesEnv,
    ctx: WorkerExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const routeHandlers = API_ROUTES[url.pathname];

    if (routeHandlers) {
      const handler = routeHandlers[request.method.toUpperCase()];
      if (!handler) {
        return Response.json(
          { ok: false, error: 'Method Not Allowed' },
          { status: 405 }
        );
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

      return handler(context);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};

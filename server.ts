import 'dotenv/config';
import express, {
  type Request as ExpressReq,
  type Response as ExpressRes,
} from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  onRequestGet as diagnoseGet,
  onRequestPost as diagnosePost,
} from './functions/api/diagnose.ts';
import { onRequestGet as commandsGet } from './functions/api/commands.ts';
import { onRequestPost as bookPost } from './functions/api/book.ts';
import {
  onRequestGet as bookingStatusGet,
  onRequestPost as bookingStatusPost,
} from './functions/api/booking-status.ts';
import { onRequestPost as telegramWebhookPost } from './functions/api/telegram-webhook.ts';
import { onRequestPost as aiChatPost } from './functions/api/ai-chat.ts';
import { onRequestGet as toolsGet } from './functions/api/tools.ts';
import type {
  EventContext,
  KVNamespace,
  PagesEnv,
  PagesFunction,
  WorkersAI,
} from './functions/types.ts';

const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const LOCAL_KV_FILE = path.resolve(process.cwd(), '.kv-local.json');

interface LocalKvEntry {
  value: string;
  expiresAt?: number;
}

function readLocalKvStore(): Record<string, LocalKvEntry> {
  try {
    if (!fs.existsSync(LOCAL_KV_FILE)) return {};
    const raw = fs.readFileSync(LOCAL_KV_FILE, 'utf8');
    return JSON.parse(raw) as Record<string, LocalKvEntry>;
  } catch {
    return {};
  }
}

function writeLocalKvStore(store: Record<string, LocalKvEntry>): void {
  try {
    fs.writeFileSync(LOCAL_KV_FILE, JSON.stringify(store, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch {
    // Ignore write failure in read-only environments
  }
}

function createLocalKV(): KVNamespace {
  return {
    async get(key) {
      const store = readLocalKvStore();
      const entry = store[key];
      if (!entry) return null;
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        delete store[key];
        writeLocalKvStore(store);
        return null;
      }
      return entry.value;
    },
    async put(key, value, options) {
      const store = readLocalKvStore();
      store[key] = {
        value,
        expiresAt: options?.expirationTtl
          ? Date.now() + options.expirationTtl * 1000
          : undefined,
      };
      writeLocalKvStore(store);
    },
    async delete(key) {
      const store = readLocalKvStore();
      if (key in store) {
        delete store[key];
        writeLocalKvStore(store);
      }
    },
  };
}

const localKV = createLocalKV();

function createLocalWorkersAI(): WorkersAI | undefined {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return undefined;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return {
    async run(_model, input) {
      const systemMsg =
        input.messages?.find((m) => m.role === 'system')?.content ?? '';
      const dialogue = (input.messages ?? [])
        .filter((m) => m.role !== 'system')
        .map((m) => `${m.role === 'user' ? '用户' : '助手'}：${m.content}`)
        .join('\n');
      const promptText = input.prompt ?? dialogue;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: systemMsg ? { systemInstruction: systemMsg } : undefined,
      });
      return { response: response.text ?? '' };
    },
  };
}

// Simple sliding-window rate limiter for booking and AI chat endpoints (per IP)
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const rateMap = new Map<string, number[]>();

function pruneRateMap(now: number): void {
  for (const [key, timestamps] of rateMap) {
    const fresh = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
    if (fresh.length === 0) {
      rateMap.delete(key);
    } else if (fresh.length !== timestamps.length) {
      rateMap.set(key, fresh);
    }
  }
}

// Periodically drop expired rate-limit keys so the map cannot grow
// unboundedly on a long-running local server.
const ratePruneTimer = setInterval(
  () => pruneRateMap(Date.now()),
  RATE_WINDOW_MS
);
ratePruneTimer.unref?.();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const timestamps = (rateMap.get(key) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  );
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateMap.set(key, timestamps);
    return true;
  }
  timestamps.push(now);
  rateMap.set(key, timestamps);
  return false;
}

function buildPagesEnv(): PagesEnv {
  return {
    SITE_NAME: process.env.SITE_NAME ?? '极客玩机',
    AI: createLocalWorkersAI(),
    SETTINGS_KV: localKV,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_ADMIN_CHAT_ID: process.env.TELEGRAM_ADMIN_CHAT_ID,
    TELEGRAM_WEBHOOK_SECRET: process.env.TELEGRAM_WEBHOOK_SECRET,
  };
}

function adaptPagesFunction(handler: PagesFunction) {
  return async (req: ExpressReq, res: ExpressRes) => {
    try {
      const origin = `http://${req.headers.host ?? `localhost:${PORT}`}`;
      const fullUrl = new URL(req.originalUrl, origin).toString();
      const headers = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (typeof val === 'string') {
          headers.set(key, val);
        } else if (Array.isArray(val)) {
          headers.set(key, val.join(', '));
        }
      }

      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const bodyStr =
        hasBody && req.body !== undefined ? JSON.stringify(req.body) : undefined;

      const webReq = new Request(fullUrl, {
        method: req.method,
        headers,
        body: bodyStr,
      });

      const context: EventContext = {
        request: webReq,
        env: buildPagesEnv(),
        params: {},
        waitUntil: () => {},
        next: async () => new Response('Not Found', { status: 404 }),
        data: {},
      };

      const webRes = await handler(context);
      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const text = await webRes.text();
      res.send(text);
    } catch {
      res
        .status(500)
        .json({ ok: false, error: '服务器内部处理异常，请稍后重试。' });
    }
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/diagnose', adaptPagesFunction(diagnoseGet));
  app.post('/api/diagnose', adaptPagesFunction(diagnosePost));
  app.get('/api/commands', adaptPagesFunction(commandsGet));

  app.post(
    '/api/book',
    (req, res, next) => {
      if (isRateLimited(`book:${req.ip ?? 'unknown'}`)) {
        res.status(429).json({ ok: false, error: '提交过于频繁，请稍后再试。' });
        return;
      }
      next();
    },
    adaptPagesFunction(bookPost)
  );

  app.get(
    '/api/booking-status',
    (req, res, next) => {
      if (isRateLimited(`status-get:${req.ip ?? 'unknown'}`)) {
        res.status(429).json({ ok: false, error: '查询过于频繁，请稍后再试。' });
        return;
      }
      next();
    },
    adaptPagesFunction(bookingStatusGet)
  );

  app.post(
    '/api/booking-status',
    (req, res, next) => {
      if (isRateLimited(`status-post:${req.ip ?? 'unknown'}`)) {
        res.status(429).json({ ok: false, error: '留言过于频繁，请稍后再试。' });
        return;
      }
      next();
    },
    adaptPagesFunction(bookingStatusPost)
  );

  app.post(
    '/api/ai-chat',
    (req, res, next) => {
      if (isRateLimited(`chat:${req.ip ?? 'unknown'}`)) {
        res.status(429).json({ ok: false, error: '请求过于频繁，请稍后再试。' });
        return;
      }
      next();
    },
    adaptPagesFunction(aiChatPost)
  );

  app.get('/api/tools', adaptPagesFunction(toolsGet));
  app.post('/api/telegram-webhook', adaptPagesFunction(telegramWebhookPost));

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

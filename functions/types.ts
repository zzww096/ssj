export interface CfProperties {
  colo?: string;
  country?: string;
  city?: string;
  asn?: number;
}

export interface WorkersAI {
  run: (
    model: string,
    input: {
      messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      prompt?: string;
      max_tokens?: number;
    }
  ) => Promise<{ response?: string }>;
}

export interface KVNamespace {
  get: (key: string, options?: { type?: 'text' | 'json' }) => Promise<string | null>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

export interface AssetsFetcher {
  fetch: (input: Request | string) => Promise<Response>;
}

export interface PagesEnv {
  SITE_NAME?: string;
  AI?: WorkersAI;
  ASSETS?: AssetsFetcher;
  SETTINGS_KV?: KVNamespace;
  KV?: KVNamespace;
  GEMINI_API_KEY?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_ADMIN_CHAT_ID?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
}

export interface EventContext<Env = PagesEnv> {
  request: Request & { cf?: CfProperties };
  env: Env;
  params: Record<string, string | string[]>;
  waitUntil: (promise: Promise<unknown>) => void;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  data: Record<string, unknown>;
}

export type PagesFunction<Env = PagesEnv> = (
  context: EventContext<Env>
) => Response | Promise<Response>;

import type { PagesFunction } from '../types';
import { getToolDownloads } from '../_lib/kv';

export const onRequestGet: PagesFunction = async (context) => {
  const tools = await getToolDownloads(context.env);
  return Response.json(
    { ok: true, tools },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
};

import { resolveSubRoute } from '../_auth.ts';
import analyzeHandler from './_analyze.ts';
import chatHandler from './_chat.ts';
import extractHandler from './_extract.ts';
import { sendJson, type ApiRequest, type ApiResponse } from './_http.ts';
import summarizeHandler from './_summarize.ts';
import translateHandler from './_translate.ts';

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  analyze: analyzeHandler,
  chat: chatHandler,
  extract: extractHandler,
  summarize: summarizeHandler,
  translate: translateHandler,
};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const route = resolveSubRoute(req, '/api/ai');
  const target = ROUTES[route];
  if (!target) {
    sendJson(res, 404, { error: `Unknown AI route: /api/ai/${route}` });
    return;
  }
  await target(req, res);
}

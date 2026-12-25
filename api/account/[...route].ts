import { resolveSubRoute } from '../_auth.ts';
import { sendJson, type ApiRequest, type ApiResponse } from '../ai/_http.ts';
import bootstrapHandler from './_bootstrap.ts';
import documentsHandler from './_documents.ts';
import logoutHandler from './_logout.ts';
import meHandler from './_me.ts';
import ticketsHandler from './_tickets.ts';
import upsertHandler from './_upsert.ts';

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  bootstrap: bootstrapHandler,
  documents: documentsHandler,
  logout: logoutHandler,
  me: meHandler,
  tickets: ticketsHandler,
  upsert: upsertHandler,
};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const route = resolveSubRoute(req, '/api/account');
  const target = ROUTES[route];
  if (!target) {
    sendJson(res, 404, { error: `Unknown account route: /api/account/${route}` });
    return;
  }
  await target(req, res);
}

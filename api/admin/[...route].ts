import { resolveSubRoute } from '../_auth.ts';
import { sendJson, type ApiRequest, type ApiResponse } from '../ai/_http.ts';
import couponsHandler from './_coupons.ts';
import featuresHandler from './_features.ts';
import logsHandler from './_logs.ts';
import overviewHandler from './_overview.ts';
import settingsHandler from './_settings.ts';
import ticketsHandler from './_tickets.ts';
import userByIdHandler from './_userById.ts';
import usersHandler from './_users.ts';

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  coupons: couponsHandler,
  features: featuresHandler,
  logs: logsHandler,
  overview: overviewHandler,
  settings: settingsHandler,
  tickets: ticketsHandler,
  users: usersHandler,
};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const route = resolveSubRoute(req, '/api/admin');
  if (ROUTES[route]) {
    await ROUTES[route](req, res);
    return;
  }
  if (/^users\/[^/]+$/.test(route)) {
    const id = decodeURIComponent(route.slice('users/'.length));
    req.query = { ...(req.query ?? {}), id };
    await userByIdHandler(req, res);
    return;
  }
  sendJson(res, 404, { error: `Unknown admin route: /api/admin/${route}` });
}

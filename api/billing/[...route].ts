import { resolveSubRoute } from '../_auth.ts';
import { sendJson, type ApiRequest, type ApiResponse } from '../ai/_http.ts';
import createOrderHandler from './_create-order.ts';
import refundHandler from './_refund.ts';
import verifyHandler from './_verify.ts';
import webhookHandler from './_webhook.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  'create-order': createOrderHandler,
  refund: refundHandler,
  verify: verifyHandler,
  webhook: webhookHandler,
};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const route = resolveSubRoute(req, '/api/billing');
  const target = ROUTES[route];
  if (!target) {
    sendJson(res, 404, { error: `Unknown billing route: /api/billing/${route}` });
    return;
  }
  await target(req, res);
}

import { checkAllowedMethods, clearSessionCookie } from '../_auth.ts';
import { sendJson, type ApiRequest, type ApiResponse } from '../ai/_http.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['POST'])) return;
  clearSessionCookie(res);
  sendJson(res, 200, { signedOut: true });
}

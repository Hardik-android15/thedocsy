import { enforceServerCredits, recordAiUsage } from './_credits.ts';
import {
  HttpError,
  handleEndpointError,
  readJsonBody,
  requireBoundedText,
  requireConsent,
  sendJson,
  validateMethodAndRateLimit,
  type ApiRequest,
  type ApiResponse,
} from './_http.ts';
import { buildTranslateSystemPrompt } from './_prompts.ts';
import { runConfiguredCompletion } from './_providers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!validateMethodAndRateLimit(req, res)) return;

  try {
    const body = await readJsonBody(req);
    requireConsent(body);
    const credits = await enforceServerCredits(req, res, 'document-translator');

    const text = requireBoundedText(body.text, 'document text', 18_000);
    const sourceLang =
      typeof body.sourceLang === 'string' && body.sourceLang.trim()
        ? body.sourceLang.trim().slice(0, 40)
        : 'English';
    const targetLang =
      typeof body.targetLang === 'string' && body.targetLang.trim()
        ? body.targetLang.trim().slice(0, 40)
        : 'Hindi';

    if (sourceLang.toLowerCase() === targetLang.toLowerCase()) {
      throw new HttpError(400, 'Choose a target language different from the source language.');
    }

    const completion = await runConfiguredCompletion({
      systemPrompt: buildTranslateSystemPrompt(sourceLang, targetLang),
      prompt: text,
      temperature: 0.2,
      maxTokens: 2000,
    });

    if (!completion) {
      sendJson(res, 200, {
        translation: `[Local demo preview — configure a server AI API key for real ${sourceLang} -> ${targetLang} translation.]\n\n${text.slice(0, 1200)}`,
        sourceLang,
        targetLang,
        provider: 'gemini',
        model: 'local-demo-preview',
        demoMode: true,
        credits,
      });
      return;
    }

    const charged = await recordAiUsage(credits, completion.provider, completion.model);

    sendJson(res, 200, {
      translation: completion.text,
      sourceLang,
      targetLang,
      provider: completion.provider,
      model: completion.model,
      usage: completion.usage,
      demoMode: false,
      credits: charged,
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}

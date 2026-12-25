import { enforceServerCredits, recordAiUsage } from './_credits.ts';
import {
  handleEndpointError,
  readJsonBody,
  requireBoundedText,
  requireConsent,
  sendJson,
  validateMethodAndRateLimit,
  type ApiRequest,
  type ApiResponse,
} from './_http.ts';
import { buildSummarySystemPrompt } from './_prompts.ts';
import { runConfiguredCompletion } from './_providers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!validateMethodAndRateLimit(req, res)) return;

  try {
    const body = await readJsonBody(req);
    requireConsent(body);
    const credits = await enforceServerCredits(req, res, 'pdf-summary');

    const text = requireBoundedText(body.text, 'document text');
    const rawMode = typeof body.mode === 'string' ? body.mode : 'concise';
    const mode: 'concise' | 'detailed' | 'section' =
      rawMode === 'detailed' || rawMode === 'section' ? rawMode : 'concise';

    const completion = await runConfiguredCompletion({
      systemPrompt: buildSummarySystemPrompt(mode),
      prompt: `Document text:\n${text}`,
      temperature: 0.2,
      maxTokens: 1400,
    });

    if (!completion) {
      const lines = text
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !/^\[Page \d+\]$/.test(l));
      const summary =
        mode === 'concise'
          ? lines.slice(0, 5).map((l) => `• ${l}`).join('\n')
          : mode === 'section'
            ? text.split(/(?=\[Page \d+\])/g).map((sec) => sec.trim().slice(0, 320)).join('\n\n')
            : lines.slice(0, 10).join(' ');

      sendJson(res, 200, {
        summary: `[Local demo preview — configure a server AI API key for live summarization.]\n\n${summary}`,
        mode,
        provider: 'gemini',
        model: 'local-demo-preview',
        demoMode: true,
        credits,
      });
      return;
    }

    const charged = await recordAiUsage(credits, completion.provider, completion.model);

    sendJson(res, 200, {
      summary: completion.text,
      mode,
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

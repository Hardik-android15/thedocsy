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
import { CHAT_SYSTEM_PROMPT } from './_prompts.ts';
import { runConfiguredCompletion } from './_providers.ts';

interface ChunkInput {
  pageNumber: number;
  text: string;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!validateMethodAndRateLimit(req, res)) return;

  try {
    const body = await readJsonBody(req);
    requireConsent(body);
    const credits = await enforceServerCredits(req, res, 'chat-with-pdf');

    const question = requireBoundedText(body.question, 'question', 2_000);
    const rawChunks = Array.isArray(body.chunks) ? body.chunks : [];
    const chunks: ChunkInput[] = rawChunks
      .filter(
        (c): c is ChunkInput =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as ChunkInput).pageNumber === 'number' &&
          typeof (c as ChunkInput).text === 'string' &&
          (c as ChunkInput).text.trim().length > 0
      )
      .slice(0, 8)
      .map((c) => ({
        pageNumber: c.pageNumber,
        text: c.text.trim().slice(0, 2_500),
      }));

    if (chunks.length === 0) {
      throw new HttpError(400, 'No document excerpts were provided for grounded Q&A.');
    }

    const excerptText = chunks
      .map((c) => `[Page ${c.pageNumber}]\n${c.text}`)
      .join('\n\n');

    const prompt = `Document excerpts:\n${excerptText}\n\nQuestion: ${question}\n\nAnswer using only the excerpts and cite [Page X].`;

    const completion = await runConfiguredCompletion({
      systemPrompt: CHAT_SYSTEM_PROMPT,
      prompt,
      temperature: 0.15,
      maxTokens: 900,
    });

    if (!completion) {
      const citations = Array.from(new Set(chunks.slice(0, 3).map((c) => c.pageNumber)));
      const lead = chunks[0];
      const snippet = lead.text.split(/\n+/).slice(0, 3).join(' ').slice(0, 340);
      sendJson(res, 200, {
        answer: `[Local demo preview — configure GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, or OLLAMA_BASE_URL on the server for live model answers.]\n\nClosest excerpt matched for "${question}": ${snippet} [Page ${lead.pageNumber}]`,
        citations,
        provider: 'gemini',
        model: 'local-demo-preview',
        demoMode: true,
        credits,
      });
      return;
    }

    const citedPages = Array.from(
      new Set(
        Array.from(completion.text.matchAll(/\[Page\s+(\d+)\]/gi)).map((m) =>
          Number.parseInt(m[1], 10)
        )
      )
    ).filter((n) => Number.isFinite(n) && n > 0);

    const fallbackCitations = Array.from(new Set(chunks.slice(0, 3).map((c) => c.pageNumber)));

    const charged = await recordAiUsage(credits, completion.provider, completion.model);

    sendJson(res, 200, {
      answer: completion.text,
      citations: citedPages.length > 0 ? citedPages : fallbackCitations,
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

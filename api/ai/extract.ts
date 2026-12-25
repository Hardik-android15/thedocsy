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
import { EXTRACT_SYSTEM_PROMPT } from './_prompts.ts';
import { extractJsonObject, runConfiguredCompletion } from './_providers.ts';

interface RawExtractedField {
  field: string;
  value: string | null;
}

function normalizeFields(raw: RawExtractedField[]) {
  return raw
    .filter((row) => row && typeof row.field === 'string' && row.field.trim())
    .map((row) => {
      const val =
        row.value === null || row.value === undefined
          ? null
          : String(row.value).trim();
      const isUncertain =
        !val ||
        val.toLowerCase() === 'uncertain' ||
        val.toLowerCase() === 'null' ||
        val.toLowerCase() === 'n/a' ||
        val.toLowerCase() === 'unknown';
      return {
        field: row.field.trim(),
        value: isUncertain ? 'uncertain' : val,
        status: isUncertain ? ('uncertain' as const) : ('extracted' as const),
      };
    });
}

function regexDemoExtract(text: string): RawExtractedField[] {
  const find = (patterns: RegExp[]): string => {
    for (const re of patterns) {
      const m = text.match(re);
      if (m?.[1]?.trim()) return m[1].trim();
    }
    return 'uncertain';
  };

  return [
    { field: 'Vendor Name', value: find([/Vendor(?:\s+Name)?:\s*([^\n]+)/i]) },
    { field: 'Client Name', value: find([/(?:Bill To|Client(?:\s+Name)?):\s*([^\n]+)/i]) },
    { field: 'Invoice Number', value: find([/Invoice\s*(?:Number|#|No\.?):\s*([^\n]+)/i]) },
    { field: 'Invoice Date', value: find([/Invoice\s*Date:\s*([^\n]+)/i, /Date:\s*(\d{4}-\d{2}-\d{2})/i]) },
    { field: 'Due Date', value: find([/Due\s*Date:\s*([^\n]+)/i]) },
    { field: 'GSTIN', value: find([/GSTIN:\s*([0-9A-Z]{15})/i]) },
    { field: 'Subtotal', value: find([/Subtotal:\s*([^\n]+)/i]) },
    { field: 'Tax Amount', value: find([/(?:IGST|GST|Tax)[^:]*:\s*([^\n]+)/i]) },
    { field: 'Total Payable', value: find([/Total(?:\s+Payable)?:\s*([^\n]+)/i]) },
  ];
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!validateMethodAndRateLimit(req, res)) return;

  try {
    const body = await readJsonBody(req);
    requireConsent(body);
    const credits = await enforceServerCredits(req, res, 'document-extractor');

    const text = requireBoundedText(body.text, 'document text');

    const completion = await runConfiguredCompletion({
      systemPrompt: EXTRACT_SYSTEM_PROMPT,
      prompt: `Extract structured fields from this document text:\n\n${text}`,
      temperature: 0,
      maxTokens: 1200,
      jsonMode: true,
    });

    if (!completion) {
      sendJson(res, 200, {
        fields: normalizeFields(regexDemoExtract(text)),
        provider: 'gemini',
        model: 'local-demo-preview',
        demoMode: true,
        credits,
      });
      return;
    }

    const parsed = extractJsonObject<{ fields?: RawExtractedField[] }>(completion.text);
    const fields =
      parsed && Array.isArray(parsed.fields)
        ? normalizeFields(parsed.fields)
        : normalizeFields(regexDemoExtract(text));

    const charged = await recordAiUsage(credits, completion.provider, completion.model);

    sendJson(res, 200, {
      fields,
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

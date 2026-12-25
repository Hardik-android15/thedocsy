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
import {
  CONTRACT_DISCLAIMER,
  CONTRACT_SYSTEM_PROMPT,
  RESUME_SYSTEM_PROMPT,
} from './_prompts.ts';
import { extractJsonObject, runConfiguredCompletion } from './_providers.ts';

interface ResumeParsed {
  summary?: string;
  clarityNotes?: string[];
  structureNotes?: string[];
  grammarNotes?: string[];
  jdAlignment?: string[];
}

interface ContractParsed {
  rawSummary?: string;
  findings?: Array<{
    category?: string;
    title?: string;
    detail?: string;
    citation?: string;
  }>;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!validateMethodAndRateLimit(req, res)) return;

  try {
    const body = await readJsonBody(req);
    requireConsent(body);

    const text = requireBoundedText(body.text, 'document text');
    const mode = body.mode;
    if (mode !== 'resume' && mode !== 'contract') {
      throw new HttpError(400, 'Invalid analysis mode. Expected "resume" or "contract".');
    }
    const credits = await enforceServerCredits(
      req,
      res,
      mode === 'resume' ? 'resume-analyzer' : 'contract-analyzer'
    );

    const jobDescription =
      typeof body.jobDescription === 'string'
        ? body.jobDescription.trim().slice(0, 6_000)
        : '';

    if (mode === 'resume') {
      const userPrompt = jobDescription
        ? `Resume text:\n${text}\n\nTarget Job Description:\n${jobDescription}`
        : `Resume text:\n${text}`;

      const completion = await runConfiguredCompletion({
        systemPrompt: RESUME_SYSTEM_PROMPT,
        prompt: userPrompt,
        temperature: 0.2,
        maxTokens: 1500,
        jsonMode: true,
      });

      if (!completion) {
        sendJson(res, 200, {
          mode: 'resume',
          resume: {
            summary:
              '[Local demo preview — configure a server AI API key for live resume review.] Review below highlights structural observations without inventing qualifications.',
            clarityNotes: [
              'Lead experience bullets with verified outcomes already documented in your resume.',
              'Keep role date ranges and titles consistently formatted across sections.',
            ],
            structureNotes: [
              'Place technical skills near the top or directly below the summary for quick scanning.',
              'Separate education and certifications clearly from work history.',
            ],
            grammarNotes: [
              'Check parallel verb tense across bullet lists (e.g., past tense for prior roles).',
            ],
            jdAlignment: jobDescription
              ? ['Compare exact terminology in your existing experience against the pasted job description without adding unlisted tools or roles.']
              : undefined,
          },
          provider: 'gemini',
          model: 'local-demo-preview',
          demoMode: true,
          credits,
        });
        return;
      }

      const parsed = extractJsonObject<ResumeParsed>(completion.text);
      const charged = await recordAiUsage(credits, completion.provider, completion.model);
      sendJson(res, 200, {
        mode: 'resume',
        resume: {
          summary: parsed?.summary || completion.text.slice(0, 600),
          clarityNotes: Array.isArray(parsed?.clarityNotes) ? parsed.clarityNotes : [],
          structureNotes: Array.isArray(parsed?.structureNotes) ? parsed.structureNotes : [],
          grammarNotes: Array.isArray(parsed?.grammarNotes) ? parsed.grammarNotes : [],
          jdAlignment: Array.isArray(parsed?.jdAlignment) ? parsed.jdAlignment : undefined,
        },
        provider: completion.provider,
        model: completion.model,
        usage: completion.usage,
        demoMode: false,
        credits: charged,
      });
      return;
    }

    // Contract Analyzer
    const completion = await runConfiguredCompletion({
      systemPrompt: CONTRACT_SYSTEM_PROMPT,
      prompt: `Contract text:\n${text}`,
      temperature: 0.15,
      maxTokens: 1600,
      jsonMode: true,
    });

    if (!completion) {
      const findings: Array<{ category: string; title: string; detail: string; citation?: string }> = [];
      const addIfMatch = (re: RegExp, category: string, title: string) => {
        const m = text.match(re);
        if (m) {
          findings.push({
            category,
            title,
            detail: m[0].trim().slice(0, 220),
          });
        }
      };

      addIfMatch(/(?:Auto-?Renewal|Renews automatically)[^\n.]*\.?/i, 'Renewal', 'Renewal Term');
      addIfMatch(/(?:Payment Terms|Invoices are issued|due within)[^\n.]*\.?/i, 'Payment', 'Payment Terms');
      addIfMatch(/(?:Termination)[^\n.]*\.?/i, 'Termination', 'Termination Notice');
      addIfMatch(/(?:Limitation of Liability|Liability)[^\n.]*\.?/i, 'Liability', 'Liability Cap');
      addIfMatch(/(?:Confidentiality)[^\n.]*\.?/i, 'Obligations', 'Confidentiality');

      if (findings.length === 0) {
        findings.push({
          category: 'Overview',
          title: 'Local Preview Scan',
          detail: 'Configure a server AI API key to run full semantic clause extraction.',
        });
      }

      sendJson(res, 200, {
        mode: 'contract',
        contract: {
          disclaimer: CONTRACT_DISCLAIMER,
          rawSummary:
            '[Local demo preview — configure a server AI API key for full contract review.] Key phrases detected locally in the uploaded text are highlighted below.',
          findings,
        },
        provider: 'gemini',
        model: 'local-demo-preview',
        demoMode: true,
        credits,
      });
      return;
    }

    const parsed = extractJsonObject<ContractParsed>(completion.text);
    const findings = Array.isArray(parsed?.findings)
      ? parsed.findings.map((f) => ({
          category: f.category || 'Clause',
          title: f.title || 'Highlighted Provision',
          detail: f.detail || '',
          citation: f.citation,
        }))
      : [];

    const charged = await recordAiUsage(credits, completion.provider, completion.model);

    sendJson(res, 200, {
      mode: 'contract',
      contract: {
        disclaimer: CONTRACT_DISCLAIMER,
        rawSummary: parsed?.rawSummary || completion.text.slice(0, 600),
        findings,
      },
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

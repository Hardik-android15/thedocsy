import type {
  AIProvider,
  ContractFinding,
  ExtractedFieldRow,
  ResumeAuditResult,
  ScoredChunk,
  SummaryMode,
} from './types';

export class AiClientError extends Error {
  readonly status?: number;
  readonly code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'AiClientError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiCreditsInfo {
  mode: 'local-dev-fallback' | 'database';
  tool: string;
  creditsCost: number;
  charged: boolean;
  creditsRemaining?: number;
}

export interface ApiMeta {
  provider: AIProvider;
  model: string;
  demoMode?: boolean;
  credits?: ApiCreditsInfo;
}

const DEFAULT_TIMEOUT_MS = 45_000;

function mapStatusToFriendlyMessage(status: number, serverMessage?: string): string {
  if (serverMessage && serverMessage.length < 240 && !serverMessage.includes('{')) {
    return serverMessage;
  }
  if (status === 400) return 'The request could not be processed. Check your file and try again.';
  if (status === 401) return 'Please sign in to run AI Workspace tools.';
  if (status === 402) return 'Insufficient AI credits or paid plan required. Please upgrade to continue.';
  if (status === 403) return 'Access denied. Your account may be suspended.';
  if (status === 413) return 'This document excerpt is too large for one request. Try a shorter document.';
  if (status === 429) return 'Rate limit reached. Please wait a moment and try again.';
  if (status === 502 || status === 503 || status === 504) {
    return 'The configured AI provider is temporarily unavailable. Please try again shortly.';
  }
  return 'AI processing failed unexpectedly. Please try again.';
}

async function postJson<T>(
  endpoint: string,
  body: Record<string, unknown>,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const serverMessage =
        parsed && typeof parsed.error === 'string' ? parsed.error : undefined;
      const code = parsed && typeof parsed.code === 'string' ? parsed.code : undefined;
      throw new AiClientError(
        mapStatusToFriendlyMessage(response.status, serverMessage),
        response.status,
        code
      );
    }

    if (!parsed) {
      throw new AiClientError('Received an unreadable response from the AI endpoint.', 502);
    }

    return parsed as T;
  } catch (error) {
    if (error instanceof AiClientError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AiClientError('The AI request timed out. Please try again with a shorter prompt.', 504, 'TIMEOUT');
    }
    throw new AiClientError(
      'Could not reach the AI service endpoint (/api/ai/*). Check your connection or local server.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export interface ChatApiResponse extends ApiMeta {
  answer: string;
  citations: number[];
}

export function chatWithPdf(payload: {
  question: string;
  chunks: Array<Pick<ScoredChunk, 'pageNumber' | 'text'>>;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  consentAccepted: boolean;
}): Promise<ChatApiResponse> {
  return postJson<ChatApiResponse>('/api/ai/chat', payload);
}

export interface SummarizeApiResponse extends ApiMeta {
  summary: string;
  mode: SummaryMode;
}

export function summarizeDocument(payload: {
  text: string;
  mode: SummaryMode;
  fileName?: string;
  consentAccepted: boolean;
}): Promise<SummarizeApiResponse> {
  return postJson<SummarizeApiResponse>('/api/ai/summarize', payload);
}

export interface ExtractApiResponse extends ApiMeta {
  fields: ExtractedFieldRow[];
}

export function extractDocumentFields(payload: {
  text: string;
  fileName?: string;
  consentAccepted: boolean;
}): Promise<ExtractApiResponse> {
  return postJson<ExtractApiResponse>('/api/ai/extract', payload);
}

export interface TranslateApiResponse extends ApiMeta {
  translation: string;
  sourceLang: string;
  targetLang: string;
}

export function translateDocument(payload: {
  text: string;
  sourceLang: string;
  targetLang: string;
  fileName?: string;
  consentAccepted: boolean;
}): Promise<TranslateApiResponse> {
  return postJson<TranslateApiResponse>('/api/ai/translate', payload);
}

export interface AnalyzeApiResponse extends ApiMeta {
  mode: 'resume' | 'contract';
  resume?: ResumeAuditResult;
  contract?: {
    disclaimer: string;
    findings: ContractFinding[];
    rawSummary: string;
  };
}

export function analyzeDocument(payload: {
  text: string;
  mode: 'resume' | 'contract';
  jobDescription?: string;
  fileName?: string;
  consentAccepted: boolean;
}): Promise<AnalyzeApiResponse> {
  return postJson<AnalyzeApiResponse>('/api/ai/analyze', payload);
}

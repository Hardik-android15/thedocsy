import { HttpError } from './_http.ts';

export type ServerAIProvider = 'gemini' | 'groq' | 'openrouter' | 'ollama';

export interface ServerCompletionRequest {
  systemPrompt?: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
}

export interface ServerCompletionResponse {
  text: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  provider: ServerAIProvider;
  model: string;
  demoMode?: boolean;
}

const VALID_PROVIDERS: ServerAIProvider[] = ['gemini', 'groq', 'openrouter', 'ollama'];

export function resolveConfiguredProvider(): {
  provider: ServerAIProvider;
  explicit: boolean;
} {
  const raw = (process.env.AI_PROVIDER || '').trim().toLowerCase();
  if (raw && VALID_PROVIDERS.includes(raw as ServerAIProvider)) {
    return { provider: raw as ServerAIProvider, explicit: true };
  }

  if (process.env.GEMINI_API_KEY?.trim()) return { provider: 'gemini', explicit: false };
  if (process.env.GROQ_API_KEY?.trim()) return { provider: 'groq', explicit: false };
  if (process.env.OPENROUTER_API_KEY?.trim()) return { provider: 'openrouter', explicit: false };
  if (process.env.OLLAMA_BASE_URL?.trim()) return { provider: 'ollama', explicit: false };

  return { provider: 'gemini', explicit: false };
}

function isProviderConfigured(provider: ServerAIProvider): boolean {
  switch (provider) {
    case 'gemini':
      return Boolean(process.env.GEMINI_API_KEY?.trim());
    case 'groq':
      return Boolean(process.env.GROQ_API_KEY?.trim());
    case 'openrouter':
      return Boolean(process.env.OPENROUTER_API_KEY?.trim());
    case 'ollama':
      return Boolean(process.env.OLLAMA_BASE_URL?.trim());
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 35_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(request: ServerCompletionRequest): Promise<ServerCompletionResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new HttpError(
      503,
      'Gemini provider is selected, but GEMINI_API_KEY is not configured on the server.'
    );
  }
  const rawModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const model = rawModel.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
    generationConfig: {
      temperature: request.temperature ?? 0.2,
      maxOutputTokens: request.maxTokens ?? 1500,
      ...(request.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (request.systemPrompt) {
    body.systemInstruction = { parts: [{ text: request.systemPrompt }] };
  }

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let providerErrorMessage = 'Unknown error';
    try {
      const errText = await res.text();
      if (errText) {
        try {
          const parsed = JSON.parse(errText) as { error?: { message?: string } };
          providerErrorMessage = parsed?.error?.message || errText.slice(0, 300);
        } catch {
          providerErrorMessage = errText.slice(0, 300);
        }
      }
    } catch {
      providerErrorMessage = res.statusText || 'Failed to read error body';
    }
    const safeMessage = providerErrorMessage.split(apiKey).join('[REDACTED]');
    console.error(`[api/ai/gemini] HTTP ${res.status} (${model}): ${safeMessage}`);

    if (res.status === 429) {
      throw new HttpError(429, 'Gemini rate limit or quota reached. Please try again later.');
    }
    throw new HttpError(
      502,
      `Gemini provider returned HTTP ${res.status}. No fallback provider was used.`
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  };

  const text =
    data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
  if (!text) {
    throw new HttpError(502, 'Gemini returned an empty completion.');
  }

  return {
    text,
    provider: 'gemini',
    model,
    usage: {
      promptTokens: data.usageMetadata?.promptTokenCount,
      completionTokens: data.usageMetadata?.candidatesTokenCount,
      totalTokens: data.usageMetadata?.totalTokenCount,
    },
  };
}

async function callOpenAiCompatible(
  provider: 'groq' | 'openrouter',
  endpoint: string,
  apiKey: string,
  model: string,
  request: ServerCompletionRequest
): Promise<ServerCompletionResponse> {
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (request.systemPrompt) {
    messages.push({ role: 'system', content: request.systemPrompt });
  }
  messages.push({ role: 'user', content: request.prompt });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'http://localhost:3000';
    headers['X-Title'] = 'TheDocsy Workspace';
  }

  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: request.temperature ?? 0.2,
      max_tokens: request.maxTokens ?? 1500,
      ...(request.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  if (!res.ok) {
    let providerErrorMessage = 'Unknown error';
    try {
      const errText = await res.text();
      if (errText) {
        try {
          const parsed = JSON.parse(errText) as { error?: { message?: string } };
          providerErrorMessage = parsed?.error?.message || errText.slice(0, 300);
        } catch {
          providerErrorMessage = errText.slice(0, 300);
        }
      }
    } catch {
      providerErrorMessage = res.statusText || 'Failed to read error body';
    }
    const safeMessage = apiKey
      ? providerErrorMessage.split(apiKey).join('[REDACTED]')
      : providerErrorMessage;
    console.error(`[api/ai/${provider}] HTTP ${res.status} (${model}): ${safeMessage}`);

    if (res.status === 429) {
      throw new HttpError(429, `${provider} rate limit or quota reached. Please try again later.`);
    }
    throw new HttpError(
      502,
      `${provider} provider returned HTTP ${res.status}. No fallback provider was used.`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };

  const text = data.choices?.[0]?.message?.content || '';
  if (!text) {
    throw new HttpError(502, `${provider} returned an empty completion.`);
  }

  return {
    text,
    provider,
    model,
    usage: {
      promptTokens: data.usage?.prompt_tokens,
      completionTokens: data.usage?.completion_tokens,
      totalTokens: data.usage?.total_tokens,
    },
  };
}

async function callOllama(request: ServerCompletionRequest): Promise<ServerCompletionResponse> {
  const baseUrl = (process.env.OLLAMA_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new HttpError(
      503,
      'Ollama provider is selected, but OLLAMA_BASE_URL is not configured on the server.'
    );
  }
  const model = (process.env.OLLAMA_MODEL || 'llama3.2').trim();

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (request.systemPrompt) {
    messages.push({ role: 'system', content: request.systemPrompt });
  }
  messages.push({ role: 'user', content: request.prompt });

  const res = await fetchWithTimeout(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      ...(request.jsonMode ? { format: 'json' } : {}),
    }),
  });

  if (!res.ok) {
    throw new HttpError(502, `Ollama server returned HTTP ${res.status}. No fallback provider was used.`);
  }

  const data = (await res.json()) as { message?: { content?: string } };
  const text = data.message?.content || '';
  if (!text) {
    throw new HttpError(502, 'Ollama returned an empty response.');
  }

  return { text, provider: 'ollama', model };
}

/**
 * Runs a completion strictly against the configured provider.
 * NEVER silently switches providers on failure.
 * Returns `{ configured: false }` only when no credentials exist at all so callers
 * can optionally provide an explicitly labeled local preview response.
 */
export async function runConfiguredCompletion(
  request: ServerCompletionRequest
): Promise<ServerCompletionResponse | null> {
  const { provider, explicit } = resolveConfiguredProvider();

  if (!isProviderConfigured(provider)) {
    if (explicit) {
      throw new HttpError(
        503,
        `Configured AI_PROVIDER="${provider}" is missing its server API key or URL. Set it in your environment variables.`
      );
    }
    return null;
  }

  switch (provider) {
    case 'gemini':
      return callGemini(request);
    case 'groq': {
      const apiKey = process.env.GROQ_API_KEY?.trim() || '';
      const model = (process.env.GROQ_MODEL || 'qwen/qwen3.8-27b').trim();
      return callOpenAiCompatible(
        'groq',
        'https://api.groq.com/openai/v1/chat/completions',
        apiKey,
        model,
        request
      );
    }
    case 'openrouter': {
      const apiKey = process.env.OPENROUTER_API_KEY?.trim() || '';
      const model = (process.env.OPENROUTER_MODEL || 'google/gemini-2.0-flash-001').trim();
      return callOpenAiCompatible(
        'openrouter',
        'https://openrouter.ai/api/v1/chat/completions',
        apiKey,
        model,
        request
      );
    }
    case 'ollama':
      return callOllama(request);
  }
}

export function extractJsonObject<T>(rawText: string): T | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

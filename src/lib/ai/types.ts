export type AIProvider = 'gemini' | 'groq' | 'openrouter' | 'ollama';

export interface CompletionUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface CompletionRequest {
  systemPrompt?: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  model?: string;
}

export interface CompletionResponse {
  text: string;
  usage?: CompletionUsage;
  provider: AIProvider;
  model: string;
  demoMode?: boolean;
}

export interface AIProviderAdapter {
  readonly provider: AIProvider;
  isConfigured(): boolean;
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}

export interface PageText {
  pageNumber: number;
  text: string;
}

export interface ExtractedDocumentText {
  pages: PageText[];
  totalPages: number;
  totalChars: number;
  isLikelyScanned: boolean;
  fileName: string;
  warnings: string[];
}

export interface TextChunk {
  id: string;
  pageNumber: number;
  text: string;
  startOffset: number;
}

export interface ScoredChunk extends TextChunk {
  score: number;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  citations?: number[];
  provider?: AIProvider;
  model?: string;
  demoMode?: boolean;
}

export type SummaryMode = 'concise' | 'detailed' | 'section';

export interface ExtractedFieldRow {
  field: string;
  value: string | null;
  status: 'extracted' | 'uncertain';
}

export interface ContractFinding {
  category: string;
  title: string;
  detail: string;
  citation?: string;
}

export interface ResumeAuditResult {
  clarityNotes: string[];
  structureNotes: string[];
  grammarNotes: string[];
  jdAlignment?: string[];
  summary: string;
}

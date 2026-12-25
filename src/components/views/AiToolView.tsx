import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Copy,
  Download,
  FileText,
  Loader2,
  Send,
} from 'lucide-react';
import type { ToolDefinition } from '../../data/tools';
import { getAiCreditCost } from '../../lib/account/plans';
import {
  AiClientError,
  analyzeDocument,
  chatWithPdf,
  extractDocumentFields,
  summarizeDocument,
  translateDocument,
  type ApiMeta,
} from '../../lib/ai/client';
import {
  chunkText,
  extractDocumentText,
  formatPagesForPrompt,
  scoreChunksBM25,
} from '../../lib/ai/extractText';
import {
  exportAiResultAsDocx,
  exportAiResultAsPdf,
  exportAiResultAsTxt,
  type AiExportPayload,
} from '../../lib/ai/exportOutput';
import type {
  ChatTurn,
  ContractFinding,
  ExtractedDocumentText,
  ExtractedFieldRow,
  ResumeAuditResult,
  SummaryMode,
} from '../../lib/ai/types';
import { ConsentBanner } from '../tools/ConsentBanner';
import { FileDropzone, type MockSelectedFile } from '../tools/FileDropzone';
import { ToolPageLayout } from '../tools/ToolPageLayout';

interface AiToolViewProps {
  tool: ToolDefinition;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
  creditsRemaining?: number;
  creditCostOverride?: number;
  isSignedIn?: boolean;
  isBanned?: boolean;
  onRequireSignIn?: () => void;
  onRequireUpgrade?: (reason: string) => void;
  onCreditsSynced?: (nextCreditsRemaining: number) => void;
  onRecordUsage?: (entry: {
    tool: string;
    provider: string;
    model: string;
    creditsUsed: number;
  }) => void;
  onSaveDocument?: (entry: {
    toolType: string;
    title: string;
    metadataJson: Record<string, unknown>;
  }) => void;
}

function downloadTextFile(content: string, filename: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function rowsToCsv(rows: ExtractedFieldRow[]): string {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const lines = ['Field,Value,Status'];
  for (const row of rows) {
    lines.push(`${escape(row.field)},${escape(row.value ?? 'uncertain')},${escape(row.status)}`);
  }
  return lines.join('\n');
}

function getFriendlyAiError(error: unknown): string {
  if (error instanceof AiClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Could not complete AI processing. Please try again.';
}

export function AiToolView({
  tool,
  onNavigate,
  onNotify,
  creditsRemaining,
  creditCostOverride,
  isSignedIn = false,
  isBanned = false,
  onRequireSignIn,
  onRequireUpgrade,
  onCreditsSynced,
  onRecordUsage,
  onSaveDocument,
}: AiToolViewProps) {
  const [files, setFiles] = useState<MockSelectedFile[]>([]);
  const [extractedDoc, setExtractedDoc] = useState<ExtractedDocumentText | null>(null);
  const [extractingText, setExtractingText] = useState(false);

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [status, setStatus] = useState<'idle' | 'processing' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastMeta, setLastMeta] = useState<ApiMeta | null>(null);

  // Tool-specific inputs
  const [summaryMode, setSummaryMode] = useState<SummaryMode>('concise');
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatTurn[]>([]);
  const [sourceLang, setSourceLang] = useState('English');
  const [targetLang, setTargetLang] = useState('Hindi');
  const [jobDescription, setJobDescription] = useState('');

  // Tool-specific outputs
  const [summaryOutput, setSummaryOutput] = useState('');
  const [extractedRows, setExtractedRows] = useState<ExtractedFieldRow[]>([]);
  const [translationOutput, setTranslationOutput] = useState('');
  const [resumeResult, setResumeResult] = useState<ResumeAuditResult | null>(null);
  const [contractResult, setContractResult] = useState<{
    disclaimer: string;
    findings: ContractFinding[];
    rawSummary: string;
  } | null>(null);

  useEffect(() => {
    setFiles([]);
    setExtractedDoc(null);
    setExtractingText(false);
    setConsentAccepted(false);
    setStatus('idle');
    setProgress(0);
    setErrorMessage(null);
    setLastMeta(null);
    setChatInput('');
    setChatMessages([]);
    setChatSending(false);
    setSummaryOutput('');
    setExtractedRows([]);
    setTranslationOutput('');
    setResumeResult(null);
    setContractResult(null);
    setJobDescription('');
  }, [tool.id]);

  const creditCost =
    typeof creditCostOverride === 'number' && creditCostOverride > 0
      ? creditCostOverride
      : getAiCreditCost(tool.id);

  const checkCanAffordOrBlock = (): boolean => {
    if (!isSignedIn) {
      const msg = 'Please sign in to use AI Workspace tools and track your credits.';
      setErrorMessage(msg);
      onRequireSignIn?.();
      return false;
    }
    if (isBanned) {
      const msg = 'Your account has been suspended. Contact support to restore access.';
      setErrorMessage(msg);
      onNotify(msg);
      return false;
    }
    if (typeof creditsRemaining === 'number' && creditsRemaining < creditCost) {
      const msg = `Not enough credits (${creditsRemaining} left, ${creditCost} required for ${tool.title}). Upgrade your plan to continue.`;
      setErrorMessage(msg);
      onRequireUpgrade?.(msg);
      return false;
    }
    return true;
  };

  const handleAiError = (error: unknown): string => {
    const msg = getFriendlyAiError(error);
    if (error instanceof AiClientError) {
      if (error.status === 401) {
        onRequireSignIn?.();
      } else if (error.status === 402) {
        onRequireUpgrade?.(msg);
      }
    }
    return msg;
  };

  const syncServerCredits = (res: ApiMeta) => {
    if (typeof res.credits?.creditsRemaining === 'number') {
      onCreditsSynced?.(res.credits.creditsRemaining);
    }
    if (!res.demoMode) {
      onRecordUsage?.({
        tool: tool.id,
        provider: res.provider,
        model: res.model,
        creditsUsed: res.credits?.creditsCost ?? creditCost,
      });
    }
  };

  const chunks = useMemo(
    () => (extractedDoc ? chunkText(extractedDoc.pages, 1000, 150) : []),
    [extractedDoc]
  );

  const combinedSourceText = useMemo(
    () => (extractedDoc ? formatPagesForPrompt(extractedDoc.pages, 24_000) : ''),
    [extractedDoc]
  );

  const resetResults = () => {
    setStatus('idle');
    setProgress(0);
    setErrorMessage(null);
    setLastMeta(null);
    setSummaryOutput('');
    setExtractedRows([]);
    setTranslationOutput('');
    setResumeResult(null);
    setContractResult(null);
  };

  const processLocalFile = async (file: File) => {
    resetResults();
    setChatMessages([]);
    setExtractedDoc(null);
    setExtractingText(true);

    try {
      const extracted = await extractDocumentText(file);
      setExtractedDoc(extracted);
      setFiles([
        {
          id: `${Date.now()}-${file.name}`,
          name: file.name,
          sizeBytes: file.size,
          pageCount: extracted.totalPages,
          rawFile: file,
        },
      ]);
      if (tool.id === 'chat-with-pdf' && !extracted.isLikelyScanned) {
        setChatMessages([
          {
            role: 'assistant',
            text: `Extracted ${extracted.totalChars.toLocaleString()} characters across ${extracted.totalPages} ${
              extracted.totalPages === 1 ? 'page' : 'pages'
            } locally. Click "Allow & Continue" above, then ask any question about this document.`,
          },
        ]);
      }
    } catch (error) {
      setErrorMessage(getFriendlyAiError(error));
    } finally {
      setExtractingText(false);
    }
  };

  const handleFilesChange = (next: MockSelectedFile[]) => {
    setFiles(next);
    if (next.length === 0) {
      setExtractedDoc(null);
      setChatMessages([]);
      resetResults();
    }
  };

  const copyText = (text: string, label: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    onNotify(`${label} copied to clipboard.`);
  };

  const handleSendChat = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const question = chatInput.trim();
    if (!question || !consentAccepted || !extractedDoc || extractedDoc.isLikelyScanned) return;
    if (!checkCanAffordOrBlock()) return;

    setErrorMessage(null);
    setChatInput('');
    setChatSending(true);
    setChatMessages((prev) => [...prev, { role: 'user', text: question }]);

    try {
      const topChunks = scoreChunksBM25(chunks, question, 5);
      const response = await chatWithPdf({
        question,
        chunks: topChunks.map((c) => ({ pageNumber: c.pageNumber, text: c.text })),
        history: chatMessages
          .filter((m) => m.role === 'user' || (m.role === 'assistant' && m.citations))
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text })),
        consentAccepted: true,
      });

      setLastMeta({
        provider: response.provider,
        model: response.model,
        demoMode: response.demoMode,
        credits: response.credits,
      });

      syncServerCredits(response);

      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: response.answer,
          citations: response.citations,
          provider: response.provider,
          model: response.model,
          demoMode: response.demoMode,
        },
      ]);
    } catch (error) {
      const msg = handleAiError(error);
      setErrorMessage(msg);
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Error: ${msg}` },
      ]);
    } finally {
      setChatSending(false);
    }
  };

  const runAiAction = async () => {
    if (tool.id === 'chat-with-pdf') {
      if (chatInput.trim()) {
        await handleSendChat();
      } else {
        setErrorMessage('Type a question in the chat box below and press Ask.');
      }
      return;
    }

    if (!consentAccepted) {
      setErrorMessage('Click "Allow & Continue" in the consent banner first.');
      return;
    }
    if (!extractedDoc || !combinedSourceText) {
      setErrorMessage('Please upload a text-based PDF/TXT file or load a sample document.');
      return;
    }
    if (extractedDoc.isLikelyScanned) {
      setErrorMessage(
        'This file appears to be scanned or image-only. OCR is required before running AI analysis.'
      );
      return;
    }
    if (!checkCanAffordOrBlock()) return;

    resetResults();
    setStatus('processing');
    setProgress(30);

    try {
      if (tool.id === 'pdf-summary') {
        const res = await summarizeDocument({
          text: combinedSourceText,
          mode: summaryMode,
          fileName: extractedDoc.fileName,
          consentAccepted: true,
        });
        setSummaryOutput(res.summary);
        setLastMeta({ provider: res.provider, model: res.model, demoMode: res.demoMode, credits: res.credits });
        syncServerCredits(res);
      } else if (tool.id === 'document-extractor') {
        const res = await extractDocumentFields({
          text: combinedSourceText,
          fileName: extractedDoc.fileName,
          consentAccepted: true,
        });
        setExtractedRows(res.fields);
        setLastMeta({ provider: res.provider, model: res.model, demoMode: res.demoMode, credits: res.credits });
        syncServerCredits(res);
      } else if (tool.id === 'document-translator') {
        const res = await translateDocument({
          text: combinedSourceText.slice(0, 16_000),
          sourceLang,
          targetLang,
          fileName: extractedDoc.fileName,
          consentAccepted: true,
        });
        setTranslationOutput(res.translation);
        setLastMeta({ provider: res.provider, model: res.model, demoMode: res.demoMode, credits: res.credits });
        syncServerCredits(res);
      } else if (tool.id === 'resume-analyzer') {
        const res = await analyzeDocument({
          text: combinedSourceText,
          mode: 'resume',
          jobDescription: jobDescription.trim() || undefined,
          fileName: extractedDoc.fileName,
          consentAccepted: true,
        });
        setResumeResult(res.resume ?? null);
        setLastMeta({ provider: res.provider, model: res.model, demoMode: res.demoMode, credits: res.credits });
        syncServerCredits(res);
      } else if (tool.id === 'contract-analyzer') {
        const res = await analyzeDocument({
          text: combinedSourceText,
          mode: 'contract',
          fileName: extractedDoc.fileName,
          consentAccepted: true,
        });
        setContractResult(res.contract ?? null);
        setLastMeta({ provider: res.provider, model: res.model, demoMode: res.demoMode, credits: res.credits });
        syncServerCredits(res);
      }

      setProgress(100);
      setStatus('done');
    } catch (error) {
      const msg = handleAiError(error);
      setStatus('idle');
      setProgress(0);
      setErrorMessage(msg);
    }
  };

  const [exportingFormat, setExportingFormat] = useState<'txt' | 'pdf' | 'docx' | null>(null);

  const buildAiExportPayload = (): AiExportPayload | null => {
    const fileLabel = (extractedDoc?.fileName || '').replace(/\.[^.]+$/, '');
    const subtitle = fileLabel ? `Source document: ${fileLabel}` : 'TheDocsy by EarthInfo System';

    if (tool.id === 'pdf-summary' && summaryOutput) {
      return {
        title: 'PDF Summary',
        subtitle,
        markdown: summaryOutput,
        fileBaseName: `thedocsy-pdf-summary`,
      };
    }
    if (tool.id === 'document-translator' && translationOutput) {
      return {
        title: `Translation (${sourceLang} to ${targetLang})`,
        subtitle,
        markdown: translationOutput,
        fileBaseName: `thedocsy-translation-${targetLang}`,
      };
    }
    if (tool.id === 'resume-analyzer' && resumeResult) {
      const md = [
        resumeResult.summary,
        '',
        '## Clarity',
        ...resumeResult.clarityNotes.map((n) => `- ${n}`),
        '',
        '## Structure',
        ...resumeResult.structureNotes.map((n) => `- ${n}`),
        '',
        '## Grammar & Formatting',
        ...resumeResult.grammarNotes.map((n) => `- ${n}`),
        ...(resumeResult.jdAlignment?.length
          ? ['', '## Job Description Alignment', ...resumeResult.jdAlignment.map((n) => `- ${n}`)]
          : []),
      ].join('\n');
      return {
        title: 'Resume Analysis',
        subtitle,
        markdown: md,
        fileBaseName: 'thedocsy-resume-analysis',
      };
    }
    if (tool.id === 'contract-analyzer' && contractResult) {
      const md = [
        `> ${contractResult.disclaimer}`,
        '',
        '## Executive Summary',
        contractResult.rawSummary,
        '',
        ...contractResult.findings.map(
          (f) => `## ${f.title} (${f.category})${f.citation ? ` ${f.citation}` : ''}\n${f.detail}`
        ),
      ].join('\n\n');
      return {
        title: 'Contract Analysis',
        subtitle,
        markdown: md,
        fileBaseName: 'thedocsy-contract-analysis',
      };
    }
    return null;
  };

  const handleExportAiFormat = async (format: 'txt' | 'pdf' | 'docx') => {
    const payload = buildAiExportPayload();
    if (!payload) return;
    setExportingFormat(format);
    try {
      let filename = '';
      if (format === 'txt') {
        filename = exportAiResultAsTxt(payload);
      } else if (format === 'pdf') {
        filename = exportAiResultAsPdf(payload);
      } else {
        filename = await exportAiResultAsDocx(payload);
      }
      onNotify(`Downloaded ${filename}`);
    } catch {
      onNotify(`Could not export as .${format}. Please try again.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleExtractorJsonDownload = () => {
    if (tool.id === 'document-extractor' && extractedRows.length > 0) {
      const slug = (extractedDoc?.fileName || 'document').replace(/\.[^.]+$/, '');
      downloadTextFile(
        JSON.stringify(extractedRows, null, 2),
        `thedocsy-${slug}-extracted.json`,
        'application/json'
      );
      onNotify(`Downloaded thedocsy-${slug}-extracted.json`);
    }
  };

  const canRunPrimary =
    consentAccepted &&
    Boolean(extractedDoc) &&
    !extractedDoc?.isLikelyScanned &&
    !extractingText;

  const stageSlot = (
    <div className="space-y-5">
      <FileDropzone
        files={files}
        onFilesChange={handleFilesChange}
        onRawFilesSelected={(rawFiles) => {
          if (rawFiles[0]) void processLocalFile(rawFiles[0]);
        }}
        accept={tool.acceptedTypes}
        multiple={false}
        helperText="Supported formats: text-selectable PDF or TXT. Text extraction runs locally before anything is sent."
      />

      {/* Local Extraction Progress / Stats */}
      {extractingText && (
        <div className="flex items-center gap-2.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3.5 text-xs text-[#9C92A6]">
          <Loader2 className="h-4 w-4 shrink-0 text-[#D4A5FF] motion-safe:animate-spin" aria-hidden="true" />
          <span>Extracting selectable text locally in your browser…</span>
        </div>
      )}

      {extractedDoc && !extractingText && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 text-[#ECE5F2]">
              <FileText className="h-3.5 w-3.5 text-[#D4A5FF]" aria-hidden="true" />
              <span className="font-medium truncate max-w-[260px]">{extractedDoc.fileName}</span>
            </span>
            <span className="font-mono text-[11px] text-[#9C92A6] tabular-nums">
              {extractedDoc.totalPages} {extractedDoc.totalPages === 1 ? 'page' : 'pages'} ·{' '}
              {extractedDoc.totalChars.toLocaleString()} chars extracted locally
              {tool.id === 'chat-with-pdf' && chunks.length > 0 ? ` · ${chunks.length} chunks` : ''}
            </span>
          </div>

          {extractedDoc.isLikelyScanned && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">OCR Needed — Low Text Detected</p>
                <p className="text-amber-100/85 leading-relaxed">
                  {extractedDoc.warnings[0] ||
                    'This PDF appears to be scanned or image-only. Upload a text-selectable PDF or .txt file for accurate AI processing.'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {tool.id === 'resume-analyzer' && (
        <div>
          <label htmlFor="resume-jd" className="block text-xs font-medium text-[#ECE5F2]">
            Target Job Description (optional)
          </label>
          <textarea
            id="resume-jd"
            rows={4}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste a role description to check keyword and skills alignment without inventing experience…"
            className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6] focus:border-[#E288B8] focus:outline-none"
          />
        </div>
      )}

      {tool.id === 'chat-with-pdf' && (
        <div className="rounded-xl border border-[#261F2E] bg-[#0B0A0F] p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#261F2E] pb-2.5 text-xs">
            <span className="font-semibold text-[#ECE5F2]">Grounded Chat</span>
            <span className="text-[#9C92A6]">Answers cite exact page numbers</span>
          </div>

          <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {chatMessages.length === 0 && (
              <p className="text-xs text-[#9C92A6] py-4 text-center">
                Upload a PDF, grant consent above, and ask any question about your document.
              </p>
            )}
            {chatMessages.map((msg, i) => (
              <div
                key={i}
                className={`rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'ml-auto max-w-[85%] bg-[#1B1622] border border-[#261F2E] text-[#ECE5F2]'
                    : 'max-w-[92%] border border-[#E288B8]/35 bg-[#E288B8]/10 text-[#ECE5F2]'
                }`}
              >
                <p>{msg.text}</p>
                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {msg.citations.map((page) => (
                      <span
                        key={page}
                        className="rounded border border-[#D4A5FF]/35 bg-[#D4A5FF]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#D4A5FF]"
                      >
                        [Page {page}]
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {chatSending && (
              <div className="flex items-center gap-2 text-xs text-[#9C92A6]">
                <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin text-[#E288B8]" aria-hidden="true" />
                Searching document excerpts and generating answer…
              </div>
            )}
          </div>

          <form onSubmit={handleSendChat} className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                !extractedDoc
                  ? 'Load a PDF first…'
                  : extractedDoc.isLikelyScanned
                    ? 'OCR needed for scanned PDF…'
                    : !consentAccepted
                      ? 'Click Allow & Continue above to enable chat…'
                      : 'Ask a question about your document…'
              }
              disabled={!consentAccepted || !extractedDoc || extractedDoc.isLikelyScanned || chatSending}
              className="h-10 min-w-0 flex-1 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6] disabled:opacity-50 focus:border-[#D4A5FF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={
                !consentAccepted ||
                !extractedDoc ||
                extractedDoc.isLikelyScanned ||
                chatSending ||
                !chatInput.trim()
              }
              className="btn-mauve-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Ask ({creditCost} cr)</span>
            </button>
          </form>
        </div>
      )}

      {tool.id === 'document-translator' && (
        <div className="rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3.5 text-xs leading-relaxed text-[#9C92A6]">
          Translations preserve textual content; precise typography layout preservation is in development.
        </div>
      )}
    </div>
  );

  const settingsSlot = (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-[#261F2E] pb-3 text-xs">
        <span className="text-[#9C92A6]">Estimated cost</span>
        <span className="font-mono font-semibold text-[#D4A5FF] tabular-nums">
          {creditCost} {creditCost === 1 ? 'credit' : 'credits'}
        </span>
      </div>

      {tool.id === 'pdf-summary' && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#ECE5F2]">Summary style</p>
          {[
            { id: 'concise', label: 'Concise bullets' },
            { id: 'detailed', label: 'Detailed overview' },
            { id: 'section', label: 'Section-wise notes' },
          ].map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setSummaryMode(mode.id as SummaryMode)}
              className={`flex h-10 w-full items-center rounded-lg border px-3 text-xs font-medium transition-colors ${
                summaryMode === mode.id
                  ? 'border-[#E288B8] bg-[#E288B8]/15 text-[#ECE5F2]'
                  : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6] hover:text-[#ECE5F2]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      )}

      {tool.id === 'document-translator' && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#ECE5F2]">Source language</label>
            <select
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
            >
              <option>English</option>
              <option>Hindi</option>
              <option>Marathi</option>
              <option>Tamil</option>
              <option>Spanish</option>
              <option>French</option>
              <option>German</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#ECE5F2]">Target language</label>
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
            >
              <option>Hindi</option>
              <option>English</option>
              <option>Spanish</option>
              <option>French</option>
              <option>German</option>
              <option>Marathi</option>
              <option>Tamil</option>
            </select>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-[11px] leading-relaxed text-[#9C92A6]">
        Your file stays on-device. Only extracted text is processed securely when you run this tool.
      </div>
    </div>
  );

  const metaNotice = lastMeta && !lastMeta.demoMode && (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 py-2 text-[11px] text-[#9C92A6]">
      <span>
        Generated by {lastMeta.provider} ({lastMeta.model}).
      </span>
      <span className="font-mono uppercase tracking-wide opacity-80">
        {lastMeta.provider}
      </span>
    </div>
  );

  const renderResult = () => {
    if (tool.id === 'document-extractor') {
      return (
        <div className="space-y-4">
          {metaNotice}
          <div className="overflow-x-auto rounded-lg border border-[#261F2E] bg-[#16121B]">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]">
                  <th className="px-4 py-2.5 font-medium">Field</th>
                  <th className="px-4 py-2.5 font-medium">Extracted Value (Editable)</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#261F2E]">
                {extractedRows.map((row, idx) => (
                  <tr key={`${row.field}-${idx}`}>
                    <td className="px-4 py-2.5 font-medium text-[#ECE5F2]">{row.field}</td>
                    <td className="px-4 py-2">
                      <input
                        type="text"
                        value={row.value ?? 'uncertain'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExtractedRows((prev) =>
                            prev.map((r, rIdx) =>
                              rIdx === idx
                                ? {
                                    ...r,
                                    value: val,
                                    status:
                                      !val.trim() || val.trim().toLowerCase() === 'uncertain'
                                        ? 'uncertain'
                                        : 'extracted',
                                  }
                                : r
                            )
                          );
                        }}
                        className="h-8 w-full rounded border border-[#261F2E] bg-[#0B0A0F] px-2 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${
                          row.status === 'uncertain'
                            ? 'bg-amber-500/15 text-amber-200 border border-amber-500/35'
                            : 'bg-[#D4A5FF]/10 text-[#D4A5FF] border border-[#D4A5FF]/35'
                        }`}
                      >
                        {row.status === 'uncertain' ? 'uncertain' : 'verified'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText(JSON.stringify(extractedRows, null, 2), 'Extracted data')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/50"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy JSON
            </button>
            <button
              type="button"
              onClick={() => {
                downloadTextFile(
                  rowsToCsv(extractedRows),
                  `${(extractedDoc?.fileName || 'document').replace(/\.[^.]+$/, '')}-extracted.csv`,
                  'text/csv;charset=utf-8'
                );
                onNotify('CSV exported.');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>
      );
    }

    if (tool.id === 'document-translator') {
      return (
        <div>
          {metaNotice}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#261F2E] bg-[#16121B] p-4">
              <p className="text-xs font-semibold text-[#9C92A6]">{sourceLang} (Source)</p>
              <pre className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#ECE5F2]">
                {combinedSourceText}
              </pre>
            </div>
            <div className="rounded-lg border border-[#D4A5FF]/35 bg-[#16121B] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#D4A5FF]">{targetLang} (Translated)</p>
                <button
                  type="button"
                  onClick={() => copyText(translationOutput, 'Translation')}
                  className="inline-flex items-center gap-1 text-[11px] text-[#9C92A6] hover:text-[#ECE5F2]"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy
                </button>
              </div>
              <pre className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#ECE5F2]">
                {translationOutput}
              </pre>
            </div>
          </div>
        </div>
      );
    }

    if (tool.id === 'contract-analyzer' && contractResult) {
      return (
        <div className="space-y-4">
          {metaNotice}
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-100">
            {contractResult.disclaimer}
          </div>
          <p className="text-xs leading-relaxed text-[#ECE5F2]">{contractResult.rawSummary}</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {contractResult.findings.map((item, idx) => (
              <div
                key={`${item.title}-${idx}`}
                className="rounded-lg border border-[#261F2E] bg-[#16121B] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#D4A5FF]">{item.title}</p>
                  <span className="rounded border border-[#261F2E] bg-[#0B0A0F] px-1.5 py-0.5 text-[10px] text-[#9C92A6]">
                    {item.category}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#ECE5F2]">{item.detail}</p>
                {item.citation && (
                  <p className="mt-1.5 font-mono text-[10px] text-[#D4A5FF]">{item.citation}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (tool.id === 'resume-analyzer' && resumeResult) {
      const sections: Array<{ title: string; items: string[] }> = [
        { title: 'Clarity Notes', items: resumeResult.clarityNotes },
        { title: 'Structure Notes', items: resumeResult.structureNotes },
        { title: 'Grammar & Formatting', items: resumeResult.grammarNotes },
      ];
      if (resumeResult.jdAlignment && resumeResult.jdAlignment.length > 0) {
        sections.push({ title: 'Job Description Alignment', items: resumeResult.jdAlignment });
      }
      return (
        <div className="space-y-4">
          {metaNotice}
          <p className="text-xs leading-relaxed text-[#ECE5F2]">{resumeResult.summary}</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sections.map((sec) => (
              <div
                key={sec.title}
                className="rounded-lg border border-[#261F2E] bg-[#16121B] p-4 text-xs"
              >
                <p className="font-semibold text-[#D4A5FF]">{sec.title}</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[#ECE5F2]/90">
                  {sec.items.length > 0 ? (
                    sec.items.map((note, idx) => <li key={idx}>{note}</li>)
                  ) : (
                    <li className="text-[#9C92A6]">No issues flagged.</li>
                  )}
                </ul>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (tool.id === 'pdf-summary' && summaryOutput) {
      return (
        <div className="space-y-3">
          {metaNotice}
          <pre className="whitespace-pre-wrap rounded-lg border border-[#261F2E] bg-[#16121B] p-4 font-sans text-sm leading-relaxed text-[#ECE5F2]">
            {summaryOutput}
          </pre>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText(summaryOutput, 'Summary')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/50"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Text
            </button>
            <button
              type="button"
              onClick={() => {
                const base = (extractedDoc?.fileName || 'document').replace(/\.[^.]+$/, '');
                downloadTextFile(summaryOutput, `${base}-summary.txt`);
                onNotify(`Downloaded ${base}-summary.txt`);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download .txt
            </button>
            {onSaveDocument && (
              <button
                type="button"
                onClick={() =>
                  onSaveDocument({
                    toolType: tool.id,
                    title: `Summary · ${new Date().toLocaleDateString('en-IN')}`,
                    metadataJson: {
                      kind: 'Summary',
                      mode: summaryMode,
                      excerpt: summaryOutput.slice(0, 500),
                    },
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4A5FF]/40 bg-[#D4A5FF]/10 px-3 text-xs font-medium text-[#D4A5FF] hover:bg-[#D4A5FF]/20"
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Save to Account
              </button>
            )}
          </div>
        </div>
      );
    }

    return null;
  };

  const renderedResult = renderResult();

  return (
    <ToolPageLayout
      breadcrumbs={[
        { label: 'Home', path: '/' },
        { label: 'AI Workspace', path: '/ai' },
        { label: tool.title },
      ]}
      title={tool.title}
      description={tool.description}
      privacyLabel={tool.privacyLabel}
      onNavigate={onNavigate}
      bannerSlot={
        <ConsentBanner
          accepted={consentAccepted}
          onToggleAccepted={setConsentAccepted}
          creditCost={creditCost}
          showLegalDisclaimer={tool.id === 'contract-analyzer'}
        />
      }
      stageSlot={stageSlot}
      settingsSlot={settingsSlot}
      primaryActionLabel={
        tool.id === 'chat-with-pdf'
          ? `Ask Question (${creditCost} ${creditCost === 1 ? 'credit' : 'credits'})`
          : `Run ${tool.title} (${creditCost} ${creditCost === 1 ? 'credit' : 'credits'})`
      }
      primaryActionDisabled={!canRunPrimary || (tool.id === 'chat-with-pdf' && !chatInput.trim())}
      processingButtonLabel={`Running ${tool.title}…`}
      onPrimaryAction={() => {
        void runAiAction();
      }}
      processingStatus={tool.id === 'chat-with-pdf' ? 'idle' : status}
      processingProgress={progress}
      processingLabel={`Analyzing ${tool.title.toLowerCase()} securely`}
      processingDescription="Preparing your results. Only extracted text is shared."
      processingDoneTitle={`${tool.title} complete`}
      processingDoneDescription="Review your results below or download as Text, PDF, or Word."
      errorMessage={errorMessage}
      sidebarNote={
        consentAccepted
          ? 'Ready to analyze securely. Your original file stays on-device.'
          : 'Click "Allow & Continue" above when you are ready to run this tool.'
      }
      resultTitle={`${tool.title} Result`}
      resultSubtitle={
        lastMeta && !lastMeta.demoMode
          ? `Processed securely · Ready to download`
          : 'Generated output ready for export'
      }
      downloadLabel={tool.id === 'document-extractor' ? 'Download Data (.json)' : undefined}
      onReset={resetResults}
      onDownload={
        renderedResult && tool.id === 'document-extractor'
          ? handleExtractorJsonDownload
          : undefined
      }
      resultActionsSlot={
        renderedResult && tool.id !== 'document-extractor' && tool.id !== 'chat-with-pdf' ? (
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[rgba(212,165,255,0.18)] bg-[#16121B] p-1"
            role="group"
            aria-label="Download format options"
          >
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExportAiFormat('txt')}
              className="btn-tactile inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#ECE5F2] hover:bg-[#1B1622] hover:text-[#D4A5FF] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#D4A5FF]" aria-hidden="true" />
              {exportingFormat === 'txt' ? 'Saving…' : 'Text (.txt)'}
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExportAiFormat('pdf')}
              className="btn-mauve-primary inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exportingFormat === 'pdf' ? 'Saving…' : 'PDF (.pdf)'}
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExportAiFormat('docx')}
              className="btn-tactile inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/45 hover:text-[#D4A5FF] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#E288B8]" aria-hidden="true" />
              {exportingFormat === 'docx' ? 'Saving…' : 'Word (.docx)'}
            </button>
          </div>
        ) : undefined
      }
      resultSlot={renderedResult}
    />
  );
}

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type { ExtractedDocumentText, PageText, ScoredChunk, TextChunk } from './types';

// Configure pdfjs-dist worker using Vite-compatible static URL resolution (no external CDN).
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was', 'were',
  'what', 'when', 'where', 'which', 'who', 'will', 'with', 'about', 'into', 'how',
  'does', 'did', 'can', 'could', 'would', 'should', 'tell', 'me', 'please', 'explain',
]);

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts page-mapped text strictly on the client using pdfjs-dist.
 * Also supports plain-text files (.txt, .md) and flags image-only/scanned PDFs.
 */
export async function extractDocumentText(file: File): Promise<ExtractedDocumentText> {
  if (!file || file.size === 0) {
    throw new Error(`"${file?.name || 'Selected file'}" is empty. Please choose a valid file.`);
  }

  const lowerName = file.name.toLowerCase();
  const isImage =
    file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName);

  if (isImage) {
    return {
      pages: [],
      totalPages: 1,
      totalChars: 0,
      isLikelyScanned: true,
      fileName: file.name,
      warnings: [
        'This appears to be an image file. Client-side OCR is not yet enabled; upload a text-based PDF or .txt file to extract text accurately.',
      ],
    };
  }

  const isPlainText =
    file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(lowerName);

  if (isPlainText) {
    const rawText = normalizeWhitespace(await file.text());
    const pages: PageText[] = rawText ? [{ pageNumber: 1, text: rawText }] : [];
    const totalChars = rawText.length;
    return {
      pages,
      totalPages: 1,
      totalChars,
      isLikelyScanned: totalChars === 0,
      fileName: file.name,
      warnings:
        totalChars === 0
          ? ['This text file appears to be empty.']
          : [],
    };
  }

  const data = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data) });

  try {
    const pdf = await loadingTask.promise;
    const pages: PageText[] = [];
    let totalChars = 0;

    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        try {
          const textContent = await page.getTextContent();
          const parts: string[] = [];
          for (const item of textContent.items) {
            if ('str' in item && typeof item.str === 'string') {
              parts.push(item.str);
              if ('hasEOL' in item && item.hasEOL) {
                parts.push('\n');
              } else {
                parts.push(' ');
              }
            }
          }
          const pageText = normalizeWhitespace(parts.join(''));
          pages.push({ pageNumber, text: pageText });
          totalChars += pageText.length;
        } finally {
          page.cleanup();
        }
      }
    } finally {
      await pdf.cleanup();
      await loadingTask.destroy();
    }

    const avgCharsPerPage = pdf.numPages > 0 ? totalChars / pdf.numPages : 0;
    const isLikelyScanned = totalChars < 40 || (pdf.numPages > 1 && avgCharsPerPage < 25);
    const warnings: string[] = [];

    if (isLikelyScanned) {
      warnings.push(
        'Very little selectable text was detected. This PDF appears to be scanned or image-only — OCR is required before AI analysis can produce accurate results.'
      );
    }

    return {
      pages,
      totalPages: pdf.numPages,
      totalChars,
      isLikelyScanned,
      fileName: file.name,
      warnings,
    };
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    const name = error instanceof Error ? error.name : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted')) {
      throw new Error(
        `"${file.name}" is password-protected or encrypted. Remove the password and try again.`
      );
    }
    throw new Error(
      `Could not extract text from "${file.name}". The file may be corrupted or not a valid PDF.`
    );
  }
}

/**
 * Splits page-mapped text into overlapping chunks preserving [Page X] provenance.
 */
export function chunkText(
  pages: PageText[],
  chunkSize = 1000,
  overlap = 150
): TextChunk[] {
  const safeSize = Math.max(200, chunkSize);
  const safeOverlap = Math.max(0, Math.min(overlap, Math.floor(safeSize / 2)));
  const step = safeSize - safeOverlap;
  const chunks: TextChunk[] = [];

  for (const page of pages) {
    const clean = page.text.trim();
    if (!clean) continue;

    if (clean.length <= safeSize) {
      chunks.push({
        id: `p${page.pageNumber}-c0`,
        pageNumber: page.pageNumber,
        text: clean,
        startOffset: 0,
      });
      continue;
    }

    let offset = 0;
    let partIdx = 0;
    while (offset < clean.length) {
      const end = Math.min(clean.length, offset + safeSize);
      const slice = clean.slice(offset, end).trim();
      if (slice) {
        chunks.push({
          id: `p${page.pageNumber}-c${partIdx}`,
          pageNumber: page.pageNumber,
          text: slice,
          startOffset: offset,
        });
        partIdx += 1;
      }
      if (end >= clean.length) break;
      offset += step;
    }
  }

  return chunks;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/**
 * Ranks chunks locally using lightweight BM25 scoring to retrieve relevant
 * passages with page citations before calling /api/ai/chat.
 */
export function scoreChunksBM25(
  chunks: TextChunk[],
  query: string,
  topK = 5
): ScoredChunk[] {
  if (chunks.length === 0) return [];
  const queryTokens = tokenize(query);

  if (queryTokens.length === 0) {
    return chunks.slice(0, topK).map((chunk) => ({ ...chunk, score: 0 }));
  }

  const docTokensList = chunks.map((chunk) => tokenize(chunk.text));
  const totalDocs = chunks.length;
  const avgDocLen =
    docTokensList.reduce((sum, tokens) => sum + tokens.length, 0) / Math.max(1, totalDocs);

  const docFreq = new Map<string, number>();
  for (const tokens of docTokensList) {
    const unique = new Set(tokens);
    for (const token of unique) {
      docFreq.set(token, (docFreq.get(token) ?? 0) + 1);
    }
  }

  const k1 = 1.5;
  const b = 0.75;

  const scored: ScoredChunk[] = chunks.map((chunk, idx) => {
    const tokens = docTokensList[idx];
    const docLen = tokens.length || 1;
    const termFreq = new Map<string, number>();
    for (const token of tokens) {
      termFreq.set(token, (termFreq.get(token) ?? 0) + 1);
    }

    let score = 0;
    for (const qTerm of queryTokens) {
      const tf = termFreq.get(qTerm) ?? 0;
      if (tf === 0) continue;
      const df = docFreq.get(qTerm) ?? 0;
      const idf = Math.log((totalDocs - df + 0.5) / (df + 0.5) + 1);
      const numerator = tf * (k1 + 1);
      const denominator = tf + k1 * (1 - b + b * (docLen / Math.max(1, avgDocLen)));
      score += idf * (numerator / denominator);
    }

    return { ...chunk, score };
  });

  const sorted = scored.sort((a, bScore) => bScore.score - a.score);
  const top = sorted.slice(0, topK);

  // If no lexical overlap at all, return initial context pages so AI still has grounding.
  if (top.every((c) => c.score === 0)) {
    return chunks.slice(0, Math.min(topK, chunks.length)).map((c) => ({ ...c, score: 0 }));
  }

  return top;
}

/**
 * Formats extracted page-mapped text into a compact prompt string bounded by maxChars.
 */
export function formatPagesForPrompt(pages: PageText[], maxChars = 24_000): string {
  let out = '';
  for (const page of pages) {
    if (!page.text.trim()) continue;
    const section = `[Page ${page.pageNumber}]\n${page.text.trim()}\n\n`;
    if (out.length + section.length > maxChars) {
      const remaining = maxChars - out.length;
      if (remaining > 80) {
        out += `${section.slice(0, remaining)}\n...[truncated for size limit]`;
      }
      break;
    }
    out += section;
  }
  return out.trim();
}

/**
 * Generates realistic multi-page sample PDFs purely in browser memory so every AI
 * workspace page can be tested end-to-end without uploading private documents.
 */
export async function createSampleAiPdfFile(toolId: string): Promise<File> {
  const configs: Record<string, { filename: string; pages: Array<{ title: string; lines: string[] }> }> = {
    'document-extractor': {
      filename: 'Vendor-Tax-Invoice-194.pdf',
      pages: [
        {
          title: 'Tax Invoice INV-2026-0194',
          lines: [
            'Vendor: Aarav Design Systems Pvt. Ltd.',
            'Vendor Address: 42 Indiranagar 100ft Rd, Bengaluru 560038',
            'GSTIN: 27AADCA4821M1Z5',
            'Bill To: Northstar Retail Pvt. Ltd.',
            'Invoice Number: INV-2026-0194',
            'Invoice Date: 2026-12-10',
            'Line Item 1: Design System Audit - INR 25,000.00',
            'Line Item 2: Accessibility Workshop - INR 5,500.00',
            'Subtotal: INR 30,500.00',
            'IGST (18%): INR 5,490.00',
            'Total Payable: INR 35,990.00',
            'Payment Terms: Net days not explicitly specified on this copy.',
          ],
        },
      ],
    },
    'resume-analyzer': {
      filename: 'Product-Designer-CV.pdf',
      pages: [
        {
          title: 'Riya Verma - Product Designer',
          lines: [
            'Email: riya.verma@example.com | Location: Bengaluru, India',
            'Summary: Product designer with 4 years building SaaS workflows and design systems.',
            'Experience: Senior Product Designer, Kestrel Labs (2024 - Present)',
            '- Redesigned onboarding flow and simplified billing settings screens.',
            '- Collaborated with React and TypeScript engineers on accessible components.',
            'Experience: UI Designer, Brightline Studio (2022 - 2024)',
            '- Produced responsive dashboards and marketing design tokens.',
          ],
        },
        {
          title: 'Skills and Education',
          lines: [
            'Skills: Figma, Design Systems, Prototyping, WCAG Accessibility, HTML, CSS.',
            'Education: B.Des in Interaction Design, National Institute of Design (2022).',
            'Note: Minor grammar check opportunity — "responsible for creating wireframes and do user testing."',
          ],
        },
      ],
    },
    'contract-analyzer': {
      filename: 'Master-Services-Agreement.pdf',
      pages: [
        {
          title: 'Master Services Agreement - Effective Date',
          lines: [
            'Effective Date: January 1, 2027.',
            'Parties: Studio Kanso Design LLP ("Provider") and Northstar Retail Pvt. Ltd. ("Client").',
            'Section 1 - Scope of Services: Provider shall deliver UI/UX architecture and design documentation.',
            'Section 2 - Fees & Payment Terms: Invoices are issued monthly and due within 15 calendar days.',
            'Late balances accrue 1.5% monthly interest after a 7-day grace period.',
          ],
        },
        {
          title: 'Term, Renewal, and Termination',
          lines: [
            'Section 3 - Initial Term: 12 months commencing on the Effective Date.',
            'Section 4 - Auto-Renewal: Renews automatically for successive 12-month periods unless',
            'either party delivers written notice at least 30 days prior to the end of the current term.',
            'Section 5 - Termination for Convenience: Client may terminate with 30 days written notice',
            'and pay all fees for work completed prior to the termination date.',
          ],
        },
        {
          title: 'Confidentiality and Liability Cap',
          lines: [
            'Section 6 - Confidentiality: Receiving party must protect proprietary data for 3 years.',
            'Section 7 - Limitation of Liability: Total aggregate liability is capped at the fees paid',
            'by Client during the preceding 6-month billing period.',
            'Section 8 - Governing Law: Governed by the laws of Karnataka, India.',
          ],
        },
      ],
    },
  };

  const selected = configs[toolId] ?? {
    filename: 'Quarterly-Strategy-Memo.pdf',
    pages: [
      {
        title: 'Q4 Strategy Memo - Executive Overview',
        lines: [
          'Date: December 18, 2026 | Author: Product Operations Team',
          'Revenue expanded 22% across two core regional segments during Q4 2026.',
          'Primary initiative: launch browser-local PDF utilities with zero file uploads.',
          'Secondary initiative: introduce transparent credit-based AI document tools.',
        ],
      },
      {
        title: 'Operational Milestones & Risks',
        lines: [
          'Operational timeline shifted 2 weeks forward to align with partner security audits.',
          'Key risk: free-tier API rate limits require per-IP throttling and clear error handling.',
          'Payments policy: vendor invoices are settled within 15 calendar days of receipt.',
        ],
      },
      {
        title: 'Next Quarter Action Plan',
        lines: [
          'Milestone 1: Finalize client onboarding checklist by January 15, 2027.',
          'Milestone 2: Publish WCAG AA contrast audit across all dashboard views.',
          'Milestone 3: Review AI credit consumption monthly before scaling provider quotas.',
        ],
      },
    ],
  };

  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  selected.pages.forEach((p, idx) => {
    const page = doc.addPage([595.28, 841.89]);
    const { height } = page.getSize();

    page.drawText(`FOLIOGRID SAMPLE · PAGE ${idx + 1} OF ${selected.pages.length}`, {
      x: 48,
      y: height - 56,
      size: 9,
      font: bold,
      color: rgb(0.15, 0.45, 0.55),
    });

    page.drawText(p.title, {
      x: 48,
      y: height - 88,
      size: 18,
      font: bold,
      color: rgb(0.08, 0.1, 0.14),
    });

    p.lines.forEach((line, lineIdx) => {
      page.drawText(line, {
        x: 48,
        y: height - 135 - lineIdx * 24,
        size: 11,
        font: regular,
        color: rgb(0.2, 0.23, 0.28),
      });
    });
  });

  const bytes = await doc.save();
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  return new File([buffer], selected.filename, { type: 'application/pdf' });
}

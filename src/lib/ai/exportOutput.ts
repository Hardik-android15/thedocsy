import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';

export interface AiExportPayload {
  title: string;
  subtitle?: string;
  /** Clean Markdown-style body text (`#`, `##`, `**bold**`, `- bullet`, `> note`). */
  markdown: string;
  /** Filename base without extension, e.g. `thedocsy-resume-analysis`. */
  fileBaseName: string;
}

interface InlineSegment {
  text: string;
  bold: boolean;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Strips Markdown formatting (`#`, `**`, `__`, `` ` ``, `>`) into clean plain text
 * suitable for Notepad or simple text editors.
 */
export function stripMarkdown(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseBoldSegments(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const regex = /(\*\*[^*]+\*\*|__[^_]+__)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, match.index).replace(/`([^`]+)`/g, '$1'),
        bold: false,
      });
    }
    const inner = match[0].slice(2, -2).replace(/`([^`]+)`/g, '$1');
    segments.push({ text: inner, bold: true });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({
      text: text.slice(lastIndex).replace(/`([^`]+)`/g, '$1'),
      bold: false,
    });
  }

  return segments.length > 0 ? segments : [{ text, bold: false }];
}

function cleanFileSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'thedocsy-output';
}

export function exportAiResultAsTxt(payload: AiExportPayload): string {
  const filename = `${cleanFileSlug(payload.fileBaseName)}.txt`;
  const sections: string[] = [payload.title];
  if (payload.subtitle) sections.push(payload.subtitle);
  sections.push('—'.repeat(Math.min(48, Math.max(18, payload.title.length))));
  sections.push(stripMarkdown(payload.markdown));
  sections.push('');
  sections.push('Generated with TheDocsy by EarthInfo System');

  const blob = new Blob([sections.join('\n')], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

export function exportAiResultAsPdf(payload: AiExportPayload): string {
  const filename = `${cleanFileSlug(payload.fileBaseName)}.pdf`;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 18;

  // Brand top bar
  doc.setFillColor(22, 18, 27);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(212, 165, 255);
  doc.rect(0, 26, pageWidth, 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(236, 229, 242);
  doc.text(payload.title, margin, 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(212, 165, 255);
  doc.text(
    payload.subtitle || 'TheDocsy · by EarthInfo System',
    margin,
    19.5
  );

  let y = 36;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 18;
    }
  };

  const lines = payload.markdown.replace(/\r\n/g, '\n').split('\n');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y += 3;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      ensureSpace(10);
      y += 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(40, 28, 56);
      const text = stripMarkdown(trimmed.slice(3));
      const wrapped = doc.splitTextToSize(text, maxWidth) as string[];
      doc.text(wrapped, margin, y);
      y += wrapped.length * 5.2 + 2;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      ensureSpace(12);
      y += 2.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(22, 18, 27);
      const text = stripMarkdown(trimmed.slice(2));
      const wrapped = doc.splitTextToSize(text, maxWidth) as string[];
      doc.text(wrapped, margin, y);
      y += wrapped.length * 5.8 + 2.5;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const noteText = stripMarkdown(trimmed.slice(2));
      const wrapped = doc.splitTextToSize(noteText, maxWidth - 6) as string[];
      const boxHeight = wrapped.length * 4.5 + 5;
      ensureSpace(boxHeight + 3);
      doc.setFillColor(246, 241, 252);
      doc.setDrawColor(212, 165, 255);
      doc.rect(margin, y - 3.5, maxWidth, boxHeight, 'FD');
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.8);
      doc.setTextColor(65, 48, 86);
      doc.text(wrapped, margin + 3, y + 1);
      y += boxHeight + 2;
      continue;
    }

    const isBullet = /^[-*•]\s+/.test(trimmed);
    const bodyText = isBullet
      ? stripMarkdown(trimmed.replace(/^[-*•]\s+/, ''))
      : stripMarkdown(trimmed);
    const isStrongLine = /^\*\*[^*]+\*\*:?$/.test(trimmed);

    doc.setFont('helvetica', isStrongLine ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(35, 32, 42);

    const indent = isBullet ? 4.5 : 0;
    const wrapped = doc.splitTextToSize(bodyText, maxWidth - indent) as string[];
    ensureSpace(wrapped.length * 4.6 + 2);

    if (isBullet) {
      doc.text('•', margin + 0.5, y);
    }
    doc.text(wrapped, margin + indent, y);
    y += wrapped.length * 4.6 + 1.4;
  }

  // Subtle footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(228, 220, 238);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 110, 134);
    doc.text('TheDocsy by EarthInfo System', margin, pageHeight - 7.5);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7.5, {
      align: 'right',
    });
  }

  doc.save(filename);
  return filename;
}

export async function exportAiResultAsDocx(payload: AiExportPayload): Promise<string> {
  const filename = `${cleanFileSlug(payload.fileBaseName)}.docx`;
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: payload.title,
          bold: true,
          color: '16121B',
          size: 32,
        }),
      ],
    }),
  ];

  if (payload.subtitle) {
    children.push(
      new Paragraph({
        spacing: { after: 220 },
        children: [
          new TextRun({
            text: payload.subtitle,
            color: '6E5B85',
            size: 19,
            italics: true,
          }),
        ],
      })
    );
  }

  const lines = payload.markdown.replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      children.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
      continue;
    }

    if (trimmed.startsWith('# ')) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 180, after: 100 },
          children: parseBoldSegments(trimmed.slice(2)).map(
            (seg) => new TextRun({ text: seg.text, bold: true, size: 26, color: '1B1622' })
          ),
        })
      );
      continue;
    }

    if (trimmed.startsWith('## ')) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 140, after: 80 },
          children: parseBoldSegments(trimmed.slice(3)).map(
            (seg) => new TextRun({ text: seg.text, bold: true, size: 23, color: '3A2850' })
          ),
        })
      );
      continue;
    }

    if (trimmed.startsWith('> ')) {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 120 },
          indent: { left: 280 },
          children: parseBoldSegments(trimmed.slice(2)).map(
            (seg) => new TextRun({ text: seg.text, bold: seg.bold, italics: true, color: '5C4B70', size: 20 })
          ),
        })
      );
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const content = trimmed.replace(/^[-*•]\s+/, '');
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 60 },
          children: parseBoldSegments(content).map(
            (seg) => new TextRun({ text: seg.text, bold: seg.bold, size: 21, color: '241F2B' })
          ),
        })
      );
      continue;
    }

    children.push(
      new Paragraph({
        spacing: { after: 100 },
        children: parseBoldSegments(trimmed).map(
          (seg) => new TextRun({ text: seg.text, bold: seg.bold, size: 21, color: '241F2B' })
        ),
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { before: 280 },
      children: [
        new TextRun({
          text: 'Generated with TheDocsy by EarthInfo System',
          italics: true,
          color: '8A7F96',
          size: 17,
        }),
      ],
    })
  );

  const wordDoc = new Document({
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(wordDoc);
  triggerBlobDownload(blob, filename);
  return filename;
}

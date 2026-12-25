import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  ChevronRight,
  Download,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { ToolDefinition } from '../../data/tools';
import {
  calculateFinancials,
  calculateLineAmounts,
  formatCurrency,
  isValidGSTIN,
  type LineItem,
  type SupportedCurrency,
} from '../../lib/business/calc';
import {
  exportBusinessDocumentPdf,
  type BusinessDocumentType,
} from '../../lib/business/pdfExport';
import { PrivacyBadge } from '../tools/PrivacyBadge';

interface BusinessToolViewProps {
  tool: ToolDefinition;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
  onSaveDocument?: (entry: {
    toolType: string;
    title: string;
    metadataJson: Record<string, unknown>;
  }) => void;
}

const GST_COMPLIANCE_DISCLAIMER =
  'Please verify tax details and compliance requirements with a qualified professional.';

const STORAGE_PREFIX = 'foliogrid:business-draft:v2:';

interface DraftState {
  docNumber: string;
  issueDate: string;
  secondaryDate: string;
  currency: SupportedCurrency;
  sellerName: string;
  sellerAddress: string;
  sellerEmail: string;
  sellerGstin: string;
  clientName: string;
  clientAddress: string;
  clientEmail: string;
  clientGstin: string;
  placeOfSupply: string;
  isInterState: boolean;
  applyTax: boolean;
  items: LineItem[];
  paymentDetails: string;
  paymentMethod: string;
  referenceNumber: string;
  customAmountReceived: string;
  projectDescription: string;
  projectScope: string;
  terms: string;
  notes: string;
}

const DOC_META: Record<
  BusinessDocumentType,
  { heading: string; prefix: string; dateLabel: string; numberLabel: string }
> = {
  'invoice-generator': {
    heading: 'Invoice',
    prefix: 'INV',
    dateLabel: 'Due Date',
    numberLabel: 'Invoice #',
  },
  'gst-invoice': {
    heading: 'GST Tax Invoice',
    prefix: 'GST',
    dateLabel: 'Due Date',
    numberLabel: 'GST Invoice #',
  },
  'quotation-generator': {
    heading: 'Quotation',
    prefix: 'QTN',
    dateLabel: 'Valid Until',
    numberLabel: 'Quotation #',
  },
  'receipt-generator': {
    heading: 'Payment Receipt',
    prefix: 'RCP',
    dateLabel: 'Payment Date',
    numberLabel: 'Receipt #',
  },
  'estimate-generator': {
    heading: 'Project Estimate',
    prefix: 'EST',
    dateLabel: 'Valid Until',
    numberLabel: 'Estimate #',
  },
};

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOffsetDateISO(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createDefaultDraft(docType: BusinessDocumentType): DraftState {
  const meta = DOC_META[docType] ?? DOC_META['invoice-generator'];
  const isGst = docType === 'gst-invoice';
  const isReceipt = docType === 'receipt-generator';
  const isQuoteOrEst =
    docType === 'quotation-generator' || docType === 'estimate-generator';

  return {
    docNumber: `${meta.prefix}-${new Date().getFullYear()}-001`,
    issueDate: getTodayISO(),
    secondaryDate: isReceipt ? getTodayISO() : getOffsetDateISO(15),
    currency: 'INR',
    sellerName: '',
    sellerAddress: '',
    sellerEmail: '',
    sellerGstin: '',
    clientName: '',
    clientAddress: '',
    clientEmail: '',
    clientGstin: '',
    placeOfSupply: '',
    isInterState: isGst,
    applyTax: !isReceipt,
    items: [
      {
        id: 'li-1',
        description: '',
        hsnCode: '',
        quantity: 1,
        unitPrice: 0,
        discountPercentage: 0,
        taxRatePercentage: isGst ? 18 : 0,
      },
    ],
    paymentDetails: '',
    paymentMethod: '',
    referenceNumber: '',
    customAmountReceived: '',
    projectDescription: '',
    projectScope: '',
    terms: isQuoteOrEst
      ? '50% advance to initiate work, remaining 50% on final delivery. Valid until the date shown above.'
      : 'Payment due within 15 days of invoice date. Please quote the document number on transfers.',
    notes: isReceipt
      ? 'Payment received in full with thanks. Retain this receipt for your records.'
      : 'Thank you for your business.',
  };
}

function loadDraftFromStorage(docType: BusinessDocumentType): DraftState {
  const fallback = createDefaultDraft(docType);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${docType}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DraftState>;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
      return fallback;
    }
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export function BusinessToolView({
  tool,
  onNavigate,
  onNotify,
  onSaveDocument,
}: BusinessToolViewProps) {
  const docType = (
    tool.id in DOC_META ? tool.id : 'invoice-generator'
  ) as BusinessDocumentType;
  const docMeta = DOC_META[docType];
  const isGstTool = docType === 'gst-invoice';
  const isReceiptTool = docType === 'receipt-generator';
  const isEstimateTool = docType === 'estimate-generator';
  const isQuoteTool = docType === 'quotation-generator';

  const [draft, setDraft] = useState<DraftState>(() => loadDraftFromStorage(docType));
  const [exportError, setExportError] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  // Switch drafts cleanly when navigating between the 5 Business tools
  useEffect(() => {
    setDraft(loadDraftFromStorage(docType));
    setExportError(null);
    setDraftSavedAt(null);
  }, [docType]);

  // Auto-save draft to localStorage (debounced slightly)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(`${STORAGE_PREFIX}${docType}`, JSON.stringify(draft));
        const now = new Date();
        setDraftSavedAt(
          now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
      } catch {
        // Ignore storage quota errors silently
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft, docType]);

  const updateDraft = (patch: Partial<DraftState>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    if (exportError) setExportError(null);
  };

  const breakdown = useMemo(
    () => calculateFinancials(draft.items, draft.isInterState, draft.applyTax),
    [draft.items, draft.isInterState, draft.applyTax]
  );

  const amountReceivedNumber = useMemo(() => {
    if (!draft.customAmountReceived.trim()) return breakdown.grandTotal;
    const parsed = Number(draft.customAmountReceived);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : breakdown.grandTotal;
  }, [draft.customAmountReceived, breakdown.grandTotal]);

  const sellerGstinValid =
    !isGstTool || !draft.sellerGstin.trim() || isValidGSTIN(draft.sellerGstin);
  const clientGstinValid =
    !isGstTool || !draft.clientGstin.trim() || isValidGSTIN(draft.clientGstin);

  const updateItem = (id: string, patch: Partial<LineItem>) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  const addItem = () => {
    setDraft((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `li-${Date.now()}-${prev.items.length}`,
          description: 'New line item',
          hsnCode: '998314',
          quantity: 1,
          unitPrice: 1000,
          discountPercentage: 0,
          taxRatePercentage: isGstTool ? 18 : 0,
        },
      ],
    }));
  };

  const removeItem = (id: string) => {
    if (draft.items.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
  };

  const handleResetDraft = () => {
    const fresh = createDefaultDraft(docType);
    setDraft(fresh);
    setExportError(null);
    try {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${docType}`);
    } catch {
      // ignore
    }
    onNotify(`${docMeta.heading} draft reset to defaults.`);
  };

  const handleExportPdf = () => {
    setExportError(null);
    if (draft.items.length === 0) {
      setExportError('Add at least one line item before exporting.');
      return;
    }
    if (isGstTool && draft.sellerGstin.trim() && !sellerGstinValid) {
      setExportError('Seller GSTIN format looks invalid. Expected 15 characters (e.g., 29AABCK9214F1Z2).');
      return;
    }
    if (isGstTool && draft.clientGstin.trim() && !clientGstinValid) {
      setExportError('Client GSTIN format looks invalid. Expected 15 characters (e.g., 27AADCN8832P1Z8).');
      return;
    }

    try {
      const filename = exportBusinessDocumentPdf({
        docType,
        heading: docMeta.heading,
        docNumber: draft.docNumber,
        issueDate: draft.issueDate,
        secondaryDateLabel: docMeta.dateLabel,
        secondaryDate: draft.secondaryDate,
        currency: draft.currency,
        sellerName: draft.sellerName,
        sellerAddress: draft.sellerAddress,
        sellerEmail: draft.sellerEmail,
        sellerGstin: draft.sellerGstin,
        clientName: draft.clientName,
        clientAddress: draft.clientAddress,
        clientEmail: draft.clientEmail,
        clientGstin: draft.clientGstin,
        placeOfSupply: draft.placeOfSupply,
        isInterState: draft.isInterState,
        applyTax: draft.applyTax,
        items: draft.items,
        breakdown,
        paymentDetails: isReceiptTool || isEstimateTool || isQuoteTool ? undefined : draft.paymentDetails,
        paymentMethod: isReceiptTool ? draft.paymentMethod : undefined,
        referenceNumber: isReceiptTool ? draft.referenceNumber : undefined,
        amountReceived: isReceiptTool ? amountReceivedNumber : undefined,
        projectDescription: isEstimateTool ? draft.projectDescription : undefined,
        projectScope: isEstimateTool ? draft.projectScope : undefined,
        terms: isQuoteTool || isEstimateTool || docType === 'invoice-generator' ? draft.terms : undefined,
        notes: draft.notes,
        disclaimer: isGstTool ? GST_COMPLIANCE_DISCLAIMER : undefined,
      });
      onNotify(`Downloaded ${filename}`);
    } catch {
      setExportError('Could not generate the PDF file. Please review your fields and try again.');
    }
  };

  const fmt = (val: number) => formatCurrency(val, draft.currency);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-5">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[#9C92A6]">
          <li>
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-[#ECE5F2]">
              Home
            </button>
          </li>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <li>
            <button type="button" onClick={() => onNavigate('/business')} className="hover:text-[#ECE5F2]">
              Business Tools
            </button>
          </li>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <li className="text-[#ECE5F2] font-medium">{tool.title}</li>
        </ol>
      </nav>

      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#261F2E] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
            {tool.title}
          </h1>
          <p className="mt-2 text-sm text-[#9C92A6] sm:text-base">{tool.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {draftSavedAt && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#9C92A6]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#D4A5FF]" aria-hidden="true" />
              Draft saved {draftSavedAt}
            </span>
          )}
          <PrivacyBadge label={tool.privacyLabel} />
        </div>
      </div>

      {/* Main Split: Form Builder + Live Preview Card */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Controls */}
        <div className="min-w-0 space-y-6 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-6 lg:col-span-7">
          {/* Document Meta + Currency */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#9C92A6]">
                {docMeta.numberLabel}
              </label>
              <input
                type="text"
                value={draft.docNumber}
                onChange={(e) => updateDraft({ docNumber: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9C92A6]">Issue Date</label>
              <input
                type="date"
                value={draft.issueDate}
                onChange={(e) => updateDraft({ issueDate: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9C92A6]">
                {docMeta.dateLabel}
              </label>
              <input
                type="date"
                value={draft.secondaryDate}
                onChange={(e) => updateDraft({ secondaryDate: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9C92A6]">Currency</label>
              <select
                value={draft.currency}
                onChange={(e) =>
                  updateDraft({ currency: e.target.value as SupportedCurrency })
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          {/* Seller / Client Details */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#261F2E] pt-5">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">From (Seller)</label>
                <input
                  type="text"
                  value={draft.sellerName}
                  onChange={(e) => updateDraft({ sellerName: e.target.value })}
                  placeholder="Your business or full name"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Seller Address</label>
                <textarea
                  rows={2}
                  value={draft.sellerAddress}
                  onChange={(e) => updateDraft({ sellerAddress: e.target.value })}
                  placeholder="Street, city, state, PIN code"
                  className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-2.5 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Seller Email</label>
                <input
                  type="email"
                  value={draft.sellerEmail}
                  onChange={(e) => updateDraft({ sellerEmail: e.target.value })}
                  placeholder="billing@yourcompany.com"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              {isGstTool && (
                <div>
                  <label className="block text-xs font-medium text-[#9C92A6]">Seller GSTIN</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={draft.sellerGstin}
                    onChange={(e) => updateDraft({ sellerGstin: e.target.value.toUpperCase() })}
                    placeholder="29AABCK9214F1Z2"
                    className={`mt-1.5 h-10 w-full rounded-lg border bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] focus:outline-none ${
                      sellerGstinValid
                        ? 'border-[#261F2E] focus:border-[#D4A5FF]'
                        : 'border-rose-500/70 focus:border-rose-400'
                    }`}
                  />
                  {!sellerGstinValid && (
                    <p className="mt-1 text-[11px] text-rose-400" role="alert">
                      Enter a valid 15-character GSTIN format.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">
                  {isReceiptTool ? 'Payment Received From' : 'Bill To (Client)'}
                </label>
                <input
                  type="text"
                  value={draft.clientName}
                  onChange={(e) => updateDraft({ clientName: e.target.value })}
                  placeholder="Client company or full name"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Client Address</label>
                <textarea
                  rows={2}
                  value={draft.clientAddress}
                  onChange={(e) => updateDraft({ clientAddress: e.target.value })}
                  placeholder="Street, city, state, PIN code"
                  className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-2.5 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Client Email</label>
                <input
                  type="email"
                  value={draft.clientEmail}
                  onChange={(e) => updateDraft({ clientEmail: e.target.value })}
                  placeholder="accounts@client.com"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              {isGstTool && (
                <div>
                  <label className="block text-xs font-medium text-[#9C92A6]">Client GSTIN</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={draft.clientGstin}
                    onChange={(e) => updateDraft({ clientGstin: e.target.value.toUpperCase() })}
                    placeholder="27AADCN8832P1Z8"
                    className={`mt-1.5 h-10 w-full rounded-lg border bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] focus:outline-none ${
                      clientGstinValid
                        ? 'border-[#261F2E] focus:border-[#D4A5FF]'
                        : 'border-rose-500/70 focus:border-rose-400'
                    }`}
                  />
                  {!clientGstinValid && (
                    <p className="mt-1 text-[11px] text-rose-400" role="alert">
                      Enter a valid 15-character GSTIN format.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* GST Place of Supply */}
          {isGstTool && (
            <div className="border-t border-[#261F2E] pt-4">
              <label className="block text-xs font-medium text-[#9C92A6]">Place of Supply</label>
              <input
                type="text"
                value={draft.placeOfSupply}
                onChange={(e) => updateDraft({ placeOfSupply: e.target.value })}
                placeholder="e.g., Maharashtra (27)"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              />
            </div>
          )}

          {/* Receipt-Specific Controls */}
          {isReceiptTool && (
            <div className="grid grid-cols-1 gap-4 border-t border-[#261F2E] pt-5 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Payment Method</label>
                <input
                  type="text"
                  value={draft.paymentMethod}
                  onChange={(e) => updateDraft({ paymentMethod: e.target.value })}
                  placeholder="UPI / Bank Transfer / Card"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Reference #</label>
                <input
                  type="text"
                  value={draft.referenceNumber}
                  onChange={(e) => updateDraft({ referenceNumber: e.target.value })}
                  placeholder="UTR / Transaction ID"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] placeholder:text-[#9C92A6]/60 focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">
                  Amount Received (override)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder={String(breakdown.grandTotal)}
                  value={draft.customAmountReceived}
                  onChange={(e) => updateDraft({ customAmountReceived: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs tabular-nums text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Estimate-Specific Controls */}
          {isEstimateTool && (
            <div className="space-y-3 border-t border-[#261F2E] pt-5">
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">
                  Project Description
                </label>
                <input
                  type="text"
                  value={draft.projectDescription}
                  onChange={(e) => updateDraft({ projectDescription: e.target.value })}
                  placeholder="Brief project summary"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Scope of Work</label>
                <textarea
                  rows={3}
                  value={draft.projectScope}
                  onChange={(e) => updateDraft({ projectScope: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Tax Configuration */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#261F2E] pt-5">
            <label className="flex items-center gap-2 text-xs font-medium text-[#ECE5F2] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.applyTax}
                onChange={(e) => updateDraft({ applyTax: e.target.checked })}
                className="h-4 w-4 accent-[#D4A5FF]"
              />
              Apply GST / Tax breakdown
            </label>

            {draft.applyTax && (
              <div className="inline-flex rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-0.5">
                <button
                  type="button"
                  onClick={() => updateDraft({ isInterState: false })}
                  className={`h-8 rounded-md px-3 text-[11px] font-medium whitespace-nowrap ${
                    !draft.isInterState ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
                  }`}
                >
                  Intra-State (CGST/SGST)
                </button>
                <button
                  type="button"
                  onClick={() => updateDraft({ isInterState: true })}
                  className={`h-8 rounded-md px-3 text-[11px] font-medium whitespace-nowrap ${
                    draft.isInterState ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
                  }`}
                >
                  Inter-State (IGST)
                </button>
              </div>
            )}
          </div>

          {/* Line Items */}
          <div className="border-t border-[#261F2E] pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                Line Items ({draft.currency})
              </h2>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D4A5FF]/40 bg-[#D4A5FF]/10 px-2.5 text-xs font-semibold text-[#D4A5FF] hover:bg-[#D4A5FF]/20"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add row
              </button>
            </div>

            <div className="space-y-3">
              {draft.items.map((item) => (
                <div
                  key={item.id}
                  className="space-y-2.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3"
                >
                  <div className="flex items-end gap-2">
                    <div className="flex-1 min-w-0">
                      <label className="block text-[10px] text-[#9C92A6]">Description</label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                        className="mt-1 h-9 w-full rounded border border-[#261F2E] bg-[#16121B] px-2.5 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                      />
                    </div>
                    {isGstTool && (
                      <div className="w-24 shrink-0">
                        <label className="block text-[10px] text-[#9C92A6]">HSN/SAC</label>
                        <input
                          type="text"
                          value={item.hsnCode ?? ''}
                          onChange={(e) => updateItem(item.id, { hsnCode: e.target.value })}
                          className="mt-1 h-9 w-full rounded border border-[#261F2E] bg-[#16121B] px-2 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={draft.items.length <= 1}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#261F2E] text-[#9C92A6] hover:text-rose-400 disabled:opacity-30"
                      aria-label="Remove line item"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <label className="block text-[10px] text-[#9C92A6]">Qty</label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(item.id, { quantity: Number(e.target.value) || 0 })
                        }
                        className="mt-1 h-9 w-full rounded border border-[#261F2E] bg-[#16121B] px-2 font-mono text-xs tabular-nums text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9C92A6]">
                        Unit Price ({draft.currency})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateItem(item.id, { unitPrice: Number(e.target.value) || 0 })
                        }
                        className="mt-1 h-9 w-full rounded border border-[#261F2E] bg-[#16121B] px-2 font-mono text-xs tabular-nums text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9C92A6]">Discount %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={item.discountPercentage ?? 0}
                        onChange={(e) =>
                          updateItem(item.id, {
                            discountPercentage: Number(e.target.value) || 0,
                          })
                        }
                        className="mt-1 h-9 w-full rounded border border-[#261F2E] bg-[#16121B] px-2 font-mono text-xs tabular-nums text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9C92A6]">Tax %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        disabled={!draft.applyTax}
                        value={item.taxRatePercentage ?? 0}
                        onChange={(e) =>
                          updateItem(item.id, {
                            taxRatePercentage: Number(e.target.value) || 0,
                          })
                        }
                        className="mt-1 h-9 w-full rounded border border-[#261F2E] bg-[#16121B] px-2 font-mono text-xs tabular-nums text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none disabled:opacity-40"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Payment Details / Terms / Notes */}
          <div className="space-y-4 border-t border-[#261F2E] pt-5">
            {(docType === 'invoice-generator' || isGstTool) && (
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">Payment Details</label>
                <textarea
                  rows={2}
                  value={draft.paymentDetails}
                  onChange={(e) => updateDraft({ paymentDetails: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
            )}

            {(isQuoteTool || isEstimateTool || docType === 'invoice-generator') && (
              <div>
                <label className="block text-xs font-medium text-[#9C92A6]">
                  Terms &amp; Conditions
                </label>
                <textarea
                  rows={2}
                  value={draft.terms}
                  onChange={(e) => updateDraft({ terms: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#9C92A6]">Notes</label>
              <textarea
                rows={2}
                value={draft.notes}
                onChange={(e) => updateDraft({ notes: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              />
            </div>
          </div>

          {/* Required GST Disclaimer */}
          {isGstTool && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-100">
              {GST_COMPLIANCE_DISCLAIMER}
            </div>
          )}

          <div className="flex justify-end border-t border-[#261F2E] pt-4">
            <button
              type="button"
              onClick={handleResetDraft}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs font-medium text-[#9C92A6] hover:border-[#D4A5FF]/50 hover:text-[#ECE5F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Draft
            </button>
          </div>
        </div>

        {/* Live Document Preview Card */}
        <div className="min-w-0 lg:col-span-5">
          <div className="sticky top-24 rounded-xl border border-[#261F2E] bg-[#1B1622] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-[#261F2E] pb-4">
              <div>
                <p className="text-[11px] font-medium text-[#D4A5FF]">Live Preview</p>
                <h2 className="mt-0.5 font-display text-lg font-bold text-[#ECE5F2]">
                  {docMeta.heading}
                </h2>
                <p className="font-mono text-xs text-[#9C92A6] tabular-nums">
                  {draft.docNumber}
                </p>
              </div>
              <div className="text-right text-[11px] text-[#9C92A6] font-mono tabular-nums">
                <p>Issued: {draft.issueDate}</p>
                <p>
                  {docMeta.dateLabel}: {draft.secondaryDate}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[10px] text-[#9C92A6]">From</p>
                <p className="mt-0.5 font-semibold text-[#ECE5F2]">{draft.sellerName}</p>
                {draft.sellerAddress && (
                  <p className="mt-0.5 whitespace-pre-line text-[10px] text-[#9C92A6]">
                    {draft.sellerAddress}
                  </p>
                )}
                {isGstTool && draft.sellerGstin && (
                  <p className="mt-0.5 font-mono text-[10px] text-[#9C92A6]">
                    GSTIN: {draft.sellerGstin}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[10px] text-[#9C92A6]">
                  {isReceiptTool ? 'Received From' : 'Bill To'}
                </p>
                <p className="mt-0.5 font-semibold text-[#ECE5F2]">{draft.clientName}</p>
                {draft.clientAddress && (
                  <p className="mt-0.5 whitespace-pre-line text-[10px] text-[#9C92A6]">
                    {draft.clientAddress}
                  </p>
                )}
                {isGstTool && draft.clientGstin && (
                  <p className="mt-0.5 font-mono text-[10px] text-[#9C92A6]">
                    GSTIN: {draft.clientGstin}
                  </p>
                )}
              </div>
            </div>

            {isGstTool && draft.placeOfSupply && (
              <p className="mt-3 rounded border border-[#261F2E] bg-[#16121B] px-2.5 py-1.5 text-[11px] text-[#9C92A6]">
                Place of supply: <span className="text-[#ECE5F2]">{draft.placeOfSupply}</span> ·{' '}
                {draft.isInterState ? 'IGST' : 'CGST + SGST'}
              </p>
            )}

            {isReceiptTool && (
              <div className="mt-3 rounded-lg border border-[#261F2E] bg-[#16121B] p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#9C92A6]">Method</span>
                  <span className="text-[#ECE5F2]">{draft.paymentMethod || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9C92A6]">Reference #</span>
                  <span className="font-mono text-[#ECE5F2]">{draft.referenceNumber || '-'}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span className="text-[#9C92A6]">Amount Received</span>
                  <span className="font-mono text-[#D4A5FF] tabular-nums">
                    {fmt(amountReceivedNumber)}
                  </span>
                </div>
              </div>
            )}

            {isEstimateTool && draft.projectDescription && (
              <p className="mt-3 text-[11px] text-[#9C92A6]">
                <span className="font-semibold text-[#ECE5F2]">Project:</span>{' '}
                {draft.projectDescription}
              </p>
            )}

            <div className="mt-5 overflow-x-auto border-t border-[#261F2E] pt-3">
              <table className="w-full min-w-[260px] text-xs">
                <thead>
                  <tr className="text-left text-[#9C92A6]">
                    <th className="pb-2 font-medium">Description</th>
                    <th className="pb-2 text-right font-medium">Qty</th>
                    <th className="pb-2 text-right font-medium">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#261F2E]/60 text-[#ECE5F2]">
                  {draft.items.map((item) => {
                    const line = calculateLineAmounts(item, draft.applyTax);
                    return (
                      <tr key={item.id}>
                        <td className="py-2 pr-2">
                          <p>{item.description}</p>
                          {(item.discountPercentage ?? 0) > 0 && (
                            <p className="text-[10px] text-[#9C92A6]">
                              Disc {item.discountPercentage}%
                            </p>
                          )}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-[#9C92A6]">
                          {item.quantity}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {fmt(line.lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-1.5 border-t border-[#261F2E] pt-4 text-xs">
              <div className="flex justify-between text-[#9C92A6]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#ECE5F2]">
                  {fmt(breakdown.subtotal)}
                </span>
              </div>
              {breakdown.totalDiscount > 0 && (
                <>
                  <div className="flex justify-between text-[#9C92A6]">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums text-[#ECE5F2]">
                      − {fmt(breakdown.totalDiscount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#9C92A6]">
                    <span>Taxable Amount</span>
                    <span className="font-mono tabular-nums text-[#ECE5F2]">
                      {fmt(breakdown.taxableAmount)}
                    </span>
                  </div>
                </>
              )}
              {draft.applyTax && !draft.isInterState && (
                <>
                  <div className="flex justify-between text-[#9C92A6]">
                    <span>CGST</span>
                    <span className="font-mono tabular-nums text-[#ECE5F2]">
                      {fmt(breakdown.cgst)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#9C92A6]">
                    <span>SGST</span>
                    <span className="font-mono tabular-nums text-[#ECE5F2]">
                      {fmt(breakdown.sgst)}
                    </span>
                  </div>
                </>
              )}
              {draft.applyTax && draft.isInterState && (
                <div className="flex justify-between text-[#9C92A6]">
                  <span>IGST</span>
                  <span className="font-mono tabular-nums text-[#ECE5F2]">
                    {fmt(breakdown.igst)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#261F2E] pt-2.5 text-sm font-bold text-[#ECE5F2]">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums text-[#D4A5FF]">
                  {fmt(breakdown.grandTotal)}
                </span>
              </div>
            </div>

            {draft.notes && (
              <p className="mt-4 text-[11px] leading-relaxed text-[#9C92A6]">{draft.notes}</p>
            )}

            {isGstTool && (
              <p className="mt-3 text-[10px] italic leading-relaxed text-amber-200/80">
                {GST_COMPLIANCE_DISCLAIMER}
              </p>
            )}

            {exportError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{exportError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportPdf}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg btn-mauve-primary px-4 text-xs font-semibold transition-colors"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download {docMeta.heading} PDF
            </button>
            {onSaveDocument && (
              <button
                type="button"
                onClick={() =>
                  onSaveDocument({
                    toolType: docType,
                    title: `${draft.docNumber || docMeta.prefix} · ${draft.clientName || 'Client'}`,
                    metadataJson: {
                      kind: docMeta.heading,
                      docNumber: draft.docNumber,
                      issueDate: draft.issueDate,
                      currency: draft.currency,
                      clientName: draft.clientName,
                      grandTotal: breakdown.grandTotal,
                      itemCount: draft.items.length,
                    },
                  })
                }
                className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#261F2E] bg-[#16121B] px-4 text-xs font-medium text-[#D4A5FF] hover:border-[#D4A5FF]/60 transition-colors"
              >
                <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                Save Metadata to Account
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

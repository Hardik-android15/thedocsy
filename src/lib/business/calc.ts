export type SupportedCurrency = 'INR' | 'USD' | 'EUR';

export interface LineItem {
  id: string;
  description: string;
  hsnCode?: string;
  quantity: number;
  unitPrice: number;
  discountPercentage?: number;
  taxRatePercentage?: number;
}

export interface FinancialBreakdown {
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  totalTax: number;
  cgst: number;
  sgst: number;
  igst: number;
  grandTotal: number;
}

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/**
 * Rounds a number to 2 decimal places using half-away-from-zero style
 * adjustment to guard against binary floating-point artifacts (e.g. 1.005 -> 1.01).
 */
export function roundToTwo(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}

/**
 * Computes line-level subtotal, discount, taxable value, and tax deterministically.
 */
export function calculateLineAmounts(
  item: LineItem,
  applyTax: boolean = true
): {
  rawLine: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  lineTotal: number;
} {
  const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
  const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
  const discPct =
    item.discountPercentage && Number.isFinite(item.discountPercentage) && item.discountPercentage > 0
      ? Math.min(100, item.discountPercentage)
      : 0;
  const taxPct =
    applyTax &&
    item.taxRatePercentage &&
    Number.isFinite(item.taxRatePercentage) &&
    item.taxRatePercentage > 0
      ? Math.min(100, item.taxRatePercentage)
      : 0;

  const rawLine = roundToTwo(qty * price);
  const discountAmount = discPct > 0 ? roundToTwo(rawLine * (discPct / 100)) : 0;
  const taxableAmount = roundToTwo(rawLine - discountAmount);
  const taxAmount = taxPct > 0 ? roundToTwo(taxableAmount * (taxPct / 100)) : 0;
  const lineTotal = roundToTwo(taxableAmount + taxAmount);

  return { rawLine, discountAmount, taxableAmount, taxAmount, lineTotal };
}

/**
 * Deterministic financial arithmetic matching PRD Section 4.3.
 * Rounds every intermediate and final monetary value to 2 decimal places
 * and guarantees cgst + sgst === totalTax for intra-state GST.
 */
export function calculateFinancials(
  items: LineItem[],
  isInterState: boolean = false,
  applyTax: boolean = true
): FinancialBreakdown {
  let subtotal = 0;
  let totalDiscount = 0;
  let taxableAmount = 0;
  let totalTax = 0;

  for (const item of items) {
    const line = calculateLineAmounts(item, applyTax);
    subtotal = roundToTwo(subtotal + line.rawLine);
    totalDiscount = roundToTwo(totalDiscount + line.discountAmount);
    taxableAmount = roundToTwo(taxableAmount + line.taxableAmount);
    totalTax = roundToTwo(totalTax + line.taxAmount);
  }

  const cgst = isInterState ? 0 : roundToTwo(totalTax / 2);
  const sgst = isInterState ? 0 : roundToTwo(totalTax - cgst);
  const igst = isInterState ? totalTax : 0;
  const grandTotal = roundToTwo(taxableAmount + totalTax);

  return {
    subtotal,
    totalDiscount,
    taxableAmount,
    totalTax,
    cgst,
    sgst,
    igst,
    grandTotal,
  };
}

export function isValidGSTIN(gstin: string): boolean {
  const normalized = gstin.trim().toUpperCase();
  if (!normalized) return false;
  return GSTIN_REGEX.test(normalized);
}

export function formatCurrency(
  amount: number,
  currency: SupportedCurrency = 'INR'
): string {
  const locale =
    currency === 'INR' ? 'en-IN' : currency === 'EUR' ? 'de-DE' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundToTwo(amount));
}

/**
 * PDF-safe currency formatter using ASCII codes (standard jsPDF Helvetica lacks
 * the Unicode U+20B9 Rupee glyph).
 */
export function formatCurrencyAscii(
  amount: number,
  currency: SupportedCurrency = 'INR'
): string {
  const locale =
    currency === 'INR' ? 'en-IN' : currency === 'EUR' ? 'en-US' : 'en-US';
  const formattedNumber = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundToTwo(amount));
  return `${currency} ${formattedNumber}`;
}

export function formatINR(amount: number): string {
  return formatCurrency(amount, 'INR');
}

export function formatINRCompact(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

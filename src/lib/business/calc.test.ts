import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateFinancials,
  formatCurrency,
  isValidGSTIN,
  type LineItem,
} from './calc.ts';

describe('calculateFinancials', () => {
  it('computes a single item without discount or tax', () => {
    const items: LineItem[] = [
      { id: '1', description: 'Consulting', quantity: 2, unitPrice: 1500 },
    ];
    const result = calculateFinancials(items, false);
    assert.deepEqual(result, {
      subtotal: 3000,
      totalDiscount: 0,
      taxableAmount: 3000,
      totalTax: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      grandTotal: 3000,
    });
  });

  it('computes intra-state GST (CGST + SGST split) accurately', () => {
    const items: LineItem[] = [
      {
        id: '1',
        description: 'Design System',
        quantity: 1,
        unitPrice: 10000,
        taxRatePercentage: 18,
      },
    ];
    const result = calculateFinancials(items, false);
    assert.deepEqual(result, {
      subtotal: 10000,
      totalDiscount: 0,
      taxableAmount: 10000,
      totalTax: 1800,
      cgst: 900,
      sgst: 900,
      igst: 0,
      grandTotal: 11800,
    });
  });

  it('computes inter-state GST (IGST only) accurately', () => {
    const items: LineItem[] = [
      {
        id: '1',
        description: 'Web Platform Development',
        quantity: 1,
        unitPrice: 25000,
        discountPercentage: 10,
        taxRatePercentage: 18,
      },
    ];
    const result = calculateFinancials(items, true);
    assert.deepEqual(result, {
      subtotal: 25000,
      totalDiscount: 2500,
      taxableAmount: 22500,
      totalTax: 4050,
      cgst: 0,
      sgst: 0,
      igst: 4050,
      grandTotal: 26550,
    });
  });

  it('handles multi-item arrays with mixed discounts and tax rates', () => {
    const items: LineItem[] = [
      {
        id: '1',
        description: 'UI Design',
        quantity: 1,
        unitPrice: 24000,
        discountPercentage: 5, // 1200 off -> 22800 taxable, 18% = 4104
        taxRatePercentage: 18,
      },
      {
        id: '2',
        description: 'Hosting Setup',
        quantity: 2,
        unitPrice: 5500, // 11000 raw, 12% = 1320
        discountPercentage: 0,
        taxRatePercentage: 12,
      },
      {
        id: '3',
        description: 'Exempt Advisory',
        quantity: 1,
        unitPrice: 2000,
        discountPercentage: 10, // 200 off -> 1800 taxable, 0% = 0
        taxRatePercentage: 0,
      },
    ];

    const result = calculateFinancials(items, false);
    assert.equal(result.subtotal, 37000);
    assert.equal(result.totalDiscount, 1400);
    assert.equal(result.taxableAmount, 35600);
    assert.equal(result.totalTax, 5424);
    assert.equal(result.cgst, 2712);
    assert.equal(result.sgst, 2712);
    assert.equal(result.igst, 0);
    assert.equal(result.grandTotal, 41024);
  });

  it('handles empty arrays, zero quantities, and negative prices safely', () => {
    assert.deepEqual(calculateFinancials([]), {
      subtotal: 0,
      totalDiscount: 0,
      taxableAmount: 0,
      totalTax: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      grandTotal: 0,
    });

    const items: LineItem[] = [
      { id: 'z1', description: 'Zero qty', quantity: 0, unitPrice: 500, taxRatePercentage: 18 },
      { id: 'z2', description: 'Neg qty', quantity: -3, unitPrice: 500, taxRatePercentage: 18 },
      { id: 'z3', description: 'Neg price', quantity: 2, unitPrice: -100, taxRatePercentage: 18 },
    ];
    const result = calculateFinancials(items, false);
    assert.equal(result.subtotal, 0);
    assert.equal(result.totalTax, 0);
    assert.equal(result.grandTotal, 0);
  });

  it('handles decimal rounding edge cases with no floating-point drift and exact CGST+SGST sum', () => {
    // 0.1 + 0.2 style drift and odd-paise GST split
    const items: LineItem[] = [
      { id: 'r1', description: 'Item A', quantity: 1, unitPrice: 0.1, taxRatePercentage: 18 },
      { id: 'r2', description: 'Item B', quantity: 1, unitPrice: 0.2, taxRatePercentage: 18 },
      { id: 'r3', description: 'Item C', quantity: 3, unitPrice: 33.33, taxRatePercentage: 5 },
    ];
    const result = calculateFinancials(items, false);
    // 0.10 + 0.20 + 99.99 = 100.29
    assert.equal(result.subtotal, 100.29);
    // taxes: round(0.018)=0.02 + round(0.036)=0.04 + round(4.9995)=5.00 = 5.06
    assert.equal(result.totalTax, 5.06);
    assert.equal(result.cgst + result.sgst, result.totalTax);
    assert.equal(result.grandTotal, 105.35);

    // Odd-paise tax: 1.01 -> CGST 0.51 + SGST 0.50 = 1.01
    const oddItems: LineItem[] = [
      { id: 'odd', description: 'Odd tax', quantity: 1, unitPrice: 20.2, taxRatePercentage: 5 },
    ];
    const oddResult = calculateFinancials(oddItems, false);
    assert.equal(oddResult.totalTax, 1.01);
    assert.equal(oddResult.cgst, 0.51);
    assert.equal(oddResult.sgst, 0.5);
    assert.equal(Number((oddResult.cgst + oddResult.sgst).toFixed(2)), oddResult.totalTax);
  });

  it('caps discount and tax percentages at 100%', () => {
    const items: LineItem[] = [
      {
        id: 'cap',
        description: 'Over discounted',
        quantity: 1,
        unitPrice: 1000,
        discountPercentage: 150,
        taxRatePercentage: 18,
      },
    ];
    const result = calculateFinancials(items);
    assert.equal(result.totalDiscount, 1000);
    assert.equal(result.taxableAmount, 0);
    assert.equal(result.totalTax, 0);
    assert.equal(result.grandTotal, 0);
  });
});

describe('formatCurrency & isValidGSTIN', () => {
  it('formats INR with en-IN grouping by default', () => {
    const formatted = formatCurrency(123456.78);
    assert.match(formatted, /1,23,456\.78/);
  });

  it('formats USD and EUR', () => {
    const usd = formatCurrency(1234.5, 'USD');
    const eur = formatCurrency(1234.5, 'EUR');
    assert.match(usd, /1,234\.50/);
    assert.match(eur, /1\.234,50/);
  });

  it('validates GSTIN format accurately', () => {
    assert.equal(isValidGSTIN('27AADCA4821M1Z5'), true);
    assert.equal(isValidGSTIN('29aabck9214f1z2'), true);
    assert.equal(isValidGSTIN('INVALID'), false);
    assert.equal(isValidGSTIN(''), false);
  });
});

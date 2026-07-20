import { calculateOrderTotals, toDecimalString } from './money';

describe('calculateOrderTotals', () => {
  it('applies discount before tax', () => {
    const totals = calculateOrderTotals({
      items: [
        { quantity: 2, unitPrice: '100.00' },
        { quantity: 1, unitPrice: '50.00' },
      ],
      discountAmount: '50.00',
      taxRate: '7.00',
    });

    expect(toDecimalString(totals.subtotal)).toBe('250.00');
    expect(toDecimalString(totals.discountAmount)).toBe('50.00');
    expect(toDecimalString(totals.taxAmount)).toBe('14.00');
    expect(toDecimalString(totals.total)).toBe('214.00');
  });
});

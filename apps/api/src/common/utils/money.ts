import { Decimal } from '@prisma/client/runtime/library';

export function toDecimalString(value: Decimal | string | number): string {
  if (value instanceof Decimal) {
    return value.toFixed(2);
  }
  return new Decimal(value).toFixed(2);
}

export function toDecimal(value: string | number | Decimal): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

export function calculateOrderTotals(input: {
  items: Array<{ quantity: number; unitPrice: string | Decimal }>;
  discountAmount: string | Decimal;
  taxRate: string | Decimal;
}) {
  const subtotal = input.items.reduce((sum, item) => {
    return sum.plus(toDecimal(item.unitPrice).times(item.quantity));
  }, new Decimal(0));

  const discountAmount = toDecimal(input.discountAmount);
  const taxable = Decimal.max(subtotal.minus(discountAmount), 0);
  const taxRate = toDecimal(input.taxRate);
  const taxAmount = taxable.times(taxRate).dividedBy(100).toDecimalPlaces(2);
  const total = taxable.plus(taxAmount).toDecimalPlaces(2);

  return {
    subtotal: subtotal.toDecimalPlaces(2),
    discountAmount: discountAmount.toDecimalPlaces(2),
    taxRate: taxRate.toDecimalPlaces(2),
    taxAmount,
    total,
  };
}

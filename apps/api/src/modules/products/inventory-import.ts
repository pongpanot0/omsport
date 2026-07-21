export type InventoryImportRow = {
  row: number;
  sku: string;
  branchCode: string;
  quantityOnHand: number;
  reorderLevel?: number;
};

const REQUIRED_HEADERS = [
  'sku',
  'branch_code',
  'quantity_on_hand',
  'reorder_level',
] as const;

function parseCsvLine(line: string) {
  const values: string[] = [];
  let value = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index++) {
    const character = line[index]!;
    if (character === '"') {
      if (inQuotes && line[index + 1] === '"') {
        value += '"';
        index++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (character === ',' && !inQuotes) {
      values.push(value.trim());
      value = '';
    } else {
      value += character;
    }
  }

  if (inQuotes) {
    throw new Error('CSV contains an unclosed quoted value');
  }
  values.push(value.trim());
  return values;
}

export function parseInventoryImportCsv(csv: string): InventoryImportRow[] {
  const lines = csv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
  const headerLine = lines.shift();
  const header = headerLine ? parseCsvLine(headerLine) : undefined;

  if (
    !header ||
    header.length !== REQUIRED_HEADERS.length ||
    !REQUIRED_HEADERS.every((value, index) => header[index] === value)
  ) {
    throw new Error(
      `CSV headers must be: ${REQUIRED_HEADERS.join(',')}`,
    );
  }

  return lines.map((line, index) => {
    const [sku = '', branchCode = '', quantity = '', reorderLevel = ''] =
      parseCsvLine(line);

    return {
      row: index + 2,
      sku,
      branchCode,
      quantityOnHand: Number(quantity),
      ...(reorderLevel === '' ? {} : { reorderLevel: Number(reorderLevel) }),
    };
  });
}

export function validateImportedQuantity(
  quantityOnHand: number,
  reservedQuantity: number,
) {
  if (!Number.isInteger(quantityOnHand) || quantityOnHand < 0) {
    return 'Quantity on hand must be a non-negative integer';
  }
  if (quantityOnHand < reservedQuantity) {
    return `Quantity on hand cannot be below reserved quantity (${reservedQuantity})`;
  }
  return undefined;
}

export function validateImportedReorderLevel(reorderLevel?: number) {
  if (
    reorderLevel !== undefined &&
    (!Number.isInteger(reorderLevel) || reorderLevel < 0)
  ) {
    return 'Reorder level must be a non-negative integer';
  }
  return undefined;
}

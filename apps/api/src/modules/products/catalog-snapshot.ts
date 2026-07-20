import { toDecimalString } from '../../common/utils/money';

export function snapshotCategory(category: {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  deletedAt: Date | null;
}) {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    parentId: category.parentId,
    deletedAt: category.deletedAt ? category.deletedAt.toISOString() : null,
  };
}

export function snapshotProduct(product: {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  unit: string;
  costPrice: unknown;
  sellPrice: unknown;
  imageUrl: string | null;
  status: string;
  deletedAt: Date | null;
}) {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    description: product.description,
    categoryId: product.categoryId,
    unit: product.unit,
    costPrice: toDecimalString(product.costPrice as never),
    sellPrice: toDecimalString(product.sellPrice as never),
    imageUrl: product.imageUrl,
    status: product.status,
    deletedAt: product.deletedAt ? product.deletedAt.toISOString() : null,
  };
}

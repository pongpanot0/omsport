import { Decimal } from '@prisma/client/runtime/library';
import { snapshotCategory, snapshotProduct } from './catalog-snapshot';

describe('catalog-snapshot', () => {
  it('snapshots category fields', () => {
    expect(
      snapshotCategory({
        id: 'c1',
        name: 'Widgets',
        description: 'All widgets',
        parentId: null,
        deletedAt: null,
      }),
    ).toEqual({
      id: 'c1',
      name: 'Widgets',
      description: 'All widgets',
      parentId: null,
      deletedAt: null,
    });
  });

  it('serializes category deletedAt as ISO string', () => {
    const deletedAt = new Date('2026-07-20T12:00:00.000Z');
    expect(
      snapshotCategory({
        id: 'c1',
        name: 'Widgets',
        description: null,
        parentId: null,
        deletedAt,
      }).deletedAt,
    ).toBe('2026-07-20T12:00:00.000Z');
  });

  it('snapshots product prices as strings', () => {
    const snap = snapshotProduct({
      id: 'p1',
      sku: 'SKU-1',
      name: 'Bolt',
      description: null,
      categoryId: 'c1',
      unit: 'unit',
      costPrice: new Decimal(10),
      sellPrice: new Decimal(15),
      imageUrl: null,
      status: 'ACTIVE',
      deletedAt: null,
    });
    expect(snap.costPrice).toBe('10.00');
    expect(snap.sellPrice).toBe('15.00');
    expect(snap.sku).toBe('SKU-1');
    expect(snap.status).toBe('ACTIVE');
    expect(snap.deletedAt).toBeNull();
  });

  it('serializes product deletedAt as ISO string', () => {
    const deletedAt = new Date('2026-07-20T12:00:00.000Z');
    expect(
      snapshotProduct({
        id: 'p1',
        sku: 'SKU-1',
        name: 'Bolt',
        description: null,
        categoryId: 'c1',
        unit: 'unit',
        costPrice: new Decimal(10),
        sellPrice: new Decimal(15),
        imageUrl: null,
        status: 'ACTIVE',
        deletedAt,
      }).deletedAt,
    ).toBe('2026-07-20T12:00:00.000Z');
  });
});

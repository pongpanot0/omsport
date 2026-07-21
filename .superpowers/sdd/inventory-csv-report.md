# Inventory by branch and CSV import report

## Delivered

- Added the protected `/inventory` dashboard page and sidebar navigation.
- Added accessible-branch inventory listing with branch, SKU/name, and low-stock filters.
- Added stock adjustment modal using the existing adjustment API.
- Added inventory CSV template download, filtered export, and multipart import UI.
- Added `POST /inventory/import` for `OWNER`, `ADMIN`, and `MANAGER`.

## Import contract

```csv
sku,branch_code,quantity_on_hand,reorder_level
```

Imports match products by SKU and branches by code within the current organization. They set `quantity_on_hand` absolutely, preserve `reservedQuantity`, and reject rows that would put on-hand stock below reservations. Reorder level is updated only when supplied.

Each successful quantity change records an adjustment movement. A successful batch records `inventory.imported` in both Activity Log and Audit Log. The endpoint reports successful rows and row-level failures without discarding successful rows.

## Verification

- `pnpm --filter @repo/api exec jest src/modules/products/inventory-import.spec.ts --runInBand`
- `pnpm --filter @repo/api typecheck`
- `pnpm --filter @repo/web typecheck`

# Categories manage + Product detail edit (with dual logging)

Date: 2026-07-20  
Status: Approved (conversation); awaiting final spec review

## Goal

1. Add a standalone **Categories** management page in the web app.
2. Allow **editing product details** on the product detail page.
3. Persist every product (and category write) change to **both** Activity Log and Audit Log, with before/after payloads.

## Non-goals

- Nested category tree UI (API `parentId` remains unused in UI for now)
- Bulk edit / import
- Field-level visual diff UI (raw before/after JSON in audit is enough)
- Editing inventory from the product form (stock adjust stays separate)

---

## 1. Categories page

### Route & nav

- Route: `/categories`
- Sidebar item **Categories** (near Products), icon e.g. `Tags` / `FolderTree`
- Add `/categories` to middleware protected prefixes + matcher

### UI (match Products/Customers patterns)

- `PageHeader`: title “Categories”, short description, **New category** action
- `DataTable`: columns — Name, Description, Created, Actions
- Create / Edit via `FormModal` (name required, description optional)
- Archive via `ConfirmDialog` → `DELETE /categories/:id` (soft-delete)
- Empty state when none exist

### Web wiring

Extend `productsApi` (or a thin `categoriesApi` colocated in `business-api.ts`):

- `list` → `GET /categories` (exists)
- `create` → `POST /categories` (exists; ensure `description` / optional `parentId` typed)
- `update` → `PATCH /categories/:id` (exists, not wired)
- `remove` → `DELETE /categories/:id` (exists, not wired)

Hooks: `useCategories`, `useCreateCategory`, `useUpdateCategory`, `useDeleteCategory` under `features/categories` (or extend `use-products` category section — prefer **`features/categories`** for a dedicated page).

### Backend

Category CRUD already exists in `ProductsController` / `ProductsService`.  
Enhance write paths to dual-log (see Logging below): create / update / soft-delete.

Roles unchanged: create/update/delete require `OWNER` | `ADMIN` | `MANAGER`.

---

## 2. Product detail edit

### UI

On `/products/[id]`:

- Replace read-only info card with an **editable form** (same fields as create):
  - sku, name, description, categoryId, unit, costPrice, sellPrice, imageUrl, status
- Save button → `PATCH /products/:id` via `useUpdateProduct` (already added)
- Keep inventory adjust + related orders as today
- Add **Activity** section/tab listing `GET /products/:id/activity` (mirror customers detail)

### API additions

- `GET /products/:id/activity` — `activityLog` rows for `entityType: 'product'` + `entityId`, newest first
- Ensure `ProductsService` injects `AuditLogService` alongside `ActivityLogService`

### Update semantics

- Partial update via existing `UpdateProductSchema`
- SKU uniqueness check remains
- Serialize before snapshot from existing row; after snapshot from updated row (catalog fields only — not full inventory graph)

---

## 3. Dual logging

On **product** create / update / soft-delete and **category** create / update / soft-delete:

| Store | What to write |
|--------|----------------|
| **Activity** | `action`, `entityType`, `entityId`, `summary`, `metadata: { before?, after? }` |
| **Audit** | `action`, `entityType`, `entityId`, `beforeData?`, `afterData?` |

Conventions:

- Create: activity + audit with `after` / `afterData` only
- Update: both before and after
- Soft-delete: before + after (e.g. `deletedAt` / status archive)
- Action strings stay stable: `product.created`, `product.updated`, `product.deleted`, `category.created`, `category.updated`, `category.deleted`
- Before/after payloads: plain serializable catalog fields (ids, names, prices as strings, status). No secrets.

Activity timeline on product detail reads Activity only.  
System-wide Audit Log page already lists Audit rows — product/category writes must appear there after this change.

---

## 4. Files (expected touch list)

**API**

- `apps/api/src/modules/products/products.service.ts` — dual log; `listActivity`
- `apps/api/src/modules/products/products.controller.ts` — `GET products/:id/activity`
- `apps/api/src/modules/products/products.module.ts` — ensure `AuditLogService` available

**Web**

- `apps/web/src/components/layout/dashboard-shell.tsx` — nav item
- `apps/web/src/middleware.ts` — protect `/categories`
- `apps/web/src/lib/business-api.ts` — category update/delete; product activity
- `apps/web/src/features/categories/**` — page client + hooks
- `apps/web/src/app/(dashboard)/categories/page.tsx` (+ loading/error as siblings do)
- `apps/web/src/features/products/components/product-detail-client.tsx` — edit form + activity
- `apps/web/src/features/products/hooks/use-products.ts` — activity query; category hooks may move/split

---

## 5. Error handling

- API conflicts (duplicate category name / SKU) → toast with API message
- Forbidden roles → existing API 403 handling
- Soft-delete of category in use: current API does not block; products keep `categoryId` pointing at soft-deleted row until reassigned — **accept for v1** (no cascade clear)

## 6. Testing

- Manual: create/edit/archive category; appear in product category dropdown
- Manual: edit product fields; Activity tab shows entry; Audit Log page shows `product.updated` with before/after
- No new automated test suite required unless existing product service tests are present and cheap to extend

## Success criteria

- [ ] `/categories` reachable from sidebar; CRUD works for managers+
- [ ] Product detail can update all catalog fields
- [ ] Product/category writes create Activity (with metadata) **and** Audit (with before/after)
- [ ] Product detail shows activity timeline

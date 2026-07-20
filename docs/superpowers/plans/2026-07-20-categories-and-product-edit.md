# Categories + Product Edit Dual Logging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a `/categories` CRUD page and editable product detail, with every catalog write recorded in both Activity (metadata before/after) and Audit (beforeData/afterData).

**Architecture:** Keep catalog writes in existing `ProductsService`. Extract a tiny pure snapshot helper for stable before/after payloads. Web adds `features/categories` (page + hooks) and extends product detail with an edit form + Activity timeline mirroring customers. Dual logging on create/update/soft-delete for products and categories.

**Tech Stack:** NestJS + Prisma, Next.js App Router, TanStack Query, existing shared UI (`DataTable`, `FormModal`, `ConfirmDialog`, `PageHeader`).

**Spec:** `docs/superpowers/specs/2026-07-20-categories-and-product-edit-design.md`

## Global Constraints

- Flat categories only (no nested parent UI); ignore `parentId` in forms.
- Soft-delete category does not cascade-clear product `categoryId` (accept v1).
- Action strings: `product.created|updated|deleted`, `category.created|updated|deleted`.
- Roles for writes unchanged: `OWNER` | `ADMIN` | `MANAGER`.
- Repo currently has **no `.git`** — skip commit steps (or init git only if user asks).
- Prefer reuse over new UI libraries; match Products/Customers patterns.
- No new automated Nest integration suite; unit-test pure snapshot helper only; verify UI manually.

---

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/modules/products/catalog-snapshot.ts` | Pure before/after snapshot for product/category |
| `apps/api/src/modules/products/catalog-snapshot.spec.ts` | Unit tests for snapshots |
| `apps/api/src/modules/products/products.service.ts` | Inject audit; dual-log writes; `listActivity` |
| `apps/api/src/modules/products/products.controller.ts` | `GET products/:id/activity` |
| `apps/web/src/lib/business-api.ts` | Category update/delete; product activity; typed createCategory |
| `apps/web/src/features/categories/hooks/use-categories.ts` | Category query/mutation hooks |
| `apps/web/src/features/categories/components/categories-page-client.tsx` | Categories CRUD UI |
| `apps/web/src/app/(dashboard)/categories/page.tsx` | Route entry |
| `apps/web/src/app/(dashboard)/categories/loading.tsx` | Loading UI |
| `apps/web/src/app/(dashboard)/categories/error.tsx` | Error UI |
| `apps/web/src/components/layout/dashboard-shell.tsx` | Nav item |
| `apps/web/src/middleware.ts` | Protect `/categories` |
| `apps/web/src/features/products/hooks/use-products.ts` | `useProductActivity`; re-export or keep thin `useCategories` wrapping shared hook |
| `apps/web/src/features/products/components/product-detail-client.tsx` | Edit form + Activity tab |

---

### Task 1: Catalog snapshot helper (unit tested)

**Files:**
- Create: `apps/api/src/modules/products/catalog-snapshot.ts`
- Create: `apps/api/src/modules/products/catalog-snapshot.spec.ts`

**Interfaces:**
- Consumes: nothing (pure)
- Produces:
  - `snapshotCategory(category: { id: string; name: string; description: string | null; parentId: string | null; deletedAt: Date | null }): Record<string, unknown>`
  - `snapshotProduct(product: { id: string; sku: string; name: string; description: string | null; categoryId: string | null; unit: string; costPrice: unknown; sellPrice: unknown; imageUrl: string | null; status: string; deletedAt: Date | null }): Record<string, unknown>`
  - Prices as decimal strings via existing `toDecimalString`

- [ ] **Step 1: Write failing tests**

```ts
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

  it('snapshots product prices as strings', () => {
    const snap = snapshotProduct({
      id: 'p1',
      sku: 'SKU-1',
      name: 'Bolt',
      description: null,
      categoryId: 'c1',
      unit: 'unit',
      costPrice: { toFixed: (n: number) => (10).toFixed(n) },
      sellPrice: { toFixed: (n: number) => (15).toFixed(n) },
      imageUrl: null,
      status: 'ACTIVE',
      deletedAt: null,
    });
    expect(snap.costPrice).toBe('10.00');
    expect(snap.sellPrice).toBe('15.00');
    expect(snap.sku).toBe('SKU-1');
    expect(snap.status).toBe('ACTIVE');
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd apps/api && pnpm exec jest src/modules/products/catalog-snapshot.spec.ts -v
```

Expected: FAIL — module not found / cannot find catalog-snapshot

- [ ] **Step 3: Implement helper**

```ts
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
    deletedAt: category.deletedAt,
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
    deletedAt: product.deletedAt,
  };
}
```

- [ ] **Step 4: Run tests — expect PASS**

```bash
cd apps/api && pnpm exec jest src/modules/products/catalog-snapshot.spec.ts -v
```

Expected: PASS

- [ ] **Step 5: Commit (skip if no git)**

```bash
# only if .git exists
git add apps/api/src/modules/products/catalog-snapshot.ts apps/api/src/modules/products/catalog-snapshot.spec.ts
git commit -m "feat(api): add catalog snapshot helper for dual logging"
```

---

### Task 2: Dual-log product + category writes; activity endpoint

**Files:**
- Modify: `apps/api/src/modules/products/products.service.ts`
- Modify: `apps/api/src/modules/products/products.controller.ts`

**Interfaces:**
- Consumes: `snapshotProduct`, `snapshotCategory`, `AuditLogService`, `ActivityLogService`
- Produces: `listActivity(productId: string): Promise<ActivityLog[]>` (with actor, take 100)
- Dual-log on: `createCategory`, `updateCategory`, `softDeleteCategory`, `create`, `update`, `softDelete`

- [ ] **Step 1: Inject `AuditLogService` in `ProductsService` constructor**

```ts
import { AuditLogService } from '../../common/audit/audit-log.service';
import { snapshotCategory, snapshotProduct } from './catalog-snapshot';

constructor(
  private readonly prisma: PrismaService,
  private readonly activity: ActivityLogService,
  private readonly audit: AuditLogService,
) {}
```

(`AuditModule` / `ActivityModule` are `@Global()` — no module import change required.)

- [ ] **Step 2: Add private helper `recordCatalogChange`**

```ts
private async recordCatalogChange(
  tx: TenantTx,
  input: {
    action: string;
    entityType: 'product' | 'category';
    entityId: string;
    summary: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  },
) {
  await this.activity.record(tx, {
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    metadata: {
      ...(input.before !== undefined ? { before: input.before } : {}),
      ...(input.after !== undefined ? { after: input.after } : {}),
    },
  });
  await this.audit.record(tx, {
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    beforeData: input.before,
    afterData: input.after,
  });
}
```

Import `TenantTx` from `../../database/prisma.service` if not already.

- [ ] **Step 3: Wire category writes**

In `createCategory`, after create, replace bare `activity.record` with:

```ts
await this.recordCatalogChange(tx, {
  action: 'category.created',
  entityType: 'category',
  entityId: category.id,
  summary: `Created category ${category.name}`,
  after: snapshotCategory(category),
});
```

In `updateCategory`: snapshot `existing` before update; after update call with before/after.

In `softDeleteCategory`: before = snapshot of `existing`; after = snapshot of returned row (with `deletedAt` set).

- [ ] **Step 4: Wire product writes**

Same pattern for `create` / `update` / `softDelete` using `snapshotProduct`.  
For `update`, snapshot `existing` **before** update (raw prisma row is fine — helper formats prices).

- [ ] **Step 5: Add `listActivity`**

```ts
async listActivity(productId: string) {
  await this.getById(productId);
  const tenant = requireTenantContext();
  return this.prisma.forCurrentTenant(async (tx) => {
    return tx.activityLog.findMany({
      where: {
        organizationId: tenant.organizationId,
        entityType: 'product',
        entityId: productId,
      },
      include: {
        actor: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  });
}
```

- [ ] **Step 6: Controller route** (place near other `products/:id` routes)

```ts
@Get('products/:id/activity')
@ApiOperation({ summary: 'Product activity timeline' })
listActivity(@Param('id', ParseUUIDPipe) id: string) {
  return this.products.listActivity(id);
}
```

- [ ] **Step 7: Typecheck API**

```bash
cd apps/api && pnpm typecheck
```

Expected: no errors related to products module

- [ ] **Step 8: Commit (skip if no git)**

```bash
git add apps/api/src/modules/products/products.service.ts apps/api/src/modules/products/products.controller.ts
git commit -m "feat(api): dual-log catalog writes and product activity endpoint"
```

---

### Task 3: Web API client + category/product hooks

**Files:**
- Modify: `apps/web/src/lib/business-api.ts`
- Create: `apps/web/src/features/categories/hooks/use-categories.ts`
- Modify: `apps/web/src/features/products/hooks/use-products.ts`

**Interfaces:**
- Consumes: `CreateCategoryInput`, `UpdateCategoryInput`, `ActivityLog` from `@repo/types`
- Produces:
  - `productsApi.updateCategory(id, body)`, `productsApi.removeCategory(id)`, `productsApi.activity(id)`
  - `useCategories`, `useCreateCategory`, `useUpdateCategory`, `useDeleteCategory`
  - `useProductActivity(id)`

- [ ] **Step 1: Extend `productsApi` in `business-api.ts`**

Ensure imports include `CreateCategoryInput`, `UpdateCategoryInput`, `ActivityLog`.

```ts
createCategory: (body: CreateCategoryInput) =>
  apiClient<Category>('/categories', { method: 'POST', body }),
updateCategory: (id: string, body: UpdateCategoryInput) =>
  apiClient<Category>(`/categories/${id}`, { method: 'PATCH', body }),
removeCategory: (id: string) =>
  apiClient<Category>(`/categories/${id}`, { method: 'DELETE' }),
activity: (id: string) =>
  apiClient<ActivityLog[]>(`/products/${id}/activity`),
```

Keep existing `categories()` list helper.

- [ ] **Step 2: Create `use-categories.ts`**

Mirror `use-products` mutation invalidation pattern:

```ts
'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type {
  Category,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@repo/types';
import { productsApi } from '@/lib/business-api';

export const categoryKeys = {
  all: ['categories'] as const,
  lists: () => [...categoryKeys.all, 'list'] as const,
};

export function useCategories() {
  return useQuery({
    queryKey: categoryKeys.lists(),
    queryFn: () => productsApi.categories(),
  });
}

export function useCreateCategory(
  options?: Omit<
    UseMutationOptions<Category, Error, CreateCategoryInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: productsApi.createCategory,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: categoryKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useUpdateCategory(
  options?: Omit<
    UseMutationOptions<
      Category,
      Error,
      { id: string; body: UpdateCategoryInput }
    >,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ id, body }) => productsApi.updateCategory(id, body),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: categoryKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useDeleteCategory(
  options?: Omit<UseMutationOptions<Category, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (id) => productsApi.removeCategory(id),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: categoryKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}
```

- [ ] **Step 3: Update product hooks**

1. Change existing `useCategories` in `use-products.ts` to re-export from `@/features/categories/hooks/use-categories` **or** implement as thin wrapper using `categoryKeys` so Products page keeps working and shares cache.
2. Add:

```ts
export function useProductActivity(id: string) {
  return useQuery({
    queryKey: [...productKeys.detail(id), 'activity'],
    queryFn: () => productsApi.activity(id),
    enabled: !!id,
  });
}
```

3. In `useUpdateProduct` `onSuccess`, also invalidate `[...productKeys.detail(id), 'activity']`.

Preferred: delete duplicate `productKeys.categories` query and have `products-page-client` import `useCategories` from categories feature (one-line import change in Task 5 if not done here).

- [ ] **Step 4: Commit (skip if no git)**

```bash
git add apps/web/src/lib/business-api.ts apps/web/src/features/categories/hooks/use-categories.ts apps/web/src/features/products/hooks/use-products.ts
git commit -m "feat(web): wire category mutations and product activity API"
```

---

### Task 4: Categories page + nav + middleware

**Files:**
- Create: `apps/web/src/features/categories/components/categories-page-client.tsx`
- Create: `apps/web/src/app/(dashboard)/categories/page.tsx`
- Create: `apps/web/src/app/(dashboard)/categories/loading.tsx`
- Create: `apps/web/src/app/(dashboard)/categories/error.tsx`
- Modify: `apps/web/src/components/layout/dashboard-shell.tsx`
- Modify: `apps/web/src/middleware.ts`

**Interfaces:**
- Consumes: category hooks from Task 3
- Produces: `/categories` UI reachable from sidebar

- [ ] **Step 1: Build `CategoriesPageClient`**

Pattern after products list (simpler — no pagination):

- State: `createOpen`, `editCategory: Category | null`, `deleteId: string | null`, form `{ name, description }`
- Table columns: Name, Description, Created (`toLocaleString`), Actions (Edit + Archive)
- `FormModal` for create and edit (reuse same form; title differs)
- `ConfirmDialog` for archive
- Mutations toast success/error via `ApiError`

Key create mutate payload:

```ts
createMutation.mutate({
  name: form.name.trim(),
  description: form.description.trim() || null,
});
```

Edit:

```ts
updateMutation.mutate({
  id: editCategory.id,
  body: {
    name: form.name.trim(),
    description: form.description.trim() || null,
  },
});
```

- [ ] **Step 2: Route files**

`page.tsx`:

```tsx
import { Suspense } from 'react';
import { CategoriesPageClient } from '@/features/categories/components/categories-page-client';

export default function CategoriesPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <CategoriesPageClient />
    </Suspense>
  );
}
```

Copy `loading.tsx` / `error.tsx` from products (rename titles if any).

- [ ] **Step 3: Nav**

In `dashboard-shell.tsx`, import `Tags` from `lucide-react`, add after Products:

```ts
{ href: '/categories', label: 'Categories', icon: Tags },
```

- [ ] **Step 4: Middleware**

Add `'/categories'` to `protectedPrefixes` and `'/categories/:path*'` to `matcher`.

- [ ] **Step 5: Manual check**

1. Open `/categories` from sidebar  
2. Create category → appears in table  
3. Edit name → updates  
4. Archive → disappears from list  
5. Product create form category dropdown includes the new category (after refresh/invalidate)

- [ ] **Step 6: Commit (skip if no git)**

```bash
git add apps/web/src/features/categories apps/web/src/app/\(dashboard\)/categories apps/web/src/components/layout/dashboard-shell.tsx apps/web/src/middleware.ts
git commit -m "feat(web): add categories management page"
```

---

### Task 5: Product detail edit form + Activity tab

**Files:**
- Modify: `apps/web/src/features/products/components/product-detail-client.tsx`
- Modify: `apps/web/src/features/products/components/products-page-client.tsx` (import `useCategories` from categories feature if still local)

**Interfaces:**
- Consumes: `useUpdateProduct`, `useProductActivity`, `useCategories`
- Produces: editable catalog fields; Activity timeline on detail

- [ ] **Step 1: Add tabs `Overview | Inventory | Orders | Activity`** (or keep inventory/orders layout and add Activity section — prefer tabs like customers: `Overview`, `Stock`, `Orders`, `Activity`)

Minimal acceptable layout if full tab refactor is large:

- Keep current stock/orders cards
- Replace Product information card with editable form
- Add Activity card below information

- [ ] **Step 2: Editable form state**

When `productQuery.data` loads, sync local form (useEffect):

```ts
type ProductForm = {
  sku: string;
  name: string;
  description: string;
  categoryId: string;
  unit: string;
  costPrice: string;
  sellPrice: string;
  imageUrl: string;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
};
```

Save:

```ts
updateMutation.mutate({
  sku: form.sku,
  name: form.name,
  description: form.description || null,
  categoryId: form.categoryId || null,
  unit: form.unit || 'unit',
  costPrice: form.costPrice || '0',
  sellPrice: form.sellPrice || '0',
  imageUrl: form.imageUrl || null,
  status: form.status,
});
```

Remove the status-only select from earlier work; status lives in the form.

- [ ] **Step 3: Activity list**

```tsx
{activityQuery.isLoading ? (
  <p className="text-sm text-muted-foreground">Loading activity…</p>
) : (activityQuery.data?.length ?? 0) === 0 ? (
  <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
) : (
  <ul className="space-y-3">
    {activityQuery.data!.map((entry) => (
      <li key={entry.id} className="border-b pb-3 text-sm last:border-0">
        <p className="font-medium">{entry.summary}</p>
        <p className="text-xs text-muted-foreground">
          {new Date(entry.createdAt).toLocaleString()}
          {entry.actor
            ? ` · ${entry.actor.firstName} ${entry.actor.lastName}`
            : ''}
        </p>
      </li>
    ))}
  </ul>
)}
```

Match `ActivityLog` type fields used by customer detail (inspect customer Activity markup and copy structure).

- [ ] **Step 4: Manual check**

1. Edit product name/price/status → Save succeeds  
2. Activity list shows `Updated product …`  
3. `/audit-log` shows `product.updated` with before/after JSON  
4. Create category on `/categories` → Audit shows `category.created`  
5. New Active product still selectable on New Order items

- [ ] **Step 5: Commit (skip if no git)**

```bash
git add apps/web/src/features/products/components/product-detail-client.tsx apps/web/src/features/products/components/products-page-client.tsx
git commit -m "feat(web): editable product detail with activity timeline"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| `/categories` + sidebar | Task 4 |
| Category CRUD UI + API client | Tasks 3–4 |
| Middleware protect `/categories` | Task 4 |
| Product detail editable fields | Task 5 |
| Dual activity + audit logging | Tasks 1–2 |
| `GET /products/:id/activity` + UI | Tasks 2, 3, 5 |
| Flat categories / no nested UI | Tasks 3–4 |
| Manual verification | Tasks 4–5 |

## Self-review notes

- No TBD placeholders.
- Snapshot helper types align with usage in `recordCatalogChange`.
- `useCategories` cache key unified under `categoryKeys` so product form and categories page stay in sync.
- Commit steps explicitly skippable (no git in workspace).

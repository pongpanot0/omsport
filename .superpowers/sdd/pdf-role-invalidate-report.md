# PDF invoice, product cache invalidation, and demo personas

## Shipped

- Order detail pages now have a **Print / Save PDF** action. It opens the browser print dialog with a print-only invoice containing the order number, customer, branch, line items, quantities, unit prices, subtotals, tax, total, status, and creation date. It uses the already-fetched tenant-scoped order data; no new API endpoint or PDF dependency was added.
- Category create, update, and delete mutations now invalidate both category and `['products']` query caches, so product rows that embed category names refresh.
- The login form has quick-fill buttons for Owner, Admin, Manager, and Staff. The idempotent seed now creates `admin@example.com` and `manager@example.com`, and grants all non-owner demo users access to every demo branch.

## How to demo

1. Run `pnpm --filter @repo/api prisma:seed` after migrations to ensure all four personas exist.
2. Open `/login`, select a **Demo persona** button, and submit the filled form. All accounts use password `Demo1234!` and organization slug `abc-distribution`.
3. Open any order detail and select **Print / Save PDF**. In the browser dialog, choose **Save as PDF** or print.
4. Rename or archive a category, then return to a product list/detail that displays category data; TanStack Query refetches the product cache.

## Limitations

- The invoice is intentionally browser-print based. PDF rendering, page setup, and file destination are controlled by the browser; there is no server-side PDF endpoint or persisted invoice file.
- Demo persona buttons only fill the real login form. They do not bypass authentication or impersonate a user.
- The web package has no configured automated UI test runner. Web/API TypeScript typechecks pass; existing API test coverage is not specific to these UI and seed changes.

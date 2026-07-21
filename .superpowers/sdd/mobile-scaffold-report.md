# Mobile companion scaffold report

Date: 2026-07-21

## Delivered

- Added `apps/mobile`, an Expo SDK 56 TypeScript app named `@repo/mobile`.
- Added a login screen with seeded demo-persona quick-fill, authenticated home
  placeholder, role-aware Inventory / Orders / Approvals navigation stubs, and
  logout.
- Added a native API client that sends Bearer access tokens, keeps the access
  token in memory, keeps the refresh token only in `expo-secure-store`, performs
  one serialized refresh on `401`, then retries the original request once.
- Added mobile JSON-token endpoints:
  - `POST /auth/mobile/login`
  - `POST /auth/mobile/refresh`
  - `POST /auth/mobile/logout`
- Kept the existing browser cookie endpoints unchanged. The new endpoints reuse
  the existing password verification, opaque hashed refresh tokens, rotation,
  and revocation logic.
- Added the shared `RefreshTokenSchema` contract and Swagger operation/body
  documentation.

## Configuration

`apps/mobile/.env.example` documents `EXPO_PUBLIC_API_URL` values for Android,
iOS, and physical devices. `apps/mobile/README.md` contains the setup,
development, demo-account, and mobile-auth contract instructions.

## Verification

- `pnpm --filter @repo/api test -- auth.controller.spec.ts --runInBand`
- `pnpm --filter @repo/types build`
- `pnpm --filter @repo/api typecheck`
- `pnpm --filter @repo/mobile typecheck`
- `pnpm --filter @repo/mobile exec expo install --check`
- `git diff --check`

All commands passed. The generated Expo app's `expo-doctor` command is not
installed by this template, so compatibility was checked with Expo's supported
`expo install --check` command instead.

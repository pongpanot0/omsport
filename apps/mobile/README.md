# Business Ops mobile

Expo SDK 56 companion app for the Business Operations API. It has a native
Bearer-token session, stores only the rotating refresh token in
`expo-secure-store`, and keeps the access token in memory.

## Run

From the repository root:

```bash
pnpm install
pnpm --filter @repo/types build
cp apps/mobile/.env.example apps/mobile/.env.local
pnpm --filter @repo/mobile start
```

Then open Expo Go, an Android emulator, or an iOS simulator.

Set `EXPO_PUBLIC_API_URL` in `.env.local` for the target:

- Android emulator: `http://10.0.2.2:4000/api/v1`
- iOS simulator: `http://localhost:4000/api/v1`
- Physical device: `http://<your-Mac-LAN-IP>:4000/api/v1`

`localhost` does not point to your development machine from a physical device.
Run the Nest API with `API_HOST=0.0.0.0` and ensure the phone can reach port
4000 on the same LAN.

## Demo sign-in

Use a persona button or enter:

```text
organization slug: abc-distribution
password: Demo1234!
staff@example.com
manager@example.com
```

## Mobile auth contract

- `POST /auth/mobile/login` accepts the normal login input and returns
  `{ user, tokens, refreshToken }`.
- `POST /auth/mobile/refresh` accepts `{ refreshToken }` and returns a rotated
  access/refresh pair.
- `POST /auth/mobile/logout` accepts `{ refreshToken }` and revokes it.

The existing browser endpoints remain cookie-based and unchanged. Do not put
tokens in `EXPO_PUBLIC_*` variables, AsyncStorage, logs, or URLs.

## Screens (API-wired)

Primary tabs: **Home**, **Inventory**, **Orders**, **Approvals** (manager+),
**More**.

More includes Products, Customers, Branches, Notifications, and Categories.
See `.superpowers/sdd/mobile-parity-report.md` for shipped vs web-only deferred
surfaces (Assistant, Audit log, workflow settings, CSV import, product uploads).

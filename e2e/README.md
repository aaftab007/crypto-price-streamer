# E2E Tests (Playwright)

## Install & run

1) Start the app in another terminal:
```bash
./run.sh
```

2) In this folder, install test deps and browsers:
```bash
pnpm install
pnpm exec playwright install --with-deps chromium
```

3) Launch the UI runner:
```bash
pnpm run test:ui
```

Or run headed without the UI:
```bash
pnpm run test:headed
```

The tests assume:
- Frontend: http://localhost:3000
- Health API: http://localhost:8080/health

## Included tests
- `app.spec.ts`: add/remove, alphabetical sort, last updated
- `api.spec.ts`: `/health` metrics structure
- `multitab.spec.ts`: streaming across two tabs + subscriber count

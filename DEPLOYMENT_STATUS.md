# Deployment Status — Leak-Proof Engineering Job Card

**Repository:** `hardikbhatiya697-dotcom/leak-proof-engineering`  
**Branch:** `main`  
**GitHub Pages URL:** `https://hardikbhatiya697-dotcom.github.io/leak-proof-engineering/`  
**Base Path:** `/leak-proof-engineering/`  
**Updated:** 2026-12-27

## Root Cause Summary

1. **Direct `esbuild` peer dependency conflict (`ERESOLVE`)**:
   - Root `package.json` declared unused `"esbuild": "^0.25.0"` in `devDependencies`.
   - `vite@8.4.6` requires `peerOptional esbuild@"^0.27.0 || ^0.28.0"` and `tsx@4.23.16` depends on `esbuild@~0.28.0`.
   - Removing the unused direct `esbuild` dependency resolves **`esbuild@0.28.2`** cleanly via `tsx`.
2. **TypeScript peer dependency mismatch (`npm ls --all` invalid peer)**:
   - `@firebase/eslint-plugin-security-rules@0.0.2` pulls in `@typescript-eslint/*@8.77.0`, which declares `peer typescript@">=4.8.4 <6.1.0"`.
   - Root `package.json` had `"typescript": "^7.0.2"` (`7.1.2`), triggering `npm warn ERESOLVE overriding peer dependency` and `npm error invalid: typescript@7.1.2`.
   - Aligning root `typescript` to `"~6.0.3"` (`6.0.3`) eliminates every single peer warning and invalid package entry across the entire dependency tree.
3. **Missing/unsynced `package-lock.json` (can trigger `npm error Run "npm help ci" for more info`)**:
   - The restored workspace snapshot had `bun.lock` without a committed `package-lock.json`.
   - Regenerated `package-lock.json` with `npm install` (no `--force` or `--legacy-peer-deps`).
4. **Repository rename subpath update**:
   - Updated base path references from `/job-card-/` to `/leak-proof-engineering/` in `vite.config.ts`, `.github/workflows/deploy-pages.yml`, and `scripts/auto-push.mjs`.

## Modified Files

- `package.json` — removed unused `"esbuild": "^0.25.0"`, aligned `"typescript": "~6.0.3"`.
- `package-lock.json` — regenerated cleanly (`0` sync mismatches, `0` peer warnings, `esbuild@0.28.2`, `typescript@6.0.3`).
- `.github/workflows/deploy-pages.yml` — clean `npm ci` + `npm run build` on Node.js 24, `enablement: true`, `VITE_BASE_PATH: '/leak-proof-engineering/'`, uploads `dist/`.
- `.github/workflows/build-apk.yml` — replaced `npm install --legacy-peer-deps` with clean `npm ci`.
- `vite.config.ts` — dynamic `base` (`/leak-proof-engineering/` for GitHub Pages, `/` otherwise) applied to PWA manifest `id`, `start_url`, `scope`, and icons.
- `index.html` — relative icon links (`./apple-touch-icon.png`, `./icon.svg`).
- `scripts/auto-push.mjs` — updated remote hint to `https://github.com/hardikbhatiya697-dotcom/leak-proof-engineering.git`.
- `DEPLOYMENT_STATUS.md` — this status record.

## Verified Dependency Versions

| Package | Version | Status |
| --- | --- | --- |
| `vite` | `8.4.6` | Compatible |
| `esbuild` | `0.28.2` | Resolved cleanly via `tsx@4.23.16` |
| `tsx` | `4.23.16` | Compatible |
| `@vitejs/plugin-react` | `6.4.0` | Compatible |
| `@tailwindcss/vite` | `4.3.5` | Compatible |
| `vite-plugin-pwa` | `2.0.0` | Compatible |
| `typescript` | `6.0.3` | Compatible with all `@typescript-eslint/*@8.77.0` peers |
| `react` / `react-dom` / `react-is` | `19.3.1` | Aligned |
| `recharts` | `3.11.3` | Compatible |

## Local Verification Results

Run in workspace sandbox (`node v22.24.0`, `npm 10.9.9`):

- **`npm ls --all`**: exit code `0` (**zero** invalid or missing packages, **zero** peer conflicts).
- **`npm ci --dry-run`**: exit code `0` (**zero** `ERESOLVE` warnings or errors).
- **`npm ci --no-audit --no-fund`**: exit code `0` (cleanly reinstalled **796 packages** with zero `--force` / `--legacy-peer-deps` and zero peer warnings).
- **`GITHUB_PAGES=true VITE_BASE_PATH=/leak-proof-engineering/ npm run build`**: exit code `0` (generated `dist/` with `index.html`, `manifest.webmanifest`, `sw.js`, `workbox-*.js`, `assets/`, and icons all scoped to `/leak-proof-engineering/`).
- **Default `npm run build` & `tsc --noEmit`**: verified with zero errors.
- **Preserved Features**: Editable Job Card (exact 17-row PDF template), Firebase integration, IndexedDB offline storage, QR scanning, PDF/A4 printing, PWA offline support, and Android APK build configuration are all untouched.

## Not Tested From This Sandbox

- **Remote GitHub Actions workflow logs and live run**: Remote GitHub Actions logs are unavailable from inside this sandbox, and there is no `.git` remote or GitHub credentials configured here. Therefore, the remote Node.js 24 GitHub Pages deployment run has **not** yet been tested—push all modified files above (including both `package.json` and `package-lock.json`) to `main` via GitHub Sync to run the workflow and verify live deployment.

# Deployment Status — Leak-Proof Engineering Job Card

**Repository:** `hardikbhatiya697-dotcom/leak-proof-engineering`  
**Branch:** `main`  
**GitHub Pages URL:** `https://hardikbhatiya697-dotcom.github.io/leak-proof-engineering/`  
**Base Path:** `/leak-proof-engineering/`  
**Updated:** 2026-12-27

## Root Cause Summary

1. **Direct `esbuild` peer dependency conflict (`ERESOLVE`)**:
   - The root `package.json` declared `"esbuild": "^0.25.0"` in `devDependencies`, even though `esbuild` is not directly imported or invoked anywhere in the project.
   - `vite@8.4.6` declares `peerOptional esbuild@"^0.27.0 || ^0.28.0"` and `tsx@4.23.16` depends on `esbuild@~0.28.0`.
   - Having `esbuild@^0.25.0` pinned at the root caused `npm ci` / `npm install` to fail with `ERESOLVE` (conflict between `esbuild@0.25.12` and `esbuild@0.28.2`).
2. **Missing/stale `package-lock.json`**:
   - The restored workspace snapshot contained `bun.lock` without a committed `package-lock.json`, which `npm ci` requires in GitHub Actions.
3. **Subpath configuration after repository rename**:
   - References to `/job-card-/` were updated to `/leak-proof-engineering/` across Vite config, GitHub Pages workflow, PWA manifest, service worker paths, and `scripts/auto-push.mjs`.

## Changes Applied

- **`package.json`**: Removed the unused direct `"esbuild": "^0.25.0"` devDependency. No application dependencies were downgraded or removed.
- **`package-lock.json`**: Regenerated via `npm install` (lockfileVersion `3`, `831` total package entries, `0` sync mismatches with `package.json`). Resolves **`esbuild@0.28.2`** transitively through `tsx@4.23.16`, satisfying `vite@8.4.6`.
- **`.github/workflows/deploy-pages.yml`**: Uses Node.js 24, `actions/configure-pages@v5` with `enablement: true`, clean `npm ci` (no `--force` or `--legacy-peer-deps`), `GITHUB_PAGES: 'true'`, `VITE_BASE_PATH: '/leak-proof-engineering/'`, `npm run build`, and uploads `dist/`.
- **`.github/workflows/build-apk.yml`**: Updated from `npm install --legacy-peer-deps` to clean `npm ci` with Node.js 24 and Java 21.
- **`vite.config.ts`**: Uses dynamic `base` (`/leak-proof-engineering/` for GitHub Pages builds, `/` for default preview/APK builds) and applies it to PWA `manifest` (`id`, `start_url`, `scope`, and icon `src`).
- **`index.html`**: Uses relative icon paths (`./apple-touch-icon.png`, `./icon.svg`) so icons resolve under both `/` and `/leak-proof-engineering/`.
- **`scripts/auto-push.mjs`**: Updated remote hint URL to `https://github.com/hardikbhatiya697-dotcom/leak-proof-engineering.git`.
- **`DEPLOYMENT_STATUS.md`**: Added this status and verification record.

## Verified Dependency Matrix

| Package | Version | Status |
| --- | --- | --- |
| `vite` | `8.4.6` | Compatible (`peerOptional esbuild: ^0.27.0 \|\| ^0.28.0`) |
| `esbuild` | `0.28.2` | Resolved transitively via `tsx@4.23.16` |
| `tsx` | `4.23.16` | Compatible (`esbuild: ~0.28.0`) |
| `@vitejs/plugin-react` | `6.4.0` | Compatible (`vite: ^8.0.0`) |
| `@tailwindcss/vite` | `4.3.5` | Compatible (`vite: ^5.2.0 \|\| ^6 \|\| ^7 \|\| ^8`) |
| `vite-plugin-pwa` | `2.0.0` | Compatible (`vite: ^3.1.0 ... \|\| ^8.0.0`) |
| `typescript` | `7.1.2` | Passes `tsc --noEmit` |
| `react` / `react-dom` / `react-is` | `19.3.1` | Aligned |

## Known Non-Blocking Warning

- `npm ci` emits `npm warn ERESOLVE overriding peer dependency` for nested `@typescript-eslint/*@8.77.0` packages pulled in by `@firebase/eslint-plugin-security-rules@0.0.2` (their peer range is `typescript >=4.8.4 <6.1.0`, while root uses `typescript@7.1.2`). This is a warning only and does not cause `npm ci`, `npm run build`, or `tsc --noEmit` to fail.

## Local Verification Results

Executed inside the workspace container (`node v22.24.0`, `npm 10.9.9`):

- **`npm ls --depth=0`**: Passed (zero missing or invalid top-level packages).
- **`npm ci --no-audit --no-fund`**: Passed (cleanly reinstalled 797 packages, no `--force` / `--legacy-peer-deps`).
- **`npm ci --dry-run`**: Passed (exit code `0`).
- **`GITHUB_PAGES=true VITE_BASE_PATH=/leak-proof-engineering/ npm run build`**: Passed (exit code `0`), produced `dist/` with `index.html`, `manifest.webmanifest`, `sw.js`, `workbox-*.js`, `assets/`, and icons all scoped to `/leak-proof-engineering/`.
- **Default `npm run build` & `npx tsc --noEmit`**: Passed with zero errors.
- **Preserved Features**: Editable Job Card (exact 17-row PDF template), Firebase configuration, IndexedDB offline storage, QR code system, PWA service worker, PDF/A4 printing, and Android APK build configuration are all untouched and intact.

## Verification Not Performed From This Sandbox

- **Remote GitHub Actions logs**: Direct access to GitHub Actions run logs is unavailable from this sandbox environment; diagnosis used the reported `npm ci` `ERESOLVE` error together with local lockfile/peer inspection.
- **Direct Git push & remote workflow run**: There is no configured `.git` remote or GitHub credentials in this sandbox. Push all updated files (`package.json`, `package-lock.json`, `.github/workflows/deploy-pages.yml`, `.github/workflows/build-apk.yml`, `vite.config.ts`, `index.html`, `scripts/auto-push.mjs`, and `DEPLOYMENT_STATUS.md`) via the AI Studio **GitHub** panel to trigger the remote Node.js 24 GitHub Pages and APK workflows.

## Post-Push Verification Checklist

1. Confirm all modified files above (especially **both** `package.json` and `package-lock.json`) are committed to `main` in `hardikbhatiya697-dotcom/leak-proof-engineering`.
2. Open the **Actions** tab on GitHub and confirm **Deploy Website to GitHub Pages** succeeds on Node.js 24 (`npm ci` → `npm run build` → `upload-pages-artifact` → `deploy-pages`).
3. Confirm **Settings → Pages → Source** is set to **GitHub Actions**.
4. Open `https://hardikbhatiya697-dotcom.github.io/leak-proof-engineering/` and verify assets, manifest, service worker (`/leak-proof-engineering/sw.js`), QR, IndexedDB, Firebase, and A4 PDF printing load cleanly.

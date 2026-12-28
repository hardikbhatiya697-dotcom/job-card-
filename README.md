# Leak Proof Job Card

Production-ready online and offline **Job Card Management Web Application & PWA** for **Leak Proof Engineering** (`https://hardikbhatiya697-dotcom.github.io/job-card-/`).

## Features
- **Industrial Job Card Manager (Navy / White / Orange + Light/Dark Theme)**: Create, edit, view, search, filter (date, customer, order number, status), and delete job cards with auto-generated sequential numbers (`LPE-JC-YYYY-XXXX`).
- **8-Stage Production Tracking**: Welding, Hydro Testing, Blasting, Pickling, Buffing, Painting, Assembly, and Dispatch — plus KPI dashboard and stage completion chart.
- **Offline-First PWA**: IndexedDB device storage, Service Worker caching (`vite-plugin-pwa`), Online/Offline indicator, pending sync queue with manual retry, duplicate prevention, and conflict resolution (never silently overwrites data).
- **Online Sync & RBAC**: Firebase Authentication (Google Sign-In) and Firestore with **Admin** (manage records & users) and **Supervisor** (create, view, update active cards) roles, backed by hardened `firestore.rules`.
- **A4 P/PR/02 Print Studio**: Preserved exact `180.7mm × 126mm` dual-A5-on-A4 printing, plain-text `9mm` outside-border QR codes, QR/barcode scanner, format editor, backup/restore, Excel (`.xlsx`/`.csv`) and PDF exports.
- **Android APK Ready**: Capacitor configuration and `.github/workflows/build-apk.yml`.
- **Standalone Vanilla JS Copy**: Also included in `/leak-proof-job-card/`.

## Repository Details
- **GitHub User**: `hardikbhatiya697-dotcom`
- **Repository**: `job-card-`
- **Branch**: `main`
- **Base Path**: `/job-card-/`
- **Live URL**: `https://hardikbhatiya697-dotcom.github.io/job-card-/`

## Manual GitHub Pages Configuration (Required Once)
If GitHub Actions fails with `Get Pages site failed ... HttpError: Not Found`, follow these one-time repository settings steps:

1. Open **Repository → Settings → Pages**
2. Under **Build and deployment → Source**, select **GitHub Actions** (instead of *Deploy from a branch*).
3. Open **Repository → Settings → Actions → General**
4. Under **Workflow permissions**, ensure required permissions are enabled (our workflow already requests `contents: read`, `pages: write`, and `id-token: write`, so select **Read repository contents and packages permissions** or **Read and write permissions** if available).
5. Return to the **Actions** tab, open **Deploy Leak Proof Job Card to GitHub Pages**, and click **Re-run all jobs** (or push a commit to `main`).

> Note: `.github/workflows/deploy.yml` passes `enablement: true` to `actions/configure-pages@v5`, so GitHub will automatically initialize Pages when allowed by repository permissions.

## Automated Deployment & Lockfile Handling
- Every push to `main` (or manual **Run workflow** trigger) runs `.github/workflows/deploy.yml`.
- The workflow automatically detects your repository lockfile (`package-lock.json` → `npm ci --legacy-peer-deps`, `bun.lock` → `bun install --frozen-lockfile`, `pnpm-lock.yaml`, `yarn.lock`, or fallback `npm install --legacy-peer-deps`).
- It builds with `GITHUB_PAGES=true` and `VITE_BASE_PATH=/job-card-/`, verifies `dist/index.html`, `dist/manifest.webmanifest`, `dist/sw.js`, and `dist/404.html`, uploads `dist` with `actions/upload-pages-artifact@v3`, and deploys with `actions/deploy-pages@v4`.

## Local Development & Build
```bash
# Development server (base path "/")
npm run dev

# Production build for GitHub Pages (base path "/job-card-/")
GITHUB_PAGES=true VITE_BASE_PATH=/job-card-/ npm run build
```

## Security & Firebase Setup
- Never commit private service account keys, passwords, or `.env` secrets to GitHub.
- Copy `firebase-config.example.js` to configure your own Firebase Web App credentials when deploying a standalone instance.
- Add `hardikbhatiya697-dotcom.github.io` under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works on GitHub Pages.
- Review and customize `firestore.rules` before sharing the repository or app publicly.

---
Developer by Hardik Bhatiya

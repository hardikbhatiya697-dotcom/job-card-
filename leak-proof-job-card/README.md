# Leak Proof Job Card (Online & Offline PWA)

Production-ready Job Card Management web application and Progressive Web App (PWA) for **Leak Proof Engineering**, built with HTML5, CSS3, Vanilla JavaScript, IndexedDB, Service Worker, Firebase Firestore, and Firebase Authentication.

## Features
- Create, edit, view, search, filter, print, and delete job cards (Admin-only delete).
- Auto-generated unique Job Card numbers (`LPE-JC-YYYY-XXXX`).
- Full engineering fields: Customer Name, PO Number, Order Number, Drawing Number, Material, Quantity, Job Description, Date, and Remarks.
- 8-stage manufacturing tracker: **Welding, Hydro Testing, Blasting, Pickling, Buffing, Painting, Assembly, Dispatch**.
- Real-time KPI dashboard (Total, Pending, In Progress, Completed) and stage progress bars.
- Excel-compatible CSV export and printable A4 PDF reports.
- Full offline support using **IndexedDB** + **Service Worker** with pending sync queue, conflict detection (never silently overwrites), and manual retry.
- Light & Dark industrial Navy / White / Orange theme with responsive sidebar navigation.
- Role-based access control (**Admin** and **Supervisor**) backed by Firebase Auth and hardened `firestore.rules`.

## Folder Structure
```text
leak-proof-job-card/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── app.js
│   ├── database.js
│   ├── firebase.js
│   └── sync.js
├── assets/
│   ├── icon.svg
│   ├── icon-192.png
│   └── icon-512.png
├── manifest.json
├── service-worker.js
├── firebase-config.example.js
├── firestore.rules
├── .github/workflows/deploy.yml
└── README.md
```

## 1. Local Offline Testing
Open the folder with any static HTTP server (Service Workers require `http://localhost` or `https://`):
```bash
npx serve .
# or
python3 -m http.server 8080
```
Once loaded once online, the app works completely offline using IndexedDB and cached app-shell files.

## 2. Firebase Configuration (Optional Cloud Sync & Multi-User RBAC)
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project.
2. Add a **Web App** (`</>`), copy the config object.
3. Copy `firebase-config.example.js` to `firebase-config.js` and paste your values (update `bootstrapAdminEmail` to your Admin email).
4. In Firebase Console → **Authentication → Sign-in method**, enable **Google** (and add your GitHub Pages domain under **Authorized domains**).
5. In Firebase Console → **Firestore Database**, create your database in production mode.
6. Update `hardikbhatiya697@gmail.com` inside `firestore.rules` if using a different bootstrap admin email, then deploy `firestore.rules`.

> Without `firebase-config.js`, the app runs cleanly in 100% offline IndexedDB mode.

## 3. GitHub Upload & GitHub Pages Deployment
1. Create a GitHub repository and push the contents of `leak-proof-job-card/` to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial Leak Proof Job Card PWA"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO>.git
   git push -u origin main
   ```
2. In your GitHub repository → **Settings → Pages → Build and deployment → Source**, select **GitHub Actions** (instead of *Deploy from a branch*).
3. Open **Repository → Settings → Actions → General → Workflow permissions** and enable the required permissions if available (our workflow requests `contents: read`, `pages: write`, and `id-token: write`).
4. In the **Actions** tab, re-run the deployment workflow (every push to `main` also runs `.github/workflows/deploy.yml` automatically and publishes to `https://<USERNAME>.github.io/<REPO>/`).
5. All asset links, `manifest.json`, and `service-worker.js` use relative `./` paths, so GitHub Pages subpaths work out of the box.

## ZIP Packaging
To create a clean ZIP package directly from this folder:
```bash
zip -r leak-proof-job-card.zip leak-proof-job-card/
```

---
Developer by Hardik Bhatiya

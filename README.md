# OXYGEN — Homeopathic Care & Clinic Operations

**OXYGEN** is a full-stack, responsive clinic web application built for homeopathic healthcare providers, patients, and clinic administrators. It gives doctors real-time operational control over remedies, disease guides, INR consultation fees, and emergency protocols while offering patients a calm, privacy-first care experience.

## Key Features

- **Minimalist Welcome Experience & Custom SVG Identity:** Opens with a clean OXYGEN botanical-medical emblem and wordmark, transitioning smoothly into the application.
- **Doctor Portal:**
  - Add, edit, and remove **Homeopathic Medicines**, **Disease Care Guides**, **INR Consultation Fees**, and **Emergency Protocols** with instant sync to patient views.
  - Manage clinic time-slot availability (`Open` / `Blocked`) and review incoming **Patient Inquiries**.
- **Patient App:**
  - **Medication Schedule & Lock-Screen Mask:** Mark daily homeopathic remedies as **Taken**, **Snooze**, or **Undo**, with a privacy toggle that masks remedy names.
  - **Appointment Booking & Rescheduling:** Validated booking form (name, phone, email, visit type, open time slot, and symptoms) with instant notifications to both doctor and patient, plus **Reschedule** and **Cancel** support.
  - **Direct UPI / QR Payments in INR (₹):** Generates deterministic invoice QR codes tied to the doctor's fee schedule with one-click payment and downloadable `.txt` digital receipts.
  - **Offline-Cached Emergency Guide:** High-contrast, condition-specific steps cached in `localStorage` for weak/offline connectivity, paired with clickable `tel:` emergency and clinic urgent lines.
  - **Opt-In Confidential Counseling:** Strictly voluntary opt-in enrollment with private session requests hidden from administrative views.
  - **Contact Clinic:** Validated inquiry form plus clickable `tel:` phone and `mailto:` email links.
- **Admin Overview:** De-identified operational dashboard showing confirmed appointments, collected INR revenue, open inquiries count, and read-only fee schedules without exposing private counseling notes.

## Technology Stack

- **Frontend:** Semantic HTML5, responsive CSS3 (custom design tokens, Flexbox/Grid), Vanilla JavaScript with hash routing (`#role/tab`)
- **Backend:** Zero-dependency Node.js HTTP server (`server.js`) with shared serverless-compatible router (`lib/apiRouter.js`) and Server-Sent Events (`/api/events`)
- **Deployment Ready:** Configured for **Node.js**, **Vercel** (`vercel.json` + `api/index.js`), and **Netlify** (`netlify.toml` + `netlify/functions/api.js`)

## Project Structure

```text
OXYGEN/
├── api/
│   └── index.js                # Vercel serverless API entrypoint
├── lib/
│   ├── apiRouter.js            # Shared REST API & validation logic
│   ├── seed.js                 # Initial clinic seed & role privacy filters
│   └── store.js                # JSON storage adapter (local + serverless /tmp)
├── netlify/
│   └── functions/
│       └── api.js              # Netlify serverless API entrypoint
├── public/
│   ├── index.html              # Semantic HTML shell, SEO tags, welcome screen
│   ├── styles.css              # Responsive stylesheet preserving OXYGEN palette
│   ├── app.js                  # SPA router, views, validation & offline cache
│   └── logo.svg                # Custom medical-botanical SVG logo
├── scripts/
│   └── build.js                # Production verification build script
├── tests/
│   └── run-tests.js            # End-to-end API & privacy test suite
├── .env.example                # Environment variable template
├── .gitignore                  # Excludes runtime data, logs, and env files
├── netlify.toml                # Netlify build & routing configuration
├── package.json                # npm scripts (start, build, test)
├── server.js                   # Local Node HTTP + SSE server
└── vercel.json                 # Vercel build & API rewrite configuration
```

## Local Setup & Commands

Requires **Node.js 18+**.

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/OXYGEN-Clinic-Website.git
cd OXYGEN-Clinic-Website

# 2. Optional: copy environment defaults
cp .env.example .env

# 3. Run automated tests
npm test

# 4. Run production build verification
npm run build

# 5. Start the local server
npm start
```

Open `http://127.0.0.1:3000` in your browser.

## Deployment

### Vercel
1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com/).
3. Vercel automatically detects `vercel.json`, runs `npm run build`, publishes `public/`, and routes `/api/*` to `api/index.js`.

### Netlify
1. Push this repository to GitHub.
2. Import the repository in [Netlify](https://app.netlify.com/).
3. Netlify automatically reads `netlify.toml`, runs `npm run build`, publishes `public/`, and routes `/api/*` to `netlify/functions/api.js`.

> **Note on Serverless Storage:** In serverless deployments (Vercel/Netlify), API state uses ephemeral `/tmp` storage per function container; for persistent multi-user production hosting, connect `lib/store.js` to a managed database (such as PostgreSQL, Supabase, or Redis).

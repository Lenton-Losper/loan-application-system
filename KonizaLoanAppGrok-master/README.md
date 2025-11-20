# Koniza Loan App

Koniza Loan App is a full-stack loan origination and servicing platform that pairs a React 18 single-page application with an Express/PostgreSQL API and deployment tooling. It streamlines client onboarding, loan underwriting, document generation, approvals, repayments, audit logging, and email notifications with an emphasis on governance and configurability.

## Table of Contents
- [Overview](#overview)
- [Architecture At A Glance](#architecture-at-a-glance)
- [Tech Stack](#tech-stack)
- [End-to-End Capabilities](#end-to-end-capabilities)
- [Repository Layout](#repository-layout)
- [Getting Started](#getting-started)
- [Running The App Locally](#running-the-app-locally)
- [Database Toolkit](#database-toolkit)
- [Configuration Reference](#configuration-reference)
- [NPM Scripts](#npm-scripts)
- [Deployment Notes](#deployment-notes)
- [Testing & Quality](#testing--quality)
- [Maintenance Utilities](#maintenance-utilities)
- [Troubleshooting](#troubleshooting)
- [Additional Docs & Next Steps](#additional-docs--next-steps)

## Overview

- **Platform scope:** multi-role loan management with dashboards for admins, staff, and clients, including digital contract signing, credit document uploads, permissions, and reporting.
- **Monorepo:** `/client` (React SPA), `/server` (Express API, background jobs, notifications), `/database` (schemas, migrations, performance tooling), plus deployment descriptors (Procfile, Nixpacks, Railway).
- **Config-driven:** database/storage credentials, email gateways, job behavior, and SPA API roots are all controlled via environment variables so the installation can be adapted per tenant.

## Architecture At A Glance

| Layer | Responsibilities | Key Paths |
| --- | --- | --- |
| Client (React 18 + CRA) | Auth flow (password + 2FA), dashboards, configuration forms, loan applications, contract signing, audits, exports, notifications UI | `client/src` (pages, components, context, utils) |
| Server (Express + Node 18) | REST API for users, roles, permissions, clients, loans, repayments, documents, reports, cron jobs, email templates, notifications | `server/index.js`, `server/routes`, `server/middleware`, `server/utils`, `server/notifications` |
| Database assets | Baseline schema/data, migrations, permission scripts, performance indexes, migration helpers | `database/*.sql`, `database/migrations`, `database/apply_indexes.js` |
| DevOps | Local/startup scripts, build hooks, deployment manifests (Procfile, Nixpacks, Railway), native module helpers | `Procfile`, `nixpacks.toml`, `railway.toml`, `server/scripts`, `server/debug-env.js` |
| Media & Templates | Public logos, PDF templates, email content, contract/invoice generators | `client/public`, `server/public`, `server/templates`, `server/utils/generateContract.js`, `server/utils/generateInvoice.js` |

## Tech Stack

- **Frontend:** React 18, React Router v6, Context API, react-hook-form, react-chartjs-2/Chart.js, lucide-react, react-signature-canvas, TailwindCSS, axios, html2pdf.js, jspdf.
- **Backend:** Node 18, Express 4, PostgreSQL (pg Pool), bcryptjs, jsonwebtoken, multer/multer.memory storage, multer-s3 (optional), helmet, express-rate-limit, node-cron, pdfkit, stream-buffers, nodemailer, aws-sdk (S3 support hooks).
- **Security & compliance:** Two-phase login with email-delivered 2FA, JWT user sessions, inactivity timers, per-route permission gating, audit trail persistence, configurable CORS, SMTP/email templating, document access controls.
- **DevOps:** Procfile-compatible start, Nixpacks build, Railway configuration, native module rebuild scripts, shared root scripts.

## End-to-End Capabilities

- **Loan onboarding & servicing:** Multi-step staff tools (`client/src/pages/ClientForm.jsx`, `ManageClients.jsx`, `ManageLoans.jsx`) backed by `server/routes/clients.js` and `server/routes/loans.js` for CRUD, repayment schedules, bulk CSV uploads, and status transitions.
- **Digital documents & e-signatures:** React signature capture (`client/src/pages/SignaturePad.jsx`, `LoanApplication.jsx`) with backend PDF generation (`server/utils/generateContract.js`, `server/utils/generateInvoice.js`) and document storage (`server/routes/document.js`, `server/routes/contractRoutes.js`).
- **Security model:** Email + password login hands off to email-based 6-digit 2FA before issuing JWTs (`server/routes/auth.js`), while `server/middleware/auth.js` enforces token validation, permission checks, company-setup gating, and audit trail integration. The front-end mirrors that with inactivity auto-logout and route guards in `client/src/context/AuthContext.jsx` and `client/src/App.jsx`.
- **Configuration & governance:** Company profile/logo management (`client/src/pages/CompanyConfig.jsx`, `server/routes/companyConfig.js`), granular module permissions/roles (`client/src/pages/ManageRoles.jsx`, `AssignPermission.jsx`, `server/routes/roles.js`, `server/routes/permissions.js`, `database/Assigned_Permissions.sql`), and interest/loan-range controls (`server/routes/interestrates.js`, `loanRanges.js`, `loanReasons.js`).
- **Notifications & automation:** Email templates and brandable signatures (`server/utils/emailTemplates.js`, `server/utils/mailer.js`, `server/utils/logoHelper.js`), ready-to-use notification scripts (`server/notifications/*.js`), plus scheduled jobs such as the overdue-loan processor triggered daily via node-cron (`server/index.js`).
- **Auditing & reporting:** Centralized audit middleware (`server/middleware/audit.js`) feeds audit routes/UI (`server/routes/audits.js`, `client/src/pages/Audits.jsx`), while high-level analytics endpoints (`server/routes/reports.js`) power dashboard KPIs. Database scripts add indexes and structured address fields for faster compliance reporting.

## Repository Layout

```
KonizaLoanAppGrok-master/
├── client/                  # React SPA (pages, components, hooks, context, Tailwind config)
│   ├── public/              # CRA public assets (logos, manifest, favicon)
│   └── src/
│       ├── pages/           # Admin, staff, and client dashboards/forms
│       ├── components/      # Reusable UI, charts, tables, forms
│       ├── context/         # AuthContext with inactivity + cross-tab sync
│       ├── utils/, hooks/   # Data helpers, caching, formatting, invoice utilities
│       └── styles/, docs/   # Shared CSS & UI style guides
├── server/                  # Express API & background workers
│   ├── routes/              # REST endpoints (auth, users, loans, documents, config, audits, reports, etc.)
│   ├── middleware/          # auth + permission enforcement, audit logger
│   ├── utils/               # PDF generators, mailer, logo helpers, README
│   ├── notifications/       # Loan status email workflows
│   ├── scripts/             # build-client + native rebuild helpers
│   ├── config/              # PostgreSQL connection (Railway-aware)
│   └── public/, templates/  # Static assets & PDF templates
├── database/                # SQL schema, migrations, permissions, performance indexes
├── Procfile, nixpacks.toml, railway.toml
└── package.json             # Root orchestrator (Node 18+)
```

## Getting Started

### Prerequisites

- Node.js **18.x** (matching `.nvmrc`/`package.json` engines) and npm 9+.
- PostgreSQL **14 or newer** with superuser access to create databases/extensions.
- (Optional) Railway account or any Procfile-compatible PaaS for deployment.
- SMTP credentials for outbound email (Gmail, SendGrid, Mailgun, Brevo, etc.).

### Installation

1. **Clone the repository**
   ```bash
   git clone <repo-url> KonizaLoanApp
   cd KonizaLoanAppGrok-master
   ```

2. **Install root dependencies (monorepo helpers)**
   ```bash
   npm install
   ```

3. **Install backend dependencies**  
   ```bash
   cd server
   npm install
   cd ..
   ```

4. **Install frontend dependencies**  
   ```bash
   cd client
   npm install
   cd ..
   ```

5. **Create environment files**  
   - Copy `.env` templates if available or create `server/.env` and `client/.env` manually using the [Configuration Reference](#configuration-reference).  
   - At minimum set `JWT_SECRET`, database credentials, and SMTP credentials before starting the backend.

6. **Provision the database**
   ```bash
   createdb koniza_financial
   psql -d koniza_financial -f database/koniza_financial.sql
   psql -d koniza_financial -f database/Assigned_Permissions.sql    # optional permission seeding
   psql -d koniza_financial -f database/migrations/2025-10-10_add_structured_address.sql
   ```

7. **Apply performance indexes (optional but recommended)**
   ```bash
   node database/apply_indexes.js
   # or run the SQL scripts directly:
   # psql -d koniza_financial -f database/apply_critical_indexes.sql
   # psql -d koniza_financial -f database/performance_indexes.sql
   ```

## Running The App Locally

1. **Start PostgreSQL** and ensure the configured database user/password match your `.env`.

2. **Configure backend environment** by creating `server/.env` and populating the variables described later.

3. **Run the backend API (with hot reload)**
   ```bash
   cd server
   npm run dev
   ```
   - The API defaults to `http://localhost:5000`.
   - Cron-powered overdue-loan processing is automatically scheduled daily. You can trigger it manually via `POST /api/test-overdue-loans`.

4. **Run the frontend SPA**
   ```bash
   cd client
   npm start
   ```
   - CRA serves the UI on `http://localhost:3000` and proxies `/api` to the backend via `client/package.json#proxy`.
   - Use `REACT_APP_API_BASE_URL` if you prefer direct API URLs.

5. **Testing utilities**
   - `GET /api/health/db` verifies database connectivity.
   - `node server/debug-env.js` prints detected Railway/DB/email environment variables.
   - `node server/test-emails.js` or `node server/test-logo.js` send diagnostic emails using your SMTP configuration.

## Database Toolkit

| Asset | Purpose |
| --- | --- |
| `database/koniza_financial.sql` | Core schema plus seed data for roles, permissions, clients, loans, invoices, documents, etc. |
| `database/migrations/2025-10-10_add_structured_address.sql` | Adds structured address columns, repayment metadata, and enforces non-null `payment_date`. |
| `database/apply_critical_indexes.sql` & `database/performance_indexes.sql` | Index suites tailored to the app's query patterns (loans, documents, repayments, audits). |
| `database/apply_indexes.js` | Node helper that applies the critical index script using `process.env.CONN_STRING` (defaults included for Railway). |
| `database/Assigned_Permissions.sql` | Ensures Admin/Manager/Staff/Client roles carry the expected module permissions. |

> Tip: run `ANALYZE` statements (included in the SQL scripts) after bulk imports to keep query planners accurate.

## Configuration Reference

All variables are read at runtime (server) or build time (client). Grouped tables below describe defaults and usage.

### Runtime & URL Controls

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | Controls Express logging, cron behavior, and when `.env` files are loaded. Set to `production` in deployments. |
| `PORT` | No | `5000` | HTTP port for the Express server. |
| `SERVER_URL` | No | `http://localhost:5000` | Base URL used in email signatures/logos (`server/utils/mailer.js`). Should point to the public API host. |
| `CLIENT_URL` | No | `http://localhost:3000` | Frontend base URL used in reset links, email templates, and company signature generation. |
| `APP_URL` | No | — | Alias for `CLIENT_URL` in email/template helpers. |
| `FRONTEND_URL` | No | — | Alternative alias consumed by password reset flows. |
| `FRONTEND_ORIGIN` | No | `*` (dev) | Explicit CORS origin allowed by Express; set to your production SPA origin. |
| `CLIENT_ORIGIN` | No | `*` (dev) | Additional alias used by the CORS middleware; set alongside `FRONTEND_ORIGIN` for clarity. |

### Database Connectivity

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `CONN_STRING` | Yes (prod) | — | Full PostgreSQL connection string. Used in production and by `database/apply_indexes.js`. |
| `DATABASE_URL` | Yes (Railway/Heroku) | — | Alternative connection string (auto-provided by PaaS). |
| `RAILWAY_DATABASE_URL` | Auto | — | Railway-provided Postgres URL; used for logging/debugging. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Yes (dev) | `localhost`, `5432`, `koniza_financial`, `postgres`, `K0ndj@B0y` | Individual connection fields used during local development when a single string isn’t provided. |
| `DB_DEBUG` / `LOG_DB_DEBUG` | No | `false` | When `true`, prints active database connection info at startup (`server/index.js`). |

### Authentication & Security

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `JWT_SECRET` | **Yes** | — | Secret used to sign JWTs for web sessions. Must be long and random. |
| `LOG_2FA` | No | `true` in non-production | Enables verbose logging of 2FA events/codes for debugging. Disable (`false`) in production. |
| `RATE_LIMIT_MAX` | No | `200` | Requests allowed per 15-minute window on `/api/auth` routes. Adjust for expected load. |

### Email & Notifications

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `EMAIL_HOST` | Yes | — | SMTP host (e.g., `smtp.gmail.com`). |
| `EMAIL_PORT` | Yes | `465` | SMTP port; determines secure vs startTLS defaults. |
| `EMAIL_SECURE` | No | `true` if port 465 | Set to `true` for SMTPS/SSL, `false` for STARTTLS (port 587). |
| `EMAIL_USER`, `EMAIL_PASSWORD` | Yes | — | SMTP credentials. |
| `EMAIL_FROM` | No | falls back to `EMAIL_USER` | Friendly From header used in emails. |
| `EMAIL_DEBUG` | No | — | Reserved for debugging toggles in mailer (currently unused but destructured). |
| `EMAIL_FALLBACK` | No | — | Optional backup sender account; wire up when adding fallback logic. |
| `EMAIL_CONNECTION_TIMEOUT` | No | `30000` | Milliseconds before SMTP attempts time out. |
| `ALLOW_UNENCRYPTED_EMAIL` | No | `false` | When `true`, enables the unencrypted fallback strategy on port 25 (not recommended). |
| `LOG_EMAIL_DEBUG` | No | `false` | Emit verbose SMTP strategy and send logs. |
| `TEST_EMAIL` | No | `ndakevakn@gmail.com` | Destination used by `server/test-emails.js` & `server/test-logo.js`. |

### Documents, Jobs & Reporting

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SYSTEM_DATE` | No | current date | Overrides the system clock during overdue-loan cron runs for back-testing. |
| `INVOICE_GEN_TIMEOUT_MS` | No | `12000` | Time limit when generating invoices before falling back gracefully. |

### Build & Deployment Toggles

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SKIP_CLIENT_BUILD` | No | `false` | When `true`, `server/scripts/build-client.js` skips building the React app during installs. |
| `CI` | Auto | — | Signals CI environments; forces clean installs for the client build script. |
| `RAILWAY` | Auto | — | Flag set by Railway; toggles env loading logic. |
| `NIXPACKS` | Auto | — | Indicates builds running under Nixpacks; informs client build decisions. |
| `RAILWAY_ENVIRONMENT`, `RAILWAY_STATIC_URL`, `RAILWAY_PROJECT_ID`, `RAILWAY_PUBLIC_DOMAIN` | Auto | — | Provided by Railway to detect production mode, log public URLs, and configure SSL handling. |
| `BCRYPT_FORCE_REBUILD` | No (but set in railway.toml) | `true` | Ensures bcrypt native modules rebuild during deployment. |
| `NPM_CONFIG_UNSAFE_PERM` | No (but set in railway.toml) | `true` | Allows native rebuilds in restricted environments. |
| `NODE_VERSION` | No (but set in railway.toml) | `18.x` | Controls the Node runtime used by Nixpacks/Railway. |

### Client (React) Environment

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `REACT_APP_API_BASE_URL` | No | `''` (use relative `/api`) | Overrides the API base URL for axios (`client/src/config/api.js`). Set this when the SPA is not hosted behind the Express server. |

## NPM Scripts

### Root (`package.json`)

| Command | Description |
| --- | --- |
| `npm start` | Runs `node server/index.js` from the repository root (production-like start). |
| `npm run start:server` | CD into `server` and run its `npm start` (includes client build hook). |

### Server (`server/package.json`)

| Command | Description |
| --- | --- |
| `npm start` | Executes `node index.js` (after running `prestart` -> `scripts/build-client.js`). |
| `npm run dev` | Starts the API with `nodemon` for hot reload during development. |
| `npm run postinstall` | Rebuilds the client if missing; also invoked automatically on deploys. |
| `npm run test-emails` | Sends sample emails via configured SMTP to validate branding/settings. |

### Client (`client/package.json`)

| Command | Description |
| --- | --- |
| `npm start` | CRA development server with proxy support. |
| `npm run build` | Production build into `client/build` (consumed by the Express static middleware). |

## Deployment Notes

- **Procfile:** `web: cd server && npm install && npm start` keeps Procfile-compatible platforms in sync with the backend entry point.
- **Nixpacks:** `nixpacks.toml` installs root dependencies via `npm ci`, then `cd server && npm install`, and finally starts with `cd server && npm start`.
- **Railway:** `railway.toml` forces the Nixpacks builder and sets `BCRYPT_FORCE_REBUILD`, `NPM_CONFIG_UNSAFE_PERM`, and `NODE_VERSION`. Railway-provided `RAILWAY_*` variables automatically switch the app into production SSL/connection-string mode.
- **Client build hook:** `server/scripts/build-client.js` runs during `npm start`, `npm postinstall`, and as a standalone script to guarantee the React SPA is built and served from `server/../client/build`. Respect `SKIP_CLIENT_BUILD=true` when deploying API-only.
- **Native modules:** `server/scripts/rebuild-native.sh` rebuilds bcrypt from source when npm prebuilt binaries aren’t available.
- **Environment inspection:** `server/debug-env.js` prints Railway detection, database/email variables, and recommendations—run it on remote shells if DB connections fail.
- **Static hosting:** In production, `server/index.js` serves everything under `client/build` and falls back to `index.html` for SPA routes while keeping `/api`, `/uploads`, and `/public` mounted separately.

## Testing & Quality

- **Frontend:** CRA’s default testing setup is present (`client/src/App.test.js`, `client/src/setupTests.js`). Run `cd client && npm test` for watch mode.
- **Backend:** No automated test suite is included yet. Recommended manual checks:
  - `GET /api/health/db` (DB connectivity)
  - `POST /api/auth/login` + `/api/auth/verify-2fa` (2FA flow)
  - `POST /api/test-overdue-loans` (cron job correctness)
  - `node server/test-emails.js` (SMTP)
  - `node server/test-logo.js` (logo streaming endpoint)

Add your preferred test runner (Jest, Vitest, Supertest) as needed.

## Maintenance Utilities

- **Cron-driven overdue processor:** Defined in `server/index.js`, runs daily to mark overdue loans, compute penalties, sync invoices, and send reminders.
- **Manual overdue trigger:** `POST /api/test-overdue-loans` to run the processor on demand.
- **Document cleanup:** `server/cleanup-contracts-storage.js` migrates filesystem contracts into the database and deletes stale files.
- **Hard-coded URL scanner:** `server/find-hardcoded-urls.js` helps surface outdated API origins in the codebase.
- **Email command cheatsheet:** `server/email-test-commands.md` documents CLI commands for validating SMTP plus template flows.
- **Notification workflows:** `server/notifications/*.js` (loan approval, client signed, status changes) encapsulate email + attachment logic.
- **Scripts folder:** `server/scripts/build-client.js` (React build) and `server/scripts/rebuild-native.sh` (bcrypt rebuild) should be invoked automatically but can be run manually if needed.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `bcrypt` compile errors on deploy | Ensure `BCRYPT_FORCE_REBUILD=true`, `NPM_CONFIG_UNSAFE_PERM=true`, and `NODE_VERSION=18.x` (already set in `railway.toml`). Run `server/scripts/rebuild-native.sh` locally if necessary. |
| API can’t reach Postgres | Verify `CONN_STRING` or discrete `DB_*` vars; run `node server/debug-env.js` to confirm values. Ensure SSL is enabled when connecting to managed databases. |
| Emails not sending / time out | Confirm SMTP host/port/credentials, set `LOG_EMAIL_DEBUG=true` for verbose logs, and review firewall rules for ports 465/587. |
| 2FA emails missing | Check SMTP logs, ensure `LOG_2FA=true` temporarily to see codes on the server, and confirm `EMAIL_*` variables. |
| SPA stuck on “Company setup required” | Complete `CompanyConfig` form via `/company-config`. The middleware blocks admin routes until required fields exist in `company_config`. |
| Document downloads return 403 | Ensure the requesting user either owns the document (`SignDocuments`/client role) or has `ViewLoans/ManageLoans/ManageClients`. Document access is enforced in `server/routes/document.js`. |
| Client build missing in production | Clear `client/build`, unset `SKIP_CLIENT_BUILD`, and restart the server so `scripts/build-client.js` rebuilds the SPA. |

## Additional Docs & Next Steps

- **UI/UX references:** `client/src/docs/ButtonStandardizationPlan.md`, `StyleGuide.md`, `UIStandardizationUpdate.md`.
- **Mailer helper README:** `server/utils/README.md` includes usage patterns and required SMTP env vars.
- **Permission seeding:** `database/Assigned_Permissions.sql` keeps role abilities aligned with UI expectations.
- **Email tests:** `server/email-test-commands.md` plus the scripts under `server/test-*.js`.
- **Further enhancements:** add automated tests, containerize services, wire up queue-based notifications, or integrate with third-party credit bureaus using the existing modular structure.

---
Happy shipping! Reach out if you need clarifications or assistance integrating the Koniza Loan App into your environment.

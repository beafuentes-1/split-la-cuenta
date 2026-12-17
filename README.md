# Split la Cuenta

> **Cuentas claras, amistades largas.**

Spanish-first, mobile-first collaborative receipt splitting for restaurants. Built for relaxed dinners (*la sobremesa*) with zero-friction anonymous Supabase sessions, private QR/invite links, live collaboration, a live table estimator and "¿Y si pedimos…?" simulator, deterministic PostgreSQL fairness checks, light/dark bistro themes, country-aware localization across 12 regional currencies, WhatsApp summaries, and two rate-limited AI Edge Functions.

## Live App & Demo Video

- **Live PWA:** [https://split-la-cuenta.vercel.app/](https://split-la-cuenta.vercel.app/)
- **Demo Video (Español · 9:16 · 1080×1920):** [Watch / Download Demo Video](./docs/media/split-la-cuenta-demo-vertical-es.mp4) ([Direct Raw Download](https://github.com/beafuentes-1/split-la-cuenta/raw/main/docs/media/split-la-cuenta-demo-vertical-es.mp4))

*(Stored under `docs/media/` rather than `public/` so GitHub hosts the walkthrough without bloating the Vite/Vercel production bundle.)*

## Highlights

- **No account required:** Guests join via a private one-time link or QR code using silent Supabase anonymous Auth. Hosts can also optionally link an email later to keep their bill history across devices.
- **Live Table Mode ("Mesa en curso"), Simulator & Private Budget:** Open a table while still ordering so guests can add/remove their own dishes, auto-estimate live percentage tip/tax, test shared desserts or starters in the **"¿Y si pedimos…?"** simulator before ordering, and track a private per-device spending cap (`localStorage`).
- **Offline guests & shared-dish splitting:** Add people at the table without a phone, claim `+1` / `+½`, or open the shared-dish picker to split any item across a specific subset of friends.
- **Verifiable per-person breakdowns:** Expand any person to see their exact items, tax, service, discount, tip, and deterministic rounding — calculated in PostgreSQL integer cents, never by AI.
- **WhatsApp-ready summary & payment tracking:** Mark each person as paid, settle/reopen the bill, attach a payment note, and share a clean plain-text breakdown directly to WhatsApp.
- **AI Receipt OCR & Read-Only Assistant:** Upload or snap a receipt (auto-compressed client-side before upload), review/edit every line item before applying, view the stored receipt image anytime, and ask the read-only assistant about verified totals.
- **Country-Aware Localization & 12 Regional Currencies:** Automatically detects visitor country from timezone/locale across 14 regional profiles (El Salvador, Guatemala, Costa Rica, Honduras, Nicaragua, Panama, Colombia, Mexico, Dominican Republic, Peru, Chile, Argentina, Europe, US) and adapts currency (`USD`, `GTQ`, `CRC`, `HNL`, `NIO`, `COP`, `MXN`, `DOP`, `PEN`, `CLP`, `ARS`, `EUR`), dishes, and payment-note examples.
- **Group Analytics & Opt-in Receipt Memory:** Reuse persistent dining groups, inspect monthly spend & average tip analytics, and optionally remember unit prices per restaurant.
- **Light & Dark Bistro Identity + PWA:** Warm linen day mode and candlelit espresso night mode, bespoke duotone SVG culinary icons, installable PNG PWA icons, and branded WhatsApp/Open Graph link previews.

## How We Built & Shipped This PWA for $0

Every core layer required to build, secure, host, and distribute **Split la Cuenta** as an installable Progressive Web App runs on **$0/month free tiers and open-source tooling** — with no app-store developer fees or monthly server bills:

| Layer | Service / Tooling | Cost | What It Covers |
| --- | --- | --- | --- |
| **Frontend Hosting & PWA Distribution** | Vercel Hobby | **$0/mo** | Global edge CDN, automatic HTTPS, instant deploys on every git push, and direct iOS/Android "Add to Home Screen" installability (avoids Apple Developer `$99/yr` and Google Play `$25` fees). |
| **Backend, DB, Auth, Storage & Functions** | Supabase Free tier | **$0/mo** | PostgreSQL with Row-Level Security (RLS), silent anonymous Auth, live Realtime subscriptions, private `receipts` Storage bucket, and Deno Edge Functions. |
| **Bot Protection** | Cloudflare Turnstile Free | **$0/mo** | Up to 1M CAPTCHA verifications/month wired directly into anonymous sign-in. |
| **Code Hosting & CI/CD** | GitHub Free + GitHub Actions | **$0/mo** | Automated `oxlint`, `tsc -b`, `vitest`, and `vite build` checks on every push. |
| **Frameworks, Icons, Fonts & Tooling** | Open-source stack | **$0** | React, Vite, TypeScript, `lucide-react`, `qrcode`, `vitest`, `oxlint`, custom inline duotone SVG icons, and Google Fonts (`Playfair Display` & `DM Sans`). |
| **Spanish Promo Demo Video** | Native macOS + `edge-tts` | **$0** | Programmatically rendered in `1080×1920` via `AVFoundation`/`CoreGraphics` with free `es-MX-JorgeNeural` Spanish neural narration. |

### Why a PWA kept costs at $0 (and improved UX)

1. **Zero app-store fees or review delays:** Shipping as a web-first PWA completely avoids the `$99/yr` Apple Developer Program fee, the `$25` Google Play registration fee, and multi-day app-store review cycles.
2. **Zero-friction onboarding at the table:** Friends scan a QR code or tap a WhatsApp link and join straight in their mobile browser without downloading anything or creating an account.
3. **One codebase everywhere:** A single responsive React + Vite + TypeScript build serves iOS Safari/Chrome, Android, and desktop with instant updates on every push to `main`.

### Transparent note on Optional AI Usage (`OPENAI_API_KEY`)

- **100% free core PWA:** Creating bills, Live Table mode, guest item entry, shared-dish splitting, the **"¿Y si pedimos…?"** simulator, private personal budgets, QR collaboration, deterministic PostgreSQL split math, and WhatsApp summaries all run indefinitely at **$0** with no OpenAI key required.
- **Optional pay-as-you-go AI features:** Only Receipt Photo OCR (`parse-receipt`) and the read-only Dining Assistant (`dining-assistant`) use OpenAI (`gpt-4.1-mini`, costing fractions of a cent per receipt or question). Both are protected by server-side rate limits (`6` receipt scans/bill, `15`/hr; `25` assistant questions/bill, `40`/hr), and we recommend setting a hard monthly spend limit (e.g. `$5–$10/mo`) in OpenAI Billing.

## Security Architecture

- **Private 256-bit invitations:** Plaintext tokens are returned once; only an indexed 12-char prefix + bcrypt hash is stored (`O(1)` lookup, protected against full-table bcrypt DoS) with expiration and instant host revocation.
- **Strict RLS & explicit Data API grants:** Every `public` table enforces RLS scoped `to authenticated`, with non-recursive `SECURITY DEFINER` helpers isolated in an unexposed `private` schema and cross-tenant `group_id` IDOR checks.
- **Per-user anti-abuse quotas & guest guards:** PostgreSQL triggers and Storage RLS cap bills (`25/hr`, `200` total per user), groups (`25` per user), items (`100/bill`), participants (`50/bill`), and receipt uploads (`20/hr`, `100` stored per user), and prevent invited guests from assigning dishes exclusively to other people.
- **Hardened receipt storage:** Private `receipts` bucket enforces an 8 MB max file size and `image/jpeg`, `image/png`, `image/webp` allowlist at the bucket level, plus magic-byte verification and strict path validation in `parse-receipt`.
- **Protected & rate-limited AI Edge Functions:** `OPENAI_API_KEY` lives exclusively in Supabase Edge Function secrets. Both functions enforce strict UUID validation, prompt-injection separation (`instructions` vs JSON `input`), fetch timeouts, and per-bill/per-hour rate limits (`ai_usage_logs`).
- **Bot protection:** Invisible honeypot plus Cloudflare Turnstile wired into `supabase.auth.signInAnonymously({ options: { captchaToken } })` so new visitors are verified while returning sessions stay frictionless.
- **HTTP security headers (`vercel.json`):** Strict `Content-Security-Policy` (`script-src 'self'` + Turnstile origins), `Referrer-Policy: no-referrer` (preventing `?join=` token leakage), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, and `Permissions-Policy`.

## Local Development

Requirements: Node 20+, a Supabase project with Anonymous Sign-Ins enabled, and the Supabase CLI for pushing migrations/functions.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Configure only public browser variables in `.env.local`:

```ini
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

Run quality checks locally:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Supabase Deployment

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase functions deploy parse-receipt
supabase functions deploy dining-assistant
supabase secrets set OPENAI_API_KEY=... \
  OPENAI_RECEIPT_MODEL=gpt-4.1-mini \
  OPENAI_ASSISTANT_MODEL=gpt-4.1-mini
```

In the Supabase Dashboard:
1. Enable **Anonymous Sign-Ins** under **Authentication → Providers**.
2. Add your production Vercel URL under **Authentication → URL Configuration**.

## Vercel Deployment

Import the GitHub repository in Vercel and configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (or connect via the Vercel–Supabase integration). Under **Project Settings → Deployment Protection**, ensure Production is publicly accessible so invited guests are not prompted for a Vercel login.

### Bot Protection (Cloudflare Turnstile)

The app includes an invisible honeypot field plus built-in Cloudflare Turnstile support wired directly into `supabase.auth.signInAnonymously({ options: { captchaToken } })` (returning users with an existing session never see a challenge). To activate Turnstile in production:

1. Create a free **Cloudflare Turnstile** widget for `split-la-cuenta.vercel.app` (Managed or Non-Interactive mode).
2. Add the **Site Key** as `VITE_TURNSTILE_SITE_KEY` or `TURNSTILE_SITE_KEY` in **Vercel → Project Settings → Environment Variables** (`vite.config.ts` accepts both, which is helpful if you mark the variable as Sensitive in Vercel) and redeploy.
3. Enable **CAPTCHA Protection → Cloudflare Turnstile** and paste the **Secret Key** in **Supabase Dashboard → Authentication → Bot and Abuse Protection**.

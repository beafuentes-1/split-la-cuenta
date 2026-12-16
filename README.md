# Split la Cuenta

> **Cuentas claras, amistades largas.**

Spanish-first, mobile-first collaborative receipt splitting for restaurants. Built for relaxed dinners (*la sobremesa*) with zero-friction anonymous Supabase sessions, private QR/invite links, live collaboration, deterministic PostgreSQL fairness checks, light/dark bistro themes, 12 regional currencies, WhatsApp summaries, and two rate-limited AI Edge Functions.

## Highlights

- **No account required:** Guests join via a private one-time link or QR code using silent Supabase anonymous Auth. Hosts can also optionally link an email later to keep their bill history across devices.
- **Offline guests & shared-dish splitting:** Add people at the table without a phone, claim `+1` / `+½`, or open the shared-dish picker to split any item across a specific subset of friends.
- **Verifiable per-person breakdowns:** Expand any person to see their exact items, tax, service, discount, tip, and deterministic rounding — calculated in PostgreSQL integer cents, never by AI.
- **WhatsApp-ready summary & payment tracking:** Mark each person as paid, settle/reopen the bill, attach a payment note, and share a clean plain-text breakdown directly to WhatsApp.
- **AI Receipt OCR & Read-Only Assistant:** Upload or snap a receipt (auto-compressed client-side before upload), review/edit every line item before applying, view the stored receipt image anytime, and ask the read-only assistant about verified totals.
- **12 Regional Currencies:** USD, GTQ, CRC, HNL, NIO, COP, MXN, DOP, PEN, CLP, ARS, and EUR.
- **Group Analytics & Opt-in Receipt Memory:** Reuse persistent dining groups, inspect monthly spend & average tip analytics, and optionally remember unit prices per restaurant.
- **Light & Dark Bistro Identity + PWA:** Warm linen day mode and candlelit espresso night mode, bespoke duotone SVG culinary icons, installable PNG PWA icons, and branded WhatsApp/Open Graph link previews.

## Security Architecture

- **Private 256-bit invitations:** Plaintext tokens are returned once; only an indexed 12-char prefix + bcrypt hash is stored (`O(1)` lookup, protected against full-table bcrypt DoS) with expiration and instant host revocation.
- **Strict RLS & explicit Data API grants:** Every `public` table enforces RLS scoped `to authenticated`, with non-recursive `SECURITY DEFINER` helpers isolated in an unexposed `private` schema and cross-tenant `group_id` IDOR checks.
- **Hardened receipt storage:** Private `receipts` bucket enforces an 8 MB max file size and `image/jpeg`, `image/png`, `image/webp` allowlist at the bucket level, plus magic-byte verification and strict path validation in `parse-receipt`.
- **Protected & rate-limited AI Edge Functions:** `OPENAI_API_KEY` lives exclusively in Supabase Edge Function secrets. Both functions enforce strict UUID validation, prompt-injection separation (`instructions` vs JSON `input`), fetch timeouts, and per-bill/per-hour rate limits (`ai_usage_logs`).
- **HTTP security headers (`vercel.json`):** Strict `Content-Security-Policy` (`script-src 'self'`), `Referrer-Policy: no-referrer` (preventing `?join=` token leakage), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, and `Permissions-Policy`.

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
2. Add the **Site Key** as `VITE_TURNSTILE_SITE_KEY` in **Vercel → Project Settings → Environment Variables** and redeploy.
3. Enable **CAPTCHA Protection → Cloudflare Turnstile** and paste the **Secret Key** in **Supabase Dashboard → Authentication → Bot and Abuse Protection**.

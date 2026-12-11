# Split la Cuenta

> **Cuentas claras, amistades largas.**

Spanish-first, mobile-first collaborative receipt splitting for restaurants. The MVP uses anonymous Supabase identities, private invitation links/QR, live collaboration, database-owned fairness checks, and two protected AI functions.

## Hackathon demo path

1. The host enters their name and creates a bill.
2. The host uploads a JPG, PNG, or WEBP receipt. The **Receipt AI** proposes structured data; the host reviews it before applying anything.
3. The host creates a one-time private invitation link and shares its QR code.
4. Friends enter a display name and join anonymously—no conventional account or password.
5. Everyone claims items. Updates, activity, totals, and fairness status refresh in real time.
6. The host can adjust tax, service, discount, and tip. PostgreSQL calculates the final participant totals.
7. Participants can ask the read-only Spanish AI assistant about verified calculations.

## Security choices

- Invitations use 256-bit random tokens. Only a bcrypt token hash is stored; the plaintext token is returned once to the host.
- Every guest has a Supabase anonymous Auth identity. RLS limits bills, items, claims, activity, and receipt files to authorized participants.
- A host may revoke an invitation. New invitations revoke the old active link.
- Receipts are stored in a private bucket under the uploader's user ID. Receipt reading verifies the caller, host ownership, and exact storage path before downloading.
- Browser code has **no OpenAI key**. The key is only a Supabase Edge Function secret.
- The assistant is read-only. It calls the database fairness/total RPC first and is instructed to use only that verified context.
- Monetary values are integer cents. The `get_bill_summary` database function controls allocation and deterministic rounding; AI never decides financial totals.

## Included product scope

| Feature | MVP status |
| --- | --- |
| QR/link guest join | Implemented with anonymous Auth, expiration, token hashes, and revocation |
| Live activity feed | Implemented with activity triggers + Supabase Realtime |
| Fairness checker | Implemented in PostgreSQL with unclaimed, overclaimed, component, total, and rounding checks |
| AI receipt reader | Implemented as `parse-receipt` Edge Function; host review required |
| AI dining assistant | Implemented as read-only `dining-assistant` Edge Function |
| Group analytics | Persistent `groups` and `group_members` schema is included; dashboard visualization is a next demo increment |
| Smart receipt memory | Privacy-scoped `receipt_memory` schema and indexes are included; exact/fuzzy suggestions are the next increment |

## Local setup

Requirements: Node 20+, a Supabase project with Anonymous Sign-Ins enabled, and the Supabase CLI if deploying database/functions from the terminal.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Fill only these browser-safe values in `.env.local`:

```ini
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

Do **not** put `OPENAI_API_KEY` in `.env.local`, Vercel browser variables, or a commit. `.env*` files are ignored by Git; `.env.example` is a safe placeholder only.

## Supabase deployment

Link this repository to the existing project and apply the migration. Use the Supabase Dashboard or CLI; never paste secrets into source files.

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase functions deploy parse-receipt
supabase functions deploy dining-assistant
```

In Supabase Edge Function secrets, set:

```bash
supabase secrets set OPENAI_API_KEY=... \
  OPENAI_RECEIPT_MODEL=gpt-4.1-mini \
  OPENAI_ASSISTANT_MODEL=gpt-4.1-mini
```

The migration creates the private `receipts` bucket, RLS policies, invitation RPCs, triggers, and Realtime publication. In Supabase Dashboard **Authentication → Providers**, enable **Anonymous Sign-Ins**. Add your deployed Vercel domain under **Authentication → URL Configuration**.

## Vercel deployment

Import the GitHub repository in Vercel, then define only:

```ini
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

Deploy. The app uses query-string invitation links, so it needs no special SPA rewrite.

## Demo validation checklist

- [ ] Host creates a bill and sees their host participant row.
- [ ] Host uploads one receipt image, corrects the proposed data, and applies it.
- [ ] Host shares a link/QR; a second incognito browser joins with a display name.
- [ ] Both windows see join/claim activity without a refresh.
- [ ] Claim fewer, exact, and excessive quantities to demonstrate fairness states.
- [ ] Change tax or tip; verify the participant total changes and activity event.
- [ ] Ask “¿Cuánto debo pagar?” and “¿La cuenta ya está cuadrada?”.
- [ ] Revoke the invite; confirm a new anonymous visitor cannot join with it.

## Architecture

```text
React/Vite UI
  ├─ Supabase Auth (anonymous guests)
  ├─ Postgres + RLS + trusted RPCs (bills, claims, fairness)
  ├─ Realtime (items, people, activity)
  ├─ Private Storage (receipt images)
  └─ Edge Functions
       ├─ parse-receipt → OpenAI image extraction → host review
       └─ dining-assistant → verified RPC context → read-only answer
```

## Next after the hackathon

1. Add a group analytics dashboard using the persistent group tables and monthly aggregate views.
2. Make receipt memory opt-in, then add exact/fuzzy normalized item suggestions. Add pgvector only if the evidence shows it improves matching.
3. Add receipt confidence highlighting and item-level correction history.
4. Add automated database/integration tests and production rate limiting for Edge Functions.

# Baton

A 20-second referral tool for the trusted adult a student confides in. One disclosure becomes consented, need-to-know routes to the right offices, ranked by which deadline closes first.

## Run it

**Windows:** double-click `start.bat`. It installs dependencies on the first run, starts Baton and opens http://localhost:3000. Close the window to stop it.

For the stage demo with a phone on the same Wi-Fi, use `start-phone.bat` instead. It prints the address to open on the phone.

**Any OS:**

```bash
npm install
npm run dev          # http://localhost:3000
```

Only one Baton dev server can run at a time. If it says another one is running, close the other window first.

No keys needed for the demo. Without an API key, the three seed messages use cached AI answers and anything else uses the keyword fallback. To use Claude, run `ant auth login` or put `ANTHROPIC_API_KEY` in `.env.local` (see `.env.example`).

To open it on a phone on the same Wi-Fi without the launcher: `npm run dev -- -H 0.0.0.0`, then visit `http://<laptop-ip>:3000`.

## Screens

| Path | Who | What |
| --- | --- | --- |
| `/staff` | Professor (projector) | Paste, see the scrub diff, route, edit the reply, send, watch status flip to Connected |
| `/inbox/demo` | Phone | Buzzes when the link arrives. Tap "turn on the buzz" once first |
| `/r/[token]` | Student | Route strip, shields, deadlines, per-office toggles, redaction preview, Approve & book |
| `/office/demo` | Second tab | Each office's scoped brief, arriving live |
| `/` | | Links and "Reset demo data" between rehearsals |

## How it works

- **Browser:** crisis gate (`src/lib/crisis.ts`) and identifier scrub (`src/lib/scrub.ts`). Only scrubbed text is sent.
- **AI, one narrow job** (`src/lib/server/triage.ts`): Claude labels up to 3 needs from a closed list of 12 and drafts the reply, validated with zod. Evidence must quote the scrubbed text. Order: demo cache → Claude (2 attempts) → keyword rules (`src/lib/fallback.ts`).
- **Code decides the rest:** service matching and cost-of-delay ranking (`src/lib/rank.ts`), and per-office briefs from a field allowlist (`src/lib/briefs.ts`). No AI text reaches an office.
- **Catalog:** `src/data/services.json` (25 services) and `src/data/deadlines.json`. In demo mode deadlines use `offset_days` from today.
- **Storage** (`src/lib/server/store.ts`): in memory locally, Supabase when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set (run `supabase/schema.sql`). Live screens poll every 1–1.5 s.

## Deploying (Vercel)

In-memory storage does not work across Vercel instances. Create the Supabase table, set the two Supabase env vars and `ANTHROPIC_API_KEY`, then deploy.

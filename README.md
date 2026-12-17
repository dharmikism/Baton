# Baton

> 🏆 **Winner** of the ServiceNow CoInnovation Day 2026 hackathon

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
| `/stage` | Projector | Staff laptop, student phone and office board, all live in device frames on one screen. Use it if phone mirroring fails |
| `/staff` | Professor (projector) | Paste a message **or tap up to 3 observations (tag mode, no text sent)**, see the scrub diff, route, edit the reply, send, watch status flip to Connected, with a live stopwatch from message to booked slot and the retell count |
| `/inbox/demo` | Phone | Buzzes when the link arrives. Tap "turn on the buzz" once first |
| `/r/[token]` | Student | Route strip, shields, deadlines, Relay reroutes, per-office toggles, redaction preview, Approve & book, then a QR pass per office. English / हिन्दी switch (or add `?lang=hi`) |
| `/relay` | Projector | The Relay: a dark stage view where the baton travels live from the professor to the student to each office. Open it in a tab of the same browser as `/staff` or `/stage` |
| `/poll` | Audience phones | Anonymous one-tap poll; pitch slide 1 shows the room's answers live until real survey data is added |
| `/train` | Staff | 3-minute referral drill: five situations, one decision each, with the reason |
| `/friend` | A worried friend | Same intake in Friend mode: words to say instead of a staff reply, a link to pass on with a share button, and the same live status. It is not a report: nothing reaches an office unless the student approves |
| `/self` | Student | Self-referral: the student writes their own note, same scrub, gate and consent screen. The home page shows a poster QR for it |
| `/pass/[token]` | Office | Opened by scanning the student's QR pass: the approved brief for that office only, plus "check in" |
| `/office/demo` | Second tab | Each office's scoped brief, arriving live, with check-ins and a "Right office ✓ / Not the right office" verdict that feeds routing memory |
| `/impact` | Dean, or the judges | Live pilot metrics: loop closed, median time to a booked slot, deadlines beaten, retells. Aggregates only, counts under 3 hidden. "Load a simulated term" fills it with clearly labelled synthetic data. The Routing memory panel shows verified patterns, AI calls avoided and match time; "Load verified cases (simulated)" seeds it |
| `/library` | Anyone watching | Where "Quick exit" lands: an ordinary library page with no Baton name |
| `/pitch` | Projector | The six pitch slides (arrow keys). Slide 1 reads `src/data/survey.json` |
| `/` | | Links, poster QR and "Reset demo data" between rehearsals |

## Before the demo

- **Survey data:** put your real results in `src/data/survey.json` and set `"placeholder": false`. Until then slide 1 says "placeholder" on the chart.
- **Campus details:** the emergency number in `src/lib/crisis.ts` and the catalog in `src/data/` are demo data.
- **Test set:** `scripts/test-messages.json` has 20 messages (5 routine, 10 mixed, 5 crisis). With the app running, `npm run eval` checks the crisis gate, its speed, and that each message gets a sensible need.
- **Routing memory test:** `scripts/memory-test.json` has 24 held-out messages worded differently from every stored phrase. With the app running, `npm run eval:memory` prints a learning curve (0, 10, 25, 52 verified patterns). It also checks that memory stays quiet when the right office was never learned. It erases routing memory on that server, saved patterns included.
- **Backup video:** with the app running, `npm run record-demo` drives the real UI on `/stage` through the Rahul script with captions and saves `demo-video/baton-demo.webm` (about 75 s). It needs Edge or Chrome, plus a one-time `npx playwright-core install ffmpeg`. It also works as a click-level end-to-end test.
- **Phone QR scanning** needs `start-phone.bat`, so the QR holds the laptop's network address instead of `localhost`.

## How it works

- **Browser:** crisis gate (`src/lib/crisis.ts`) and identifier scrub (`src/lib/scrub.ts`). Only scrubbed text is sent.
- **AI, one narrow job** (`src/lib/server/triage.ts`): Claude labels up to 3 needs from a closed list of 12 and drafts the reply, validated with zod. Evidence must quote the scrubbed text. Order: demo cache → Claude (2 attempts) → keyword rules (`src/lib/fallback.ts`).
- **Pipeline tracker** (`src/components/Pipeline.tsx`): the staff screen shows each step (scrub, crisis gate, AI, ranking, student, offices) lighting up with its real timing. The first two steps sit inside a "never leaves this browser" boundary. On Route, identifiers are struck through one after another.
- **Tag mode** (`src/lib/tags.ts`): 11 observation tags map to need categories in code. Only tag ids leave the browser and no AI is called.
- **Routing memory** (`src/lib/server/memory.ts`): when an office marks a brief "Right office" and the student ticked "Let my situation help route other students" (off by default), the need's short scrubbed quote is kept with that office. Similar phrases from different referrals join one pattern; it routes others only after 3 separate confirmations. Safety and crisis referrals are never learned. Matching runs on the server with a small local model (MiniLM, about 23 MB, downloaded once into `.models/`), clause by clause, with word overlap as the fallback. If every need the keyword check sees is matched, memory answers alone and no AI call is made; otherwise the AI runs and memory only picks the verified office. Crisis text never reaches memory. The office can also pick what helped from a closed list (`src/lib/solutions.ts`); once 3 referrals share a fix, `/self` shows it to the next student before any referral is created. Memory is saved in `.data/` locally or the `baton_memory` table in Supabase.
- **Code decides the rest:** service matching and cost-of-delay ranking (`src/lib/rank.ts`), and per-office briefs from a field allowlist (`src/lib/briefs.ts`). No AI text reaches an office. A safety concern always adds a confidential counselling stop.
- **Relay:** a service with no slot within 48 hours (`typical_wait_hours`) hands over to its `backup_service_id`, keeping the original deadline. The demo shows it on the hostel message: room change (5-day wait) goes to the resident tutor.
- **QR pass:** each booked stop gets a pass token derived from the student's link (HMAC). Only its hash is stored. Every pass view, check-in, approval and decline goes to the referral's audit log.
- **Student safety:** the student pages have a "Quick exit" button (or Esc twice) that swaps the page for `/library` and removes it from the back button. Each stop has "Why this stop?" with the quoted words that led to it, and the rule that ranked it.
- **Impact** (`src/lib/server/impact.ts`): aggregates computed from stored referrals, with any count of 1–2 suppressed. The simulated term is seeded, so it's identical at every rehearsal, and flagged `simulated`, so it never reaches the office or phone screens.
- **Hindi:** UI text and catalog translations in `src/lib/i18n.ts` and `src/data/hi.json`. Brief values stay exactly as the office receives them.
- **Catalog:** `src/data/services.json` (26 services) and `src/data/deadlines.json`. In demo mode deadlines use `offset_days` from today.
- **Storage** (`src/lib/server/store.ts`): in memory locally, Supabase when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set (run `supabase/schema.sql`). Live screens poll every 1–1.5 s.

## Deploying (Vercel)

In-memory storage does not work across Vercel instances. Create the Supabase table, set the two Supabase env vars and `ANTHROPIC_API_KEY`, then deploy.

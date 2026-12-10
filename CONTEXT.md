# Baton: project context

Everything needed to pick this project up cold: what it is, how it's built, why it's built that way, and what's left. For run instructions, see the README.

## The idea

Students in trouble rarely go straight to a support office. They tell whoever they trust: a professor, a TA, a hostel warden, a mentor. That person usually doesn't know which office handles what, so the student retells the story several times, or never gets help.

Baton is a 20-second referral tool for that trusted adult:

1. The professor pastes the student's message, or taps up to 3 observations.
2. Names, roll numbers, emails and phone numbers are removed **in the browser**, before anything is sent.
3. A crisis check runs first, on the device. If it matches, the crisis card appears immediately.
4. An AI labels the needs from a closed list of 12 categories and drafts a warm reply.
5. Code (not the AI) matches needs to campus services and ranks them by which deadline closes first.
6. The student gets a private link and sees the route, what each office would see and what it wouldn't, and decides. Nothing reaches any office until the student taps Approve.
7. Each office gets its own scoped brief. The professor only sees "Connected ✓".

Pitch line: *"The AI labels needs. Code decides who sees what. The student decides last."*

## Status (December 2026)

**Built and tested:**
- All 10 must-haves from the build plan.
- All 6 should-haves: tag mode, Relay rerouting, Hindi switch, self-referral, QR pass, and the retell counter with time to connect.
- An accessibility pass, in-app pitch slides, and a 20-message test set. `npm run eval` passes 20/20 with the keyword fallback.

**Added after studying winning hackathon projects in this space:**

| Inspired by | What winners did | What Baton does |
| --- | --- | --- |
| Haven (MongoDB AI Hackathon winner) | Discreet help for people who are being watched | Quick exit on student pages (button or Esc twice), which lands on a neutral library page |
| CUCU (Pfizer 2024, 2nd) and AiPhysical (regional 1st) | An admin dashboard for staff and leadership | `/impact`, but privacy-first: aggregates only, small counts hidden, no text. It shows the three pilot metrics live |
| TrueVoice (hackathon winner) | Non-directive, explains options, never pushes | "Why this stop?" on every stop, and a "Student said no" count shown as a healthy sign |
| SafeSupportAI (HackRx 3.0 winner) | Answers grounded in citations, failing closed | Every need must quote the student's words or it is dropped; the student sees those quotes |

The common thread in the winners: one-sentence problem, a live demo that proves behaviour, honest limits, and a visible impact number. The `/impact` page and the "See it live" link on the pitch's Impact slide cover the last of these.

**UI for the judges:** a live pipeline tracker on the staff screen (each step lights up with its real timing, inside a visible "never leaves this browser" boundary), an animated redaction sweep, a Sent → Opened → Connected timeline, and `/stage`, which shows all three screens at once.

**Not yet done (needs a person, not code):**
- [ ] Real survey results in `src/data/survey.json`, then set `"placeholder": false`. Slide 1 is marked placeholder until then.
- [ ] Real campus data: the emergency number in `src/lib/crisis.ts`, services and deadlines in `src/data/`, and which services have reporting duties.
- [ ] Test the live AI path with an API key. So far only the demo cache and the keyword fallback have been exercised.
- [ ] Try `start-phone.bat` on the venue-like network, including scanning a QR pass from a phone.
- [ ] Before the pitch, load the simulated term on `/impact` (it is clearly labelled as simulated), or explain that it fills with real data in a pilot.
- [x] Backup video: `npm run record-demo` records it automatically from `/stage` (saved to `demo-video/`, kept out of git). Re-record after any UI change.
- [ ] Rehearse the 3-minute pitch (once with Wi-Fi off).

## Screens

| Path | Who | Purpose |
| --- | --- | --- |
| `/stage` | Projector | All three screens live in device frames; the fallback for failed mirroring |
| `/staff` | Professor, on the projector | Paste or tap, scrub diff, routes, reply, live status |
| `/inbox/demo` | Demo phone | Stands in for the SMS carrying the link; vibrates and chimes |
| `/r/[token]` | Student | Route strip, shields, deadlines, toggles, redaction preview, Approve & book, QR passes, English / हिन्दी |
| `/self` | Student | Self-referral, same pipeline |
| `/pass/[token]` | Office | Opened by scanning a QR pass: that office's brief, plus check-in |
| `/office/demo` | Second tab | Three office columns; briefs arrive live |
| `/impact` | Dean, judges | Live pilot metrics, aggregates only, small counts hidden |
| `/library` | Anyone watching | Neutral page that "Quick exit" jumps to |
| `/pitch` | Projector | Six slides, arrow keys |

## How it's built

Next.js 16 (App Router, Cache Components on), TypeScript, Tailwind v4, zod, and the Anthropic SDK. Supabase is optional.

| Concern | Where | Notes |
| --- | --- | --- |
| Scrub | `src/lib/scrub.ts` | Regex, demo roster names and greeting or sign-off heuristics. Browser only. |
| Crisis gate | `src/lib/crisis.ts` | English, Hinglish and Devanagari phrases with word boundaries. Runs before any network call. |
| AI triage | `src/lib/server/triage.ts` | Order: demo cache → model (2 attempts) → keyword rules (`src/lib/fallback.ts`). Evidence must quote the scrubbed text, or that need is dropped. |
| Tag mode | `src/lib/tags.ts` | Tags map to categories in code. No text and no AI. |
| Ranking | `src/lib/rank.ts` | One stop per office, sorted by days left. Urgent tone puts wellbeing first. Safety always adds a confidential stop. Relay applies at 48 h. Max 3 stops. |
| Briefs | `src/lib/briefs.ts` | Per-office field allowlist from the catalog. Pure, so the student preview uses the same function as the server. |
| Catalog | `src/data/services.json`, `deadlines.json`, `hi.json` | 26 services and 8 deadlines. In demo mode deadlines are `offset_days` from today. |
| Storage | `src/lib/server/store.ts` | In memory by default; Supabase if both env vars are set (`supabase/schema.sql`). |
| Live updates | `src/lib/use-poll.ts` | Polling every 1–3 s, not websockets. |

## Decisions and why

- **The AI never names services or decides routing.** It can only pick from 12 labels, so it can't invent an office, and the routing logic can be audited.
- **No AI-written text ever reaches an office.** Briefs are built from templates and allowlisted fields.
- **Honest privacy wording.** The badge says "Names, IDs and contacts removed before AI", never "no personal data", because health and family context still goes to the model.
- **The crisis gate doesn't depend on the AI.** An AI "safety" label only adds a second check.
- **The referrer sees status only:** Sent, Opened, Connected or Declined. Never which office or what was shared.
- **Links are tokens:** random, only the sha256 is stored, and they expire after 7 days. Data is kept for 30 days. QR passes are derived from the student's token, and only their hash is stored.
- **Audit log:** every referral records when it was created, opened, approved or declined, and when each pass was viewed or checked in.
- **One JSON document per referral** instead of the 5 tables in the original plan. This is simpler, and it works the same in memory and in Supabase.
- **Polling instead of Supabase Realtime.** Works offline on localhost and on any network.
- **No `temperature` setting.** Current models reject it. Structured output, low effort and validation give consistency instead.
- **Slides are an app route**, so they work offline and stay consistent with the product.
- **Demo mode** (on unless `DEMO_MODE=0`) keeps "closes in 2 days" true on any day, and serves cached answers for the 3 seed messages.

## Demo script

Seed message, pasted on stage:

> Ma'am, sorry I missed lab again. I've been doing night shifts at my uncle's shop since dad's surgery last month and I'm behind on everything. Can I submit the record next week? – Riya, 22BCE1043

The expected route is:
1. Emergency Student Fund (closes in 2 days).
2. Lab attendance and record extension.
3. Counselling, marked optional and confidential.

Relay shows on the hostel seed message: the room change has a 5-day wait, so the route goes to the resident tutor.

## Gotchas

- **One dev server per project.** Next 16 refuses to start a second one. If `start.bat` fails, close any other Baton window or stray `node` process first.
- **QR passes encode the page's own address.** On `localhost` a phone can't open them, so use `start-phone.bat` for the phone demo.
- **In-memory storage is per process.** On Vercel, use Supabase.
- **This Next.js version differs from older docs.** Read the guides in `node_modules/next/dist/docs/` before changing framework-level code.

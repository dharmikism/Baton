# Baton: project context

Everything needed to pick this project up cold: what it is, how it's built, why it's built that way, and what's left. For run instructions, see the README.

## The idea

Students in trouble rarely go straight to a support office. They tell whoever they trust: a professor, a TA, a hostel warden, a mentor, or a friend. That person usually doesn't know which office handles what, so the student retells the story several times, or never gets help.

Baton is a 20-second referral tool for that trusted person. A worried friend can start one too (Friend mode): they get words to say and a link to pass on, and they never file a report about anyone.

1. The professor pastes the student's message, or taps up to 3 observations.
2. Names, roll numbers, emails and phone numbers are removed **in the browser**, before anything is sent.
3. A crisis check runs first, on the device. If it matches, the crisis card appears immediately.
4. An AI labels the needs from a closed list of 12 categories and drafts a warm reply.
5. Code (not the AI) matches needs to campus services and ranks them by which deadline closes first.
6. The student gets a private link and sees the route, what each office would see and what it wouldn't, and decides. Nothing reaches any office until the student taps Approve.
7. Each office gets its own scoped brief. The professor only sees "Connected ✓".

Pitch line: *"Students don't tell the right office. They tell whoever they trust: a professor, a warden, a friend. Baton turns each of them into a right front door."*

Trust line: *"The AI labels needs. Code decides who sees what. The student decides last."*

Opening hook: many campuses hand staff a printed "Red Folder" (recognise, respond, refer). Baton is the Red Folder that acts.

Why now: the Supreme Court's 2025 Sukdeb Saha guidelines require written referral protocols, and staff training on referral at least twice a year. Baton is that protocol as a 20-second tool.

## Status (December 2026)

**Built and tested:**
- All 11 must-haves from the updated build plan (`Tab 1.md`), including Friend mode (`/friend`) and the time from message to booked slot, shown as a live stopwatch on the staff and friend screens.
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

**After a strict self-review (11 Dec 2026):**
- The crisis gate missed 5 of 6 indirect phrasings ("I can't do this anymore", "I just want to disappear"…). It now covers indirect warning signs in English, Hinglish and Devanagari; 5 such cases were added to the test set (`npm run eval`: 25/25, no false alarms on the 15 non-crisis messages).
- Friend mode starts in tag mode and asks before a friend pastes someone else's words.
- Slide 1 asks the room live (`/poll`) instead of showing "[N]" while there's no survey data.
- `/train`: a 3-minute referral drill, so "Baton is the protocol" also covers "and the training".
- The Connected card says retells are zero by design and slots come from a demo calendar.

**Verified routing memory (11 Dec 2026):** every referral an office confirms makes the next similar one faster, without a fresh AI guess.
- Student opt-in at approval ("Let my situation help route other students", off by default). The office marks "Right office ✓" or "Not the right office" on its brief (`/api/memory/verify`); it isn't told whether the student opted in.
- Only the need's short scrubbed quote, its label and the confirmed office are kept, never the message, a name or which referral (a one-way hash stops one referral confirming twice). A pattern is active after 3 separate confirmations, and a pending one shows only "1 of 3" with no words. Safety and crisis referrals are never learned; crisis text skips memory entirely.
- Matching: a local MiniLM model on the server (no API call), clause by clause, cosine ≥ 0.42 (calibrated on the held-out set), word overlap if the model can't load. Memory answers alone only if it matches every need the keyword rules see; otherwise the AI still runs and memory just picks the verified office.
- `npm run eval:memory` (24 held-out paraphrases, 3 off-topic): with 0 / 10 / 25 / 52 verified patterns, AI calls avoided 0% / 43% / 67% / 81%, memory precision 100% at every step, no false answers on off-topic messages, about 25 ms per lookup.
- Shown on `/staff` ("Matched 2 staff-verified cases · no AI call · 33 ms"), the pipeline tracker, `/relay`, and a Routing memory panel on `/impact` with a clearly labelled simulated seed (`src/data/memory-seed.json`).
- **What helped (12 Dec 2026):** after "Right office ✓" the office can pick the fix from a closed list (`src/lib/solutions.ts`), never free text. Once 3 separate referrals share a fix, `/self` shows it before any referral exists: the fix, the office and what to bring, with "Book this", "Just keep this info", "This isn't my situation" (re-routes without memory) and "Change my message". Students never see another student's words, and the card never shows in a crisis.
- Memory survives restarts: `.data/routing-memory.json` locally (gitignored), the `baton_memory` table with Supabase (re-run `supabase/schema.sql`). Patterns still under 3 confirmations after 180 days are deleted. Demo reset and `npm run eval:memory` erase it.
- Limits: the seed is simulated until a real term's verdicts exist. If the right office was never learned, memory can still suggest a wrong one.
- **Subject check (12 Dec 2026):** a message that names another office's subject (`src/lib/subjects.ts`) can't be answered by a learned case from a different one. `npm run eval:memory` now also measures the worst case, where the right office was never learned: 3 of 21 wrong suggestions (8 of 21 before), and 2 of 10 on fresh messages not used for tuning.

**After the visit (12 Dec 2026):** once the student has checked in, the slot has passed or the office has given its verdict, their page asks "Did this help?" (English and Hindi).
- "Not yet" offers the next office covering the same need (`src/lib/server/followup.ts`: the named backup, then the shortest wait, never one already tried). It opens a new consent page with their words carried over; nothing is sent until they approve.
- The office and the referrer never see the answer. `/impact` shows only "Visits that helped", hidden while either side has fewer than 3 answers.
- If the student says "not yet", the fix the office named doesn't count towards what is shown to others.
- Limit: the link still expires after 7 days, so a later answer isn't possible.

**CI:** `.github/workflows/ci.yml` runs lint, build and the 25-message test set (crisis cases included) on every push, with no keys needed.

**Friendlier UI (earlier pass):** the home page opens with three doors ("A student told me something", "My friend is going through something", "I'm the one who needs help"). The intake has numbered steps, role chips with icons, a "What happens next" panel, and plainer words ("Find the right help", "3 places that can help"). The student page opens with a greeting and three reassurance chips.

**UI for the judges:** a live pipeline tracker on the staff screen (each step lights up with its real timing, inside a visible "never leaves this browser" boundary), an animated redaction sweep, a Sent → Opened → Connected timeline, and `/stage`, which shows all three screens at once.

**Not yet done (needs a person, not code):**
- [ ] Real survey results in `src/data/survey.json` (question 1 for the chart, question 3 for `retells.pct`), then set `"placeholder": false`. Slide 1 is marked placeholder until then.
- [ ] Real campus data: the emergency number in `src/lib/crisis.ts`, services and deadlines in `src/data/`, and which services have reporting duties.
- [ ] Test the live AI path with an API key, including about 10 messages nobody has seen, typed the way a judge would. So far only the demo cache and the keyword fallback have been exercised.
- [ ] Try `start-phone.bat` on the venue-like network, including scanning a QR pass from a phone.
- [ ] Before the pitch, load the simulated term on `/impact` (it is clearly labelled as simulated), or explain that it fills with real data in a pilot.
- [x] Backup video: `npm run record-demo` records it automatically from `/stage` (saved to `demo-video/`, kept out of git). Re-record after any UI change.
- [ ] Rehearse the 3-minute pitch (once with Wi-Fi off).

## Screens

| Path | Who | Purpose |
| --- | --- | --- |
| `/stage` | Projector | All three screens live in device frames; the fallback for failed mirroring |
| `/staff` | Professor, on the projector | Paste or tap, scrub diff, routes, reply, live status, message-to-booked-slot clock |
| `/relay` | Projector | **The Relay**: dark full-screen view of one referral as a baton moving down a line. Laptop steps arrive instantly over a same-browser channel (no server, works offline); phone and office steps come from `/api/relay`, which returns only counts, timings, office names and field labels. Offices stay locked until the student approves, then light up in their shield colours |
| `/poll` | Audience phones | "Ask the room": one anonymous tap on who they told first. Slide 1 fills live while the survey is still a placeholder |
| `/train` | Staff | Referral drill: five real situations, one decision each, with the reason. The twice-a-year training from the Sukdeb Saha guidelines |
| `/friend` | A worried friend | Same intake: words to say instead of a staff reply, and a link to pass on. Not a report |
| `/inbox/demo` | Demo phone | Stands in for the SMS carrying the link; vibrates and chimes |
| `/r/[token]` | Student | Route strip, shields, deadlines, toggles, redaction preview, Approve & book, QR passes, English / हिन्दी |
| `/self` | Student | Self-referral, same pipeline |
| `/r/[token]` after the visit | Student | "Did this help?", and the next option if not |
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
| Routing memory | `src/lib/server/memory.ts` | Office-verified phrase → office patterns, K=3 to activate, local embedding match with word-overlap fallback. Opt-in only. `src/data/memory-seed.json` is the simulated seed. |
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
- **Demo mode** (on unless `DEMO_MODE=0`) keeps "closes in 2 days" true on any day, and serves cached answers for the 4 seed messages (3 staff, 1 friend).
- **Friend mode uses fixed words unless the AI writes them.** If a friend's request is answered from the cache, the rules or the tags, the reply is replaced with one fixed, reviewed friend message, so a friend never gets a professor's note.
- **Message to booked slot is measured without mixing clocks:** the time from "Find the right help" to the link being made is measured on the referrer's device, and the time from link to booking on the server.

## Demo script

Seed message, pasted on stage:

> Ma'am, sorry I missed lab again. I've been doing night shifts at my uncle's shop since dad's surgery last month and I'm behind on everything. Can I submit the record next week? – Rahul, 22BCE1043

The expected route is:
1. Emergency Student Fund (closes in 2 days).
2. Lab attendance and record extension.
3. Counselling, marked optional and confidential.

Friend mode seed ("A friend's WhatsApp" on `/friend`): Karan's late-night message about the hostel fee and skipping meals. The friend gets the fee instalment plan, the mess meal card and optional counselling, plus words to say and a share button.

Relay shows on the hostel seed message: the room change has a 5-day wait, so the route goes to the resident tutor.

## Judge Q&A (new answers from the updated plan)

| Question | Answer |
| --- | --- |
| Isn't this Starfish or EAB early alerts? | Those send academic flags to advisors, and faculty use is low (36.5% at one US campus). Baton covers any need, asks the student first, and books the slot in the same moment. |
| Other teams route students too. What's different? | Every other entry we found waits for the student to start or watches their data. Baton starts with the person they already told. |
| Can a friend report on someone? | No. A friend gets words to say and a link to pass on. Nothing reaches an office unless the student approves. |
| What does it cost to run? | About $0.025 (roughly ₹2) per referral that uses the AI: one call at $4 per million input tokens and $20 per million output, about 1,200 tokens in and up to 1,000 out with thinking. Tag mode and the demo cache cost nothing. This corrects the plan's "a fraction of a rupee", which would only hold on a much smaller model. |
| Isn't the AI guessing every time? | Not after a term. When an office confirms it was the right place (and the student opted in), a few scrubbed words are kept with that office. After 3 separate confirmations, similar messages are routed from that memory with no AI call: 81% of our held-out test messages, all to the right office. |
| Does the AI provider train on what we send? | No, not by default: Anthropic doesn't use commercial API inputs or outputs for training unless you opt in or send feedback. The trust slide says so. |

The full Q&A list is in the build plan (`Tab 1.md`).

## Gotchas

- **One dev server per project.** Next 16 refuses to start a second one. If `start.bat` fails, close any other Baton window or stray `node` process first.
- **QR passes encode the page's own address.** On `localhost` a phone can't open them, so use `start-phone.bat` for the phone demo.
- **In-memory storage is per process.** On Vercel, use Supabase. Routing memory uses Supabase too, and other instances pick up new patterns within 30 seconds.
- **Routing memory model:** the first run downloads MiniLM (about 23 MB) into `.models/` (gitignored), so do it once with internet before the venue. The library's own file cache breaks inside Next (it hands back Node's pooled buffer), so `memory.ts` uses its own small file cache. `BATON_MEMORY_EMBED=off` uses word overlap only; `BATON_MODEL_DIR` moves the cache (use `/tmp/...` on Vercel).
- **This Next.js version differs from older docs.** Read the guides in `node_modules/next/dist/docs/` before changing framework-level code.

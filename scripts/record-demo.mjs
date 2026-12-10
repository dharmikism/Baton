/**
 * Records the backup demo video by driving the real UI on /stage
 * (the plan's Rahul script, about 90 seconds), with captions.
 *
 * Usage: start the app (start.bat or `npm run dev`), then
 *   npm run record-demo            (or: node scripts/record-demo.mjs [baseUrl])
 * Needs Microsoft Edge or Google Chrome installed. First run only:
 *   npx playwright-core install ffmpeg
 * Output: demo-video/baton-demo.webm
 */
import { chromium } from "playwright-core";
import { mkdirSync, renameSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT_DIR = "demo-video";
const SIZE = { width: 1600, height: 900 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  for (const channel of ["msedge", "chrome"]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      /* try the next browser */
    }
  }
  throw new Error("Couldn't start Edge or Chrome. Install one of them, then try again.");
}

mkdirSync(OUT_DIR, { recursive: true });
await fetch(`${BASE}/api/demo/reset`, { method: "POST" }).catch(() => {
  console.error(`Can't reach ${BASE}. Start the app first.`);
  process.exit(2);
});

const browser = await launch();
const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT_DIR, size: SIZE } });
const page = await context.newPage();

/** A caption bar over the stage, like subtitles. */
async function caption(text, holdMs = 2500) {
  await page.evaluate((t) => {
    let el = document.getElementById("rec-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "rec-caption";
      el.style.cssText =
        "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;max-width:80%;" +
        "background:rgba(28,25,23,.92);color:#fff;font:600 22px/1.35 system-ui,sans-serif;" +
        "padding:12px 22px;border-radius:14px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.3);transition:opacity .3s";
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
  await wait(holdMs);
}

await page.goto(`${BASE}/stage`, { waitUntil: "networkidle" });
const frameFor = (part) => page.frames().find((f) => f.url().includes(part));
const studentFrame = () => frameFor("/r/");
/** Clicks scroll the staff page; bring the pipeline and routes back into view. */
const staffTop = () => frameFor("/staff")?.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
const staff = page.frameLocator('iframe[title="Staff screen"]');
const phone = page.frameLocator('iframe[title="Student phone"]');
const office = page.frameLocator('iframe[title="Office view"]');
await staff.getByRole("button", { name: "Missed lab, night shifts" }).waitFor();
await phone.getByText("Tap to turn on the buzz").click();

await caption("Rahul missed lab again, and tells the professor. Not the Financial Aid office. The professor.", 4000);
await staff.getByRole("button", { name: "Missed lab, night shifts" }).click();
await caption("The professor pastes the message. Baton has 20 seconds of their attention.", 3500);

await staff.getByRole("button", { name: "Find the right help →" }).click();
await staff.getByText("What left this browser").scrollIntoViewIfNeeded();
await caption("Watch the name and roll number disappear before anything leaves this laptop.", 3500);
await staff.getByRole("heading", { name: /places that can help/ }).waitFor();
await staffTop();
await caption("A crisis check runs first, in the browser. The AI only labels needs.", 3500);
await caption("Code ranks the offices by which deadline closes first: the Emergency Fund closes in 2 days.", 4500);
await caption("A warm reply is drafted in the professor's voice. One tap sends it with a private link.", 3500);

await staff.getByRole("button", { name: "Send to student" }).click();
await staffTop();
await caption("Rahul's phone buzzes.", 2500);
await phone.getByText("Open your route →").first().click();
await phone.getByRole("heading", { name: "Your route" }).waitFor();
await caption("Every stop shows its shield, its deadline, and exactly what that office will and won't see.", 4500);


for (const y of [450, 950, 1500]) {
  await studentFrame()?.evaluate((top) => window.scrollTo({ top, behavior: "smooth" }), y);
  await wait(1600);
}
await caption("The attendance office only sees “verified temporary disruption”. Never the surgery.", 4000);

const counselling = phone.getByRole("switch", { name: /Counselling/ });
if (await counselling.count()) {
  await counselling.first().click();
  await caption("Counselling is optional and confidential. Rahul chooses to add it.", 3000);
}
await phone.getByLabel(/Your name/).pressSequentially("Rahul Sharma", { delay: 90 });
await caption("The name is shared only now, and only with the offices Rahul approves.", 3000);
await phone.getByRole("button", { name: /Approve & book/ }).click();
await phone.getByText("You're booked").waitFor();
await staffTop();
await caption("Booked. Each office got its own scoped brief, live.", 4000);

await office.getByText("Emergency Student Fund").first().waitFor();
await caption("Three offices, three different briefs. Nothing reached them before Rahul tapped Approve.", 4500);
await staff.getByText("Connected", { exact: true }).first().waitFor();
await caption("The professor sees one word: Connected. Retells: zero. The clock shows message to booked slot.", 4500);
await caption("A professor, a warden, a friend: Baton turns each of them into a right front door.", 4000);

const video = page.video();
await context.close();
await browser.close();
const raw = await video.path();
const target = join(OUT_DIR, "baton-demo.webm");
if (existsSync(target)) rmSync(target);
renameSync(raw, target);
console.log(`Saved ${target}`);

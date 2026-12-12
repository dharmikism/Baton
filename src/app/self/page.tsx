"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { EarlierCases, type EarlierCase } from "@/components/EarlierCases";
import { CrisisCard } from "@/components/CrisisCard";
import { QuickExit } from "@/components/QuickExit";
import { ScrubDiff } from "@/components/ScrubDiff";
import { BatonMark, Card, DemoLabel, btn } from "@/components/ui";
import { SELF_ROLE } from "@/lib/categories";
import { crisisMatches } from "@/lib/crisis";
import type { TriageOutput, TriageSource } from "@/lib/schemas";
import type { StopView } from "@/lib/server/views";
import { scrub } from "@/lib/scrub";

interface Triaged {
  triage: TriageOutput;
  source: TriageSource;
  text: string;
  crisis: boolean;
  routes: StopView[];
  prefer: Record<string, string>;
  memory: { matches: Omit<EarlierCase, "stop">[] } | null;
  error?: string;
}

/** Earlier cases whose office (or its Relay backup) is actually on this student's route. */
function earlierCases(tri: Triaged): EarlierCase[] {
  return (tri.memory?.matches ?? []).flatMap((m) => {
    const stop = tri.routes.find((r) => r.serviceId === m.serviceId || r.reroutedFrom === m.serviceId);
    return stop ? [{ ...m, stop }] : [];
  });
}

/**
 * Self-referral: the student writes their own note and gets the same pipeline,
 * the same scrub, the same crisis gate and the same consent screen.
 * Reached from a QR poster, for students who haven't told anyone yet.
 * If offices confirmed earlier cases like this one, the student sees what
 * helped first, and no referral exists until they choose to go on.
 */
export default function SelfReferralPage() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [crisis, setCrisis] = useState<string[] | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<{ tri: Triaged; cases: EarlierCase[] } | null>(null);
  const scrubbed = useMemo(() => scrub(text), [text]);

  async function createReferral(tri: Triaged): Promise<string> {
    const ref = await fetch("/api/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scrubbedText: tri.text,
        role: SELF_ROLE,
        triage: tri.triage,
        source: tri.source,
        replyText: tri.triage.reply_draft,
        prefer: tri.prefer,
      }),
    });
    const json = await ref.json();
    if (!ref.ok) throw new Error(json.error ?? "Something went wrong");
    return json.link;
  }

  async function book(tri: Triaged) {
    setBusy(true);
    setError(null);
    try {
      router.push(await createReferral(tri));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  async function go(skipMemory = false) {
    if (!text.trim()) return;
    // Crisis gate first, on this device, before anything is sent.
    const matched = crisisMatches(text);
    if (matched.length) setCrisis(matched);
    setBusy(true);
    setError(null);
    try {
      const s = scrub(text);
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scrubbedText: s.scrubbed, role: SELF_ROLE, skipMemory }),
      });
      const tri = (await res.json()) as Triaged;
      if (!res.ok) throw new Error(tri.error ?? "Something went wrong");
      if (tri.crisis && !matched.length) setCrisis([]);

      // Earlier cases first. Never in a safety situation.
      const cases = matched.length || tri.crisis ? [] : earlierCases(tri);
      if (cases.length) {
        setSuggested({ tri, cases });
        setBusy(false);
        return;
      }

      const link = await createReferral(tri);
      // With a safety concern, stay on the crisis card and let the student choose to continue.
      if (matched.length || tri.crisis) setLink(link);
      else router.push(link);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-6 pt-12">
      <QuickExit />
      <header className="mb-6 flex items-center justify-between">
        <span className="flex items-center gap-2 font-semibold">
          <BatonMark /> Baton
        </span>
        <span className="text-xs text-muted">No login · no name needed</span>
      </header>

      <div className="intake-intro">
      <h1>Find help for yourself.</h1>
      <p>
        Write what's going on, in your own words. We'll show you which campus offices can help and what each one would
        see. Nothing is sent to any office until you approve it.
      </p>
      </div>

      {crisis ? (
        <div className="mt-5 space-y-4">
          <CrisisCard matched={crisis} audience="student" />
          {link ? (
            <button className={`${btn.secondary} w-full`} onClick={() => router.push(link)}>
              Continue to my support route
            </button>
          ) : (
            <p className="text-center text-sm text-muted" aria-live="polite">
              Preparing your route…
            </p>
          )}
        </div>
      ) : suggested ? (
        <EarlierCases
          cases={suggested.cases}
          others={suggested.tri.routes.filter((r) => !suggested.cases.some((c) => c.stop.serviceId === r.serviceId))}
          busy={busy}
          error={error}
          onBook={() => book(suggested.tri)}
          onNotMine={() => go(true)}
          onEdit={() => {
            setSuggested(null);
            setError(null);
          }}
        />
      ) : (
        <Card className="mt-5">
          <label htmlFor="self-msg" className="block text-sm font-medium">
            What's going on?
          </label>
          <textarea
            id="self-msg"
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={busy}
            rows={6}
            placeholder="For example: I've missed a lot of classes because I'm working evenings, and the fee deadline is coming up…"
            className="mt-1 w-full resize-y rounded-xl border border-line px-3 py-2 leading-relaxed read-only:bg-paper"
          />
          <p className="mt-1 text-xs text-muted">
            Your name, roll number, email and phone number are removed on this phone before anything is sent.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <button className={btn.primary} onClick={() => go()} disabled={!text.trim() || busy}>
              {busy ? "Finding your route…" : "Show me where to go"}
            </button>
            {error && (
              <span role="alert" className="text-sm text-danger">
                {error}
              </span>
            )}
          </div>
        </Card>
      )}

      {text.trim() && !crisis && !suggested && (
        <div className="mt-4">
          <ScrubDiff result={scrubbed} sent={busy} audience="student" />
        </div>
      )}

      <DemoLabel className="mt-6 block text-center" />
    </div>
  );
}

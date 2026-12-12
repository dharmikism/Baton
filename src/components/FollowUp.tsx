"use client";

import { useState } from "react";
import { btn } from "@/components/ui";
import { CRISIS_CONTACTS } from "@/lib/crisis";
import { STRINGS, serviceText, type Lang } from "@/lib/i18n";
import type { BookedStop } from "@/lib/server/views";

/**
 * "Did this help?", asked once the visit has happened. "Not yet" offers the
 * next office with the same words carried over, so it isn't a dead end.
 */
export function FollowUp({ stop, token, lang, onChange }: {
  stop: BookedStop;
  token: string;
  lang: Lang;
  onChange: (booked: BookedStop[]) => void;
}) {
  const t = STRINGS[lang].followUp;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function post(path: string, body: object) {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, serviceId: stop.serviceId, ...body }),
      });
      if (!res.ok) throw new Error();
      return await res.json();
    } catch {
      setFailed(true);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function answer(outcome: "helped" | "not_yet") {
    const json = await post("/api/followup", { outcome });
    if (json) onChange(json.booked);
  }
  async function goNext() {
    const json = await post("/api/followup/next", {});
    // A full load, so the page starts fresh on the new link.
    if (json) window.location.assign(json.link);
  }

  const next = stop.next ? serviceText(stop.next, lang) : null;
  return (
    <div className="mt-3 rounded-xl border border-line p-3 text-sm" aria-live="polite">
      {stop.outcome === null && (
        <>
          <p className="font-semibold">{t.ask}</p>
          <p className="text-xs text-muted">{t.privacy}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className={btn.secondary} disabled={busy} onClick={() => answer("helped")}>
              {t.yes}
            </button>
            <button className={btn.secondary} disabled={busy} onClick={() => answer("not_yet")}>
              {t.notYet}
            </button>
          </div>
        </>
      )}
      {stop.outcome === "helped" && <p className="font-semibold text-accent">✓ {t.thanks}</p>}
      {stop.outcome === "not_yet" && (
        <>
          <p className="font-semibold">{t.sorry}</p>
          {next ? (
            <>
              <p className="mt-1">{t.tryNext(next.name, next.office)}</p>
              <p className="text-muted">{next.blurb}</p>
              <button className={`${btn.primary} mt-2`} disabled={busy} onClick={goNext}>
                {t.seeNext}
              </button>
              <p className="mt-1 text-xs text-muted">{t.nextNote}</p>
            </>
          ) : (
            <p className="mt-1">{t.noNext}</p>
          )}
          <p className="mt-2 text-xs text-muted">
            {t.talkNow}{" "}
            <a className="font-semibold text-accent underline" href={`tel:${CRISIS_CONTACTS.teleManas.number}`}>
              Tele-MANAS {CRISIS_CONTACTS.teleManas.number}
            </a>
          </p>
        </>
      )}
      {stop.outcome !== null && (
        <button
          className="mt-1 text-xs text-muted underline"
          disabled={busy}
          onClick={() => answer(stop.outcome === "helped" ? "not_yet" : "helped")}
        >
          {stop.outcome === "helped" ? t.changeToNotYet : t.changeToHelped}
        </button>
      )}
      {failed && (
        <p role="alert" className="mt-1 text-danger">
          {t.failed}
        </p>
      )}
    </div>
  );
}

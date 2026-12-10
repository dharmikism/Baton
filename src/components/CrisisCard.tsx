import { CRISIS_CONTACTS } from "@/lib/crisis";

/** Shown by the deterministic gate before any AI call. Routing continues underneath. */
export function CrisisCard({
  matched,
  onDismiss,
  audience = "staff",
}: {
  matched: string[];
  onDismiss?: () => void;
  audience?: "staff" | "friend" | "student";
}) {
  const student = audience === "student";
  return (
    <div role="alert" className="animate-pop rounded-2xl border-2 border-danger bg-danger-soft p-5 text-ink">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-danger">Safety first</p>
          <h2 className="mt-1 text-xl font-bold">
            {student
              ? "You don't have to handle this alone. Talk to someone now."
              : audience === "friend"
                ? "Be with your friend now, and get help together."
                : "Talk to the student now. Don't just send a link."}
          </h2>
        </div>
        {onDismiss && (
          <button onClick={onDismiss} className="rounded-lg px-2 py-1 text-sm text-muted hover:bg-white/60">
            Hide
          </button>
        )}
      </div>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
        {(student
          ? CRISIS_CONTACTS.studentSteps
          : audience === "friend"
            ? CRISIS_CONTACTS.friendSteps
            : CRISIS_CONTACTS.steps
        ).map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {[CRISIS_CONTACTS.teleManas, CRISIS_CONTACTS.campusEmergency].map((c) => (
          <a
            key={c.number}
            href={`tel:${c.number.replace(/\s/g, "")}`}
            className="rounded-xl border border-danger/30 bg-white px-4 py-3 hover:border-danger"
          >
            <span className="block text-2xl font-bold tracking-tight text-danger">{c.number}</span>
            <span className="text-sm text-muted">{c.label}</span>
          </a>
        ))}
      </div>
      {matched.length > 0 && (
        <p className="mt-3 text-xs text-muted">
          {student
            ? "Shown straight away on this device, before anything was sent."
            : "Shown by the keyword check, before any AI call. The AI does not decide whether this card appears."}
        </p>
      )}
    </div>
  );
}

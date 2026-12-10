import { getStore } from "@/lib/server/store";
import { audit, hashToken, officeBrief } from "@/lib/server/views";
import { getService } from "@/lib/catalog";
import type { ReferralDoc } from "@/lib/schemas";

/**
 * QR pass. The office scans the student's pass and sees the approved brief for
 * its own stop only. Every view and check-in is written to the audit log.
 */
async function find(token: string): Promise<{ doc: ReferralDoc; index: number } | null> {
  const [referralId] = token.split(".");
  if (!referralId || !token.includes(".")) return null;
  const doc = await getStore().get(referralId);
  if (!doc) return null;
  const hash = hashToken(token);
  const index = doc.briefs.findIndex((b) => b.passHash && b.passHash === hash);
  return index === -1 ? null : { doc, index };
}

function payload(doc: ReferralDoc, index: number) {
  const b = doc.briefs[index];
  const service = getService(b.serviceId);
  return {
    brief: officeBrief(doc, b),
    service: { name: service.name, office: service.office, shield: service.shield, reportingDuty: service.reporting_duty },
  };
}

export async function GET(_request: Request, ctx: RouteContext<"/api/pass/[token]">) {
  const { token } = await ctx.params;
  const found = await find(token);
  if (!found) return Response.json({ error: "This pass isn't valid." }, { status: 404 });
  const { doc, index } = found;
  audit(doc, "pass_viewed", doc.briefs[index].serviceId);
  await getStore().update(doc);
  return Response.json(payload(doc, index), { headers: { "Cache-Control": "no-store" } });
}

/** The office marks the student as arrived. */
export async function POST(_request: Request, ctx: RouteContext<"/api/pass/[token]">) {
  const { token } = await ctx.params;
  const found = await find(token);
  if (!found) return Response.json({ error: "This pass isn't valid." }, { status: 404 });
  const { doc, index } = found;
  if (!doc.briefs[index].checkedInAt) {
    doc.briefs[index].checkedInAt = new Date().toISOString();
    audit(doc, "checked_in", doc.briefs[index].serviceId);
    await getStore().update(doc);
  }
  return Response.json(payload(doc, index));
}

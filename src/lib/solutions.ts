import { SERVICES } from "./catalog";

/**
 * What an office can say helped. A closed list per service, so the next
 * student sees a fix and never another student's story. Safety services are
 * left out on purpose: those referrals are never learned from.
 * The first option is the most common one for that service.
 */
export interface Solution {
  id: string;
  label: string;
}

const s = (id: string, label: string): Solution => ({ id, label });

export const SOLUTIONS: Record<string, Solution[]> = {
  "fin-emergency-fund": [s("grant", "A one-time emergency grant"), s("fee-hold", "A hold on the fee due date"), s("campus-work", "Part-time campus work")],
  "fin-aid-advisor": [s("aid-plan", "A money plan with a Financial Aid advisor"), s("loan", "Help with an education loan"), s("campus-work", "Part-time campus work")],
  "fin-fee-instalment": [s("instalments", "Paying the fee in instalments"), s("fee-extension", "A later fee due date"), s("fine-waived", "The late fine waived")],
  "fin-scholarship-desk": [s("payment-released", "The delayed scholarship payment followed up"), s("renewed", "The scholarship renewed"), s("paperwork", "Missing scholarship paperwork fixed")],
  "acad-lab-extension": [s("new-date", "A new date for the lab record"), s("makeup-lab", "Make-up lab sessions")],
  "acad-condonation": [s("condoned", "Absences excused so the exam could be taken"), s("makeup-classes", "Extra classes to raise attendance")],
  "acad-assignment-extension": [s("extension", "A deadline extension"), s("partial", "Submitting the work in parts")],
  "acad-exam-deferral": [s("deferred", "The exam moved to the supplementary sitting"), s("retest", "A retest date")],
  "acad-advisor": [s("catch-up", "A catch-up plan across courses"), s("lighter-load", "A lighter course load")],
  "acad-peer-tutoring": [s("sessions", "Regular sessions with a peer tutor"), s("study-group", "A study group")],
  "couns-drop-in": [s("sessions", "Regular counselling sessions"), s("one-talk", "One talk with a counsellor")],
  "couns-peer-listener": [s("talk", "Talking with a peer listener"), s("group", "Joining a student group")],
  "couns-family-support": [s("group", "The weekly family and caregiving group"), s("one-to-one", "One-to-one counselling")],
  "health-clinic": [s("treatment", "Seeing the campus doctor"), s("certificate", "A medical certificate for academic requests"), s("referral", "A referral to a specialist")],
  "health-insurance-desk": [s("claim", "An insurance claim for hospital bills"), s("cashless", "Cashless treatment arranged")],
  "hostel-room-change": [s("moved", "A move to another room"), s("temporary", "A temporary room swap")],
  "hostel-resident-tutor": [s("mediation", "The resident tutor settling it with the roommate"), s("temporary", "A temporary room swap"), s("room-change", "A room-change request filed")],
  "hostel-emergency-bed": [s("bed", "A bed for the night")],
  "welfare-meal-card": [s("meals", "Free mess meals for a month"), s("renewed", "The meal card renewed")],
  "welfare-pantry": [s("groceries", "Groceries from the student pantry")],
  "welfare-dean": [s("coordinated", "The Dean's office sorting it out with other offices"), s("leave", "Leave approved")],
  "access-disability-cell": [s("extra-time", "Extra time in exams"), s("scribe", "A scribe for exams"), s("room", "An accessible room")],
  "intl-visa-desk": [s("visa", "Help with the visa extension"), s("frro", "The FRRO registration fixed"), s("letter", "A bonafide letter for the visa")],
  "registrar-documents": [s("bonafide", "A bonafide certificate issued"), s("transcript", "A transcript issued"), s("id-card", "A duplicate ID card issued")],
};

const known = new Set(SERVICES.map((x) => x.id));
for (const id of Object.keys(SOLUTIONS)) {
  if (!known.has(id)) throw new Error(`solutions.ts: unknown service ${id}`);
}

export function getSolution(serviceId: string, solutionId: string): Solution | null {
  return SOLUTIONS[serviceId]?.find((x) => x.id === solutionId) ?? null;
}

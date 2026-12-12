/**
 * Words that clearly belong to certain services. Routing memory uses them as a
 * veto: "my scholarship money is late" is close in meaning to "I can't pay my
 * fees", but it names the scholarship desk's subject, so a learned fee case
 * must not answer it. Only a veto: these words never pick an office.
 */
const SUBJECTS: [RegExp, string[]][] = [
  [/\b(scholarships?|stipends?|fellowship)\b|छात्रवृत्ति/i, ["fin-scholarship-desk"]],
  [/\b(fees?|tuition)\b|फ़ीस|फीस/i, ["fin-fee-instalment", "fin-aid-advisor", "fin-emergency-fund"]],
  [/\b(insurance|hospital bills?)\b/i, ["health-insurance-desk"]],
  [/\b(mess|meals?|food|hungry|dinner|lunch|breakfast|eat(ing)?|khana)\b/i, ["welfare-meal-card", "welfare-pantry"]],
  [/\b(room ?mates?|roomies?|hostel room)\b/i, ["hostel-resident-tutor", "hostel-room-change", "hostel-emergency-bed"]],
  [/\b(labs?|practicals?)\b/i, ["acad-lab-extension"]],
  [/\battendance\b/i, ["acad-condonation", "acad-advisor", "acad-lab-extension"]],
  [/\b(assignments?|projects?)\b/i, ["acad-assignment-extension", "acad-advisor", "acad-peer-tutoring"]],
  [/\b(exams?|mid-?terms?|mid-?sems?|end-?sems?|end sems?|tests?)\b/i, ["acad-exam-deferral", "access-disability-cell", "acad-condonation"]],
  [/\b(dyslexi\w*|adhd|disab\w+|scribe|wheelchair)\b/i, ["access-disability-cell"]],
  [/\b(visa|frro|passport|residence permit)\b/i, ["intl-visa-desk"]],
  [/\b(bonafide|transcripts?|certificates?|id card)\b/i, ["registrar-documents", "health-clinic", "intl-visa-desk"]],
  [/\b(fever|cough|migraines?|stomach|infection|vomiting|injur\w+|sick|ill)\b|\bbukhar\b/i, ["health-clinic", "acad-exam-deferral", "couns-family-support", "fin-emergency-fund"]],
  [/\b(lonely|alone|homesick|isolated|no friends|have friends)\b/i, ["couns-peer-listener", "couns-drop-in"]],
  [/\b(anxi\w+|panic|stress\w*|depress\w+|on edge|overwhelmed)\b/i, ["couns-drop-in", "couns-peer-listener"]],
  [/\b(divorc\w+|separat(ed|ing)|looking after|taking care of|caring for)\b/i, ["couns-family-support", "couns-drop-in"]],
];

/** False when the text names a subject, and none of the subjects it names belongs to this service. */
export function subjectAllows(text: string, serviceId: string): boolean {
  const named = SUBJECTS.filter(([re]) => re.test(text));
  return named.length === 0 || named.some(([, services]) => services.includes(serviceId));
}

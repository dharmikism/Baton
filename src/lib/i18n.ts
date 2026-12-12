import hiJson from "@/data/hi.json";
import { SELF_ROLE } from "./categories";
import type { Service, Shield } from "./catalog";
import type { WithheldKey } from "./briefs";

/**
 * Student-page language switch. Catalog text and UI chrome are translated.
 * The brief values stay as the office will receive them, and the referrer's
 * own reply is shown exactly as they wrote it.
 */
export type Lang = "en" | "hi";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
];

interface HiData {
  services: Record<string, { name: string; blurb: string; bring: string[] }>;
  offices: Record<string, string>;
  deadlines: Record<string, { label: string; consequence: string }>;
}
const HI = hiJson as HiData;

const ROLE_HI: Record<string, string> = {
  Professor: "प्रोफ़ेसर",
  "Teaching assistant": "टीचिंग असिस्टेंट",
  "Hostel warden": "हॉस्टल वार्डन",
  "Club or sports mentor": "क्लब या खेल मेंटर",
  "Peer mentor": "पीयर मेंटर",
  "Staff member": "स्टाफ़ सदस्य",
  Friend: "दोस्त",
};

export function roleName(role: string, lang: Lang): string {
  return lang === "hi" ? (ROLE_HI[role] ?? role) : role.toLowerCase();
}

export function serviceText(s: Service, lang: Lang) {
  const hi = lang === "hi" ? HI.services[s.id] : undefined;
  return {
    name: hi?.name ?? s.name,
    blurb: hi?.blurb ?? s.blurb,
    bring: hi?.bring ?? s.what_to_bring,
    office: lang === "hi" ? (HI.offices[s.office] ?? s.office) : s.office,
  };
}

export function deadlineText(d: { id?: string; label: string; consequence: string }, lang: Lang) {
  const hi = lang === "hi" && d.id ? HI.deadlines[d.id] : undefined;
  return { label: hi?.label ?? d.label, consequence: hi?.consequence ?? d.consequence };
}

export function locale(lang: Lang): string {
  return lang === "hi" ? "hi-IN" : "en-IN";
}

const en = {
  quickExit: "Quick exit",
  quickExitHint: "Or press Esc twice. Opens an ordinary library page.",
  whyTitle: "Why this stop?",
  whyYouSaid: "Based on:",
  whyDeadline: (days: number) => `It's ranked here because its deadline closes in ${days} day${days === 1 ? "" : "s"}.`,
  whyNoDeadline: "It has no deadline, so it comes after the stops that do.",
  whyOptional: "It's optional: switch it off if you don't want it.",
  whyCode: "Matched from the campus catalog by code. The AI only labels needs; it never picks offices.",
  privateLink: "Private link · no login",
  opening: "Opening your route…",
  fromYour: (role: string) => (role === SELF_ROLE ? "From Baton" : `From your ${roleName(role, "en")}`),
  yourRoute: "Your route",
  hello: "Hi 👋 You're in charge here.",
  reassure: ["🔒 Nothing shared yet", "✋ Say no to any stop", "⏱ About a minute"],
  youChoose: "You choose who sees what. No office knows anything about you until you tap Approve.",
  include: (name: string) => `Include ${name}`,
  optional: "Optional",
  mustAct: "Must act on reports",
  shieldLine: {
    confidential: "Stays with this service.",
    academic_record: "Outcome goes on your academic file.",
    limited_sharing: "Case note kept by this office only.",
  } as Record<Shield, string>,
  demoData: "Demo data, configured per institution",
  lastTrain: "Last train",
  ifMissed: "If missed:",
  rerouted: (from: string, days: number) => `Rerouted from ${from}: no slot within 48 hours (next one in about ${days} days). This one can see you sooner.`,
  theyllSee: "What they'll see",
  theyWont: "What they won't",
  sentAsIs: "Sent to the office exactly like this.",
  addMore: "Add more, only if you want",
  notePlaceholder: "A note for this office (optional)",
  datesPlaceholder: "Dates affected, e.g. 2-9 Dec (optional)",
  shareMessage: (role: string) =>
    role === SELF_ROLE
      ? "Share what you wrote (names removed), so you don't have to explain it again"
      : `Share the message your ${roleName(role, "en")} received (names removed), so you don't have to explain it again`,
  time: "Time",
  yourName: "Your name",
  nameNote: "(only the offices you approve will see it)",
  namePlaceholder: "Full name",
  approve: (n: number) => `Approve & book ${n}`,
  booking: "Booking…",
  learnLabel: "Let my situation help route other students",
  learnNote:
    "Off unless you tick it. If an office confirms it was the right place, a few scrubbed words about your need and what helped (never your name or message) are kept, so the next student gets there faster.",
  notNow: "Not now, keep this link",
  noThanks: "No thanks",
  savedTitle: "Saved for later",
  savedBody: (date: string) => `Nothing has been sent to any office. This link keeps working until ${date}.`,
  goBack: "Go back to your route",
  declinedTitle: "No problem",
  declinedBody: (role: string) =>
    role === SELF_ROLE
      ? "Nothing was shared with any office. You can come back to Baton whenever you're ready."
      : `Nothing was shared with any office. Your ${roleName(role, "en")} only sees that you said no for now. If you change your mind, just talk to them again.`,
  bookedTitle: "You're booked",
  bookedBody: "Each office got only what you approved. You won't need to explain it again.",
  bring: "Bring:",
  showPass: "Show this pass at the office",
  checkedIn: "Checked in",
  openPass: "Open pass",
  followUp: {
    ask: "Did this help?",
    privacy: "Only you see your answer. The office and whoever referred you don't.",
    yes: "Yes, it helped",
    notYet: "Not yet",
    thanks: "Glad it helped.",
    sorry: "Sorry it isn't sorted yet. You don't have to start over.",
    tryNext: (name: string, office: string) => `Next option: ${name} (${office}).`,
    seeNext: "See this option",
    nextNote: "Your words carry over. Nothing is sent until you approve it.",
    noNext: "Baton has no other office for this. The person you first told can still help, or ask at the Dean of Students office.",
    talkNow: "Want to talk to someone right now? Free, 24×7:",
    changeToNotYet: "Actually, it's not sorted",
    changeToHelped: "Actually, it helped",
    failed: "That didn't go through. Please try again.",
  },
  referrerSees: (role: string) =>
    role === SELF_ROLE ? "Nobody else is told about this." : `Your ${roleName(role, "en")} sees “Connected” and nothing else.`,
  daysPill: (days: number | null) =>
    days === null ? "No deadline" : days <= 0 ? "Closes today" : `Closes in ${days} day${days === 1 ? "" : "s"}`,
  shield: {
    confidential: "Confidential",
    limited_sharing: "Limited sharing",
    academic_record: "Academic record",
  } as Record<Shield, string>,
  rowLabel: {} as Record<string, string>,
  withheld: {
    why_generic: "Why you need it. They only see “verified temporary disruption”",
    why_unless_note: "Why you're coming, unless you add a note",
    what_you_told: (role: string) => `What you told your ${roleName(role, "en")}`,
    what_you_wrote: "What you wrote to Baton",
    health_family: "Health and family details",
    other_offices: "Which other offices are on your route",
    nothing_back: "Nothing goes back to your department",
  },
};

const hi: typeof en = {
  quickExit: "तुरंत बाहर",
  quickExitHint: "या Esc दो बार दबाएँ। एक सामान्य लाइब्रेरी पेज खुलेगा।",
  whyTitle: "यह पड़ाव क्यों?",
  whyYouSaid: "इस आधार पर:",
  whyDeadline: (days) => `यह यहाँ इसलिए है क्योंकि इसकी समय-सीमा ${days} दिन में बंद होती है।`,
  whyNoDeadline: "इसकी कोई समय-सीमा नहीं, इसलिए यह समय-सीमा वाले पड़ावों के बाद आता है।",
  whyOptional: "यह वैकल्पिक है: न चाहें तो बंद कर दें।",
  whyCode: "कैंपस सूची से कोड ने मिलाया। AI सिर्फ़ ज़रूरतें पहचानता है, कार्यालय कभी नहीं चुनता।",
  privateLink: "निजी लिंक · लॉगिन नहीं",
  opening: "आपका रास्ता खुल रहा है…",
  fromYour: (role) => (role === SELF_ROLE ? "Baton की ओर से" : `आपके ${roleName(role, "hi")} की ओर से`),
  yourRoute: "आपका रास्ता",
  hello: "नमस्ते 👋 यहाँ फ़ैसला आपका है।",
  reassure: ["🔒 अभी कुछ साझा नहीं हुआ", "✋ किसी भी पड़ाव को मना करें", "⏱ लगभग एक मिनट"],
  youChoose: "कौन क्या देखेगा, यह आप तय करते हैं। जब तक आप ‘मंज़ूर करें’ नहीं दबाते, किसी कार्यालय को आपके बारे में कुछ पता नहीं चलता।",
  include: (name) => `${name} शामिल करें`,
  optional: "वैकल्पिक",
  mustAct: "शिकायत पर कार्रवाई करना ज़रूरी",
  shieldLine: {
    confidential: "बात इसी सेवा तक रहती है।",
    academic_record: "नतीजा आपकी शैक्षणिक फ़ाइल में दर्ज होता है।",
    limited_sharing: "केस नोट सिर्फ़ यही कार्यालय रखता है।",
  },
  demoData: "डेमो डेटा, हर संस्थान के लिए अलग से सेट",
  lastTrain: "आख़िरी मौक़ा",
  ifMissed: "चूक गए तो:",
  rerouted: (from, days) => `${from} में 48 घंटे के अंदर कोई स्लॉट नहीं (अगला लगभग ${days} दिन में), इसलिए यह रास्ता चुना गया। यहाँ जल्दी मिल सकते हैं।`,
  theyllSee: "वे क्या देखेंगे",
  theyWont: "वे क्या नहीं देखेंगे",
  sentAsIs: "कार्यालय को ठीक ऐसे ही (अंग्रेज़ी में) भेजा जाएगा।",
  addMore: "चाहें तो और जोड़ें",
  notePlaceholder: "इस कार्यालय के लिए एक नोट (वैकल्पिक)",
  datesPlaceholder: "प्रभावित तारीख़ें, जैसे 2-9 दिसंबर (वैकल्पिक)",
  shareMessage: (role) =>
    role === SELF_ROLE
      ? "आपने जो लिखा (नाम हटाकर) वह भेजें, ताकि आपको दोबारा समझाना न पड़े"
      : `आपके ${roleName(role, "hi")} को मिला संदेश (नाम हटाकर) भेजें, ताकि आपको दोबारा समझाना न पड़े`,
  time: "समय",
  yourName: "आपका नाम",
  nameNote: "(सिर्फ़ वही कार्यालय देखेंगे जिन्हें आप मंज़ूरी देंगे)",
  namePlaceholder: "पूरा नाम",
  approve: (n) => `मंज़ूर करें और ${n} बुक करें`,
  booking: "बुक हो रहा है…",
  learnLabel: "मेरी स्थिति से दूसरे छात्रों को सही जगह पहुँचने दें",
  learnNote:
    "जब तक आप टिक न करें, यह बंद है। अगर ऑफ़िस पुष्टि करे कि वह सही जगह थी, तो आपकी ज़रूरत के कुछ छिपाए गए शब्द और किस चीज़ से मदद मिली (कभी आपका नाम या संदेश नहीं) अगले छात्र को जल्दी वहाँ भेजने में मदद करते हैं।",
  notNow: "अभी नहीं, लिंक रखें",
  noThanks: "नहीं, धन्यवाद",
  savedTitle: "बाद के लिए सहेजा गया",
  savedBody: (date) => `किसी कार्यालय को कुछ नहीं भेजा गया। यह लिंक ${date} तक काम करेगा।`,
  goBack: "अपने रास्ते पर वापस जाएँ",
  declinedTitle: "कोई बात नहीं",
  declinedBody: (role) =>
    role === SELF_ROLE
      ? "किसी कार्यालय से कुछ साझा नहीं हुआ। जब भी तैयार हों, Baton पर लौट आइए।"
      : `किसी कार्यालय से कुछ साझा नहीं हुआ। आपके ${roleName(role, "hi")} को बस इतना दिखेगा कि आपने अभी मना किया है। मन बदले तो उनसे फिर बात करें।`,
  bookedTitle: "आपकी बुकिंग हो गई",
  bookedBody: "हर कार्यालय को सिर्फ़ उतना मिला जितना आपने मंज़ूर किया। आपको दोबारा समझाना नहीं पड़ेगा।",
  bring: "साथ लाएँ:",
  showPass: "कार्यालय में यह पास दिखाएँ",
  checkedIn: "पहुँच दर्ज",
  openPass: "पास खोलें",
  followUp: {
    ask: "क्या इससे मदद मिली?",
    privacy: "आपका जवाब सिर्फ़ आपको दिखता है। कार्यालय या आपको भेजने वाले को नहीं।",
    yes: "हाँ, मदद मिली",
    notYet: "अभी नहीं",
    thanks: "अच्छा लगा कि मदद मिली।",
    sorry: "माफ़ कीजिए, बात अभी नहीं बनी। आपको फिर से शुरू नहीं करना पड़ेगा।",
    tryNext: (name, office) => `अगला विकल्प: ${name} (${office})।`,
    seeNext: "यह विकल्प देखें",
    nextNote: "आपकी बात आगे जाएगी, दोबारा नहीं लिखनी पड़ेगी। आपकी मंज़ूरी के बिना कुछ नहीं भेजा जाता।",
    noNext: "Baton के पास इसके लिए कोई और कार्यालय नहीं है। जिनसे आपने पहले बात की थी वे अब भी मदद कर सकते हैं, या डीन ऑफ़ स्टूडेंट्स कार्यालय में पूछें।",
    talkNow: "अभी किसी से बात करनी है? मुफ़्त, 24×7:",
    changeToNotYet: "असल में, बात नहीं बनी",
    changeToHelped: "असल में, मदद मिली",
    failed: "जवाब नहीं पहुँचा। कृपया फिर कोशिश करें।",
  },
  referrerSees: (role) =>
    role === SELF_ROLE ? "इसके बारे में किसी और को नहीं बताया जाता।" : `आपके ${roleName(role, "hi")} को सिर्फ़ “Connected” दिखेगा, और कुछ नहीं।`,
  daysPill: (days) => (days === null ? "कोई समय-सीमा नहीं" : days <= 0 ? "आज बंद" : `${days} दिन में बंद`),
  shield: {
    confidential: "गोपनीय",
    limited_sharing: "सीमित साझेदारी",
    academic_record: "शैक्षणिक रिकॉर्ड",
  },
  rowLabel: {
    Student: "छात्र",
    Need: "ज़रूरत",
    Urgency: "तात्कालिकता",
    Deadline: "समय-सीमा",
    "Dates affected": "प्रभावित तारीख़ें",
    "Note from the student": "छात्र का नोट",
    "Referred by": "किसने भेजा",
    "Referrer's message (names removed)": "भेजने वाले का संदेश (नाम हटाकर)",
    "The student's message (names removed)": "आपका संदेश (नाम हटाकर)",
  },
  withheld: {
    why_generic: "आपको इसकी ज़रूरत क्यों है। उन्हें सिर्फ़ “verified temporary disruption” दिखेगा",
    why_unless_note: "आप क्यों आ रहे हैं, जब तक आप नोट न जोड़ें",
    what_you_told: (role) => `आपने अपने ${roleName(role, "hi")} को क्या बताया`,
    what_you_wrote: "आपने Baton पर क्या लिखा",
    health_family: "स्वास्थ्य और परिवार की बातें",
    other_offices: "आपके रास्ते में और कौन-से कार्यालय हैं",
    nothing_back: "आपके विभाग को कुछ वापस नहीं जाता",
  },
};

export const STRINGS: Record<Lang, typeof en> = { en, hi };

export function withheldText(key: WithheldKey, role: string, lang: Lang): string {
  const w = STRINGS[lang].withheld;
  return key === "what_you_told" ? w.what_you_told(role) : w[key];
}

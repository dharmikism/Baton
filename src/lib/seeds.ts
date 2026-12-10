import type { IntakeRole } from "./categories";

export interface SeedMessage {
  id: string;
  label: string;
  role: IntakeRole;
  text: string;
}

/** The demo messages: three for staff, one a friend forwards from a chat. Names in them are on the demo roster, so the scrub catches them. */
export const SEED_MESSAGES: SeedMessage[] = [
  {
    id: "rahul",
    label: "Missed lab, night shifts",
    role: "Professor",
    text: "Ma'am, sorry I missed lab again. I've been doing night shifts at my uncle's shop since dad's surgery last month and I'm behind on everything. Can I submit the record next week? – Rahul, 22BCE1043",
  },
  {
    id: "arjun",
    label: "Hostel and mess",
    role: "Hostel warden",
    text: "Sir I haven't paid the mess bill for two months, my scholarship hasn't come through yet. I've been skipping dinner most days. Also my roommate situation is really bad, I can't sleep in the room. Please don't tell my parents. Arjun Mehta, 23ECE2210, arjun.mehta@campus.edu",
  },
  {
    id: "sana",
    label: "Exam and health",
    role: "Teaching assistant",
    text: "Hi, it's Sana. I had a fever for most of last week and still feel weak, and the end-sem exam is coming up. I'm really anxious I won't be able to sit it properly. My number is 98765 43210 if you need to call.",
  },
  {
    id: "karan",
    label: "A friend's WhatsApp",
    role: "Friend",
    text: "[10:42 pm] Karan: bro I'm so done with this sem. hostel fee is due friday and dad's salary got cut so I can't ask home. been skipping meals to save money and I can't focus in class at all. pls don't tell anyone",
  },
];
